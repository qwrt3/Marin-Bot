import fs from 'fs'
import path from 'path'
import chalk from 'chalk'
import { fileURLToPath, pathToFileURL } from 'url'

import { initUser, initChat, initSettings, cuentaVacia, guardarNombre } from './lib/database.js'
import { smsg, formatTime, descargando, mensajeDescargando } from './lib/simple.js'
import { logMessage } from './lib/consola.js'
import { addExp, mensajeNivel } from './lib/level.js'
import { normalizeJid } from './lib/helpers/jid.js'
import { validatePlugin } from './lib/pluginValidator.js'
import { economia, processEconomy, refund, mensajeCobroMonedas } from './lib/economia.js'

import { storeMessage } from './lib/events/antidelete.js'
import antilinkEvent from './lib/events/antilink.js'
import antispamEvent from './lib/events/antispam.js'

const escapar = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const esOnBot = text => {
  const prefijos = global.config.prefixes.map(escapar).join('|')
  return new RegExp(`^\\s*(${prefijos})\\s*(on|enable)\\s+bot\\s*$`, 'i').test(text || '')
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginsDir = path.join(__dirname, 'plugins')

global.plugins = {}

const listPlugins = (dir = pluginsDir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return listPlugins(full)
    return entry.name.endsWith('.js') ? [full] : []
  })

const pluginName = file => path.relative(pluginsDir, file).replace(/\\/g, '/')

async function loadPlugin(file) {
  const name = pluginName(file)
  try {
    const mod = await import(`${pathToFileURL(file).href}?v=${Date.now()}`)
    const plugin = mod.default
    if (typeof plugin !== 'function') throw new Error('debe exportar por defecto una función handler')
    if (!plugin.command) throw new Error('le falta handler.command')
    global.plugins[name] = plugin
  } catch (e) {
    delete global.plugins[name]
    console.error(chalk.red(`❌ Plugin ${name}: ${e.message}`))
  }
}

export async function loadPlugins() {
  for (const file of listPlugins()) await loadPlugin(file)
  console.log(chalk.green(`${Object.keys(global.plugins).length} plugins cargados ✔️`))

  try {
    const timers = new Map()
    fs.watch(pluginsDir, { recursive: true }, (_, filename) => {
      if (!filename || !filename.endsWith('.js')) return
      clearTimeout(timers.get(filename))
      timers.set(filename, setTimeout(async () => {
        const file = path.join(pluginsDir, filename)
        if (fs.existsSync(file)) {
          await loadPlugin(file)
          console.log(chalk.yellow(`♻️  Plugin recargado: ${filename}`))
        } else {
          delete global.plugins[pluginName(file)]
        }
      }, 200))
    })
  } catch {}
}

function matchCommand(plugin, command) {
  const test = c => {
    if (c instanceof RegExp) {
      c.lastIndex = 0
      return c.test(command)
    }
    return c === command
  }
  const c = plugin.command
  return Array.isArray(c) ? c.some(test) : test(c)
}

async function enviarImagenNivel(sock, m, user, lvl, texto) {
  const username = user.name || global.db?.data?.nombres?.[m.sender] || m.pushName || m.sender.split('@')[0]
  const ejemplo = 'https://marin-api.cc.cd/templates/example.jpg'
  let avatar = ejemplo

  try {
    avatar = await sock.profilePictureUrl(m.sender, 'image') || ejemplo
  } catch {}

  const payload = {
    username,
    avatar,
    background: ejemplo,
    currentLevel: Math.max(0, user.level - lvl.niveles),
    nextLevel: user.level
  }

  // Reintenta con el avatar de ejemplo si la foto del usuario causa el fallo.
  for (const imagePayload of [payload, { ...payload, avatar: ejemplo }]) {
    try {
      const response = await fetch('https://marin-api.cc.cd/api/generate/canvafy/levelup?apiKey=marin-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'image/png' },
        body: JSON.stringify(imagePayload),
        signal: AbortSignal.timeout(20_000)
      })
      if (!response.ok) throw new Error(`Marin API respondió HTTP ${response.status}`)

      const image = Buffer.from(await response.arrayBuffer())
      if (image.length < 8 || image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
        throw new Error('Marin API no devolvió un PNG válido')
      }

      await sock.sendMessage(m.chat, { image, caption: texto }, { quoted: m })
      return
    } catch (error) {
      console.error('❌ Imagen level-up:', error.message)
    }
  }

  // Último respaldo: envía una imagen directamente, sin depender del generador.
  for (const url of [avatar, ejemplo]) {
    try {
      await sock.sendMessage(m.chat, { image: { url }, caption: texto }, { quoted: m })
      return
    } catch (error) {
      console.error('❌ Respaldo de imagen level-up:', error.message)
    }
  }

  console.error('❌ No se pudo enviar ninguna imagen de level-up.')
}

const reacciones = ['😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😋', '😜', '🤪', '🌟', '🤓', '😎', '🤩', '🥳', '😏', '💫', '🥺', '😭', '😤', '🤯', '😳', '😱', '🤗', '🤔', '🫣', '🤭', '🤖', '🍭', '🤫', '😐', '😬', '🙄', '😴', '🥴', '🤑', '🤠', '😈', '👻', '😺', '😹', '😻', '🫶', '👍', '✌️', '🙏', '🫂', '🗿', '✨', '⚡', '🔥', '🌈', '❤️', '💜', '🖤', '💔', '💕', '💋', '👑', '🍟', '🍓', '🌸']
const regexReaccion = /(ción|dad|aje|oso|izar|mente|pero|tion|age|ous|ate|and|but|ify|ai|yuki|a|s)/i
const lastReaction = new Map()

function maybeReact(m, chat) {
  if (!chat.reaction || m.fromMe || !regexReaccion.test(m.text || '')) return
  const now = Date.now()
  if (now - (lastReaction.get(m.chat) ?? 0) < 5000) return
  lastReaction.set(m.chat, now)
  m.react(reacciones[Math.floor(Math.random() * reacciones.length)])
}

export async function handler(sock, raw) {
  try {
    if (!raw?.message || raw.key?.remoteJid === 'status@broadcast') return

    const m = await smsg(sock, raw)
    if (!m) return

    const botJid = normalizeJid(m.pn?.(sock.user?.id) || sock.user?.id)
    const settings = initSettings(botJid || normalizeJid(sock.user?.id))
    const chat = initChat(m.chat)

    // setprimary solo lo procesa el bot principal para evitar respuestas duplicadas.
    // El filtro se activa únicamente en los grupos donde se haya elegido un bot.
    if (m.isGroup) {
      const bodyForPrimary = (m.text || '').trim()
      const prefixForPrimary = global.config.prefixes.find(p => bodyForPrimary.startsWith(p))
      const commandForPrimary = prefixForPrimary
        ? bodyForPrimary.slice(prefixForPrimary.length).trim().split(/\s+/)[0]?.toLowerCase()
        : ''
      const mainBotJid = normalizeJid(m.pn?.(global.client?.user?.id) || global.client?.user?.id)
      const selectedBotJid = normalizeJid(chat.primaryBot)
      if (commandForPrimary === 'setprimary') {
        if (!mainBotJid || botJid !== mainBotJid) return
      } else if (selectedBotJid && botJid !== selectedBotJid) {
        return
      }
    }

    if (m.pushName && !m.fromMe) guardarNombre(m.sender, m.pushName)
    let user = global.db.data.users[m.sender] || cuentaVacia()

    storeMessage(raw)
    if (settings.autoread && !m.fromMe) {
      await sock.readMessages([m.key]).catch(() => {})
    }

    await logMessage(m)

    if (global.db.data.users[m.sender]?.banned && !m.isOwner) return
    if (settings.self && !m.isOwner) return

    if (m.isGroup && chat.bot === false && !((m.isOwner || m.isAdmin) && esOnBot(m.text))) return

    if (m.isGroup && chat.muted?.[m.sender] && m.isBotAdmin && !m.isAdmin && !m.isOwner) {
      await sock.sendMessage(m.chat, { delete: m.key }).catch(() => {})
      return
    }

    if (await antilinkEvent(sock, m)) return
    if (await antispamEvent(sock, m)) return

    if (m.isGroup && chat.modoadmin && !m.isAdmin && !m.isOwner) return

    // Actividad por grupo: un evento real por cada mensaje entrante.
    let activityEvent = null
    if (m.isGroup && !m.fromMe && m.sender) {
      chat.activityStats ||= {}
      const now = Date.now()
      const cutoff = now - 30 * 86400000
      const userActivity = chat.activityStats[m.sender] ||= { events: [] }
      userActivity.events ||= []
      userActivity.events = userActivity.events.filter(event => Number(event.time) >= cutoff)
      activityEvent = { time: now, command: false }
      userActivity.events.push(activityEvent)
    }

    // Estadísticas diarias reales: se registran una sola vez por mensaje entrante.
    if (!m.fromMe && m.sender) {
      const statsUser = global.db.data.users[m.sender] ||= {}
      statsUser.messagesUsed = (Number(statsUser.messagesUsed) || 0) + 1
      statsUser.commandsUsed = Number(statsUser.commandsUsed) || 0
      statsUser.stats ||= {}
      const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
      statsUser.stats[day] ||= { msgs: 0, cmds: 0 }
      statsUser.stats[day].msgs += 1
      if (m.pushName) statsUser.name = m.pushName
    }

    // === JARVIS ===
    // Jarvis se procesa desde plugin.before, antes de comprobar el prefijo.
    // Mantener este punto después de los filtros de seguridad del chat.
    for (const plugin of Object.values(global.plugins)) {
      if (typeof plugin.before !== 'function') continue
      try {
        if (await plugin.before.call(sock, m, { conn: sock, user, chat, settings })) return
      } catch (e) {
        console.error(chalk.red('❌ Error en before:'), e)
      }
    }

    const body = (m.text || '').trim()
    if (!body) return

    const usedPrefix = global.config.prefixes.find(p => body.startsWith(p))
    if (!usedPrefix) {
      maybeReact(m, chat)
      return
    }

    const match = body.slice(usedPrefix.length).trim().match(/^(\S+)\s*([\s\S]*)$/)
    if (!match) return

    const command = match[1].toLowerCase()
    const text = match[2].trim()
    const args = text ? text.split(/\s+/) : []

    const plugin = Object.values(global.plugins).find(p => matchCommand(p, command))
    if (!plugin) return

    if (activityEvent) activityEvent.command = true

    user = initUser(m.sender)

    // El contador solo comienza después de completar el registro.
    if (user.registered && !m.fromMe && m.sender) {
      const day = new Date().toISOString().slice(0, 10)
      const daily = global.db.data.users[m.sender]?.stats?.[day]
      if (daily) daily.cmds = (Number(daily.cmds) || 0) + 1
      user.commandsUsed = (Number(user.commandsUsed) || 0) + 1
    }

    const error = validatePlugin({ plugin, m, user, chat, settings, usedPrefix })
    if (error) return m.reply(error)

    if (plugin.descarga && descargando.has(m.sender)) return m.reply(mensajeDescargando)

    const cd = plugin.cooldown
    const prevStamp = cd ? user[cd.key] || 0 : 0
    if (cd) {
      const diff = cd.time - (Date.now() - prevStamp)
      if (diff > 0) {
        return m.reply(cd.message ? cd.message(diff) : `Espera ${formatTime(diff)} 😴`)
      }
    }

    const precioCoins = typeof plugin.coins === 'function' ? plugin.coins(m, { text, args, command }) : (plugin.coins || 0)
    const cobro = { coins: precioCoins }
    const ecoError = processEconomy(user, cobro, usedPrefix)
    if (ecoError) return m.reply(ecoError)

    if (cd) user[cd.key] = Date.now()

    const undo = () => {
      refund(user, cobro)
      if (cd) user[cd.key] = prevStamp
    }

    let result
    if (plugin.descarga) descargando.add(m.sender)
    try {
      result = await plugin.call(sock, m, {
        conn: sock,
        text,
        args,
        usedPrefix,
        command,
        user,
        chat,
        settings,
        isAdmin: m.isAdmin,
        isBotAdmin: m.isBotAdmin,
        isOwner: m.isOwner,
        groupMetadata: m.groupMetadata,
        participants: m.participants
      })
    } catch (e) {
      undo()
      if (m.reaccionando) m.react(global.reacciones?.error ?? '❌')
      console.error(chalk.red(`❌ Error en ${usedPrefix}${command}:`), e)
      return m.reply(global.messages.error).catch(() => {})
    } finally {
      if (plugin.descarga) descargando.delete(m.sender)
    }

    if (m.reaccionando) {
      await m.react(result === false ? (global.reacciones?.error ?? '❌') : (global.reacciones?.success ?? '✅'))
    }

    if (result === false) return undo()

    if (cobro.coins) await m.reply(mensajeCobroMonedas(cobro.coins))

    const exp = plugin.exp ?? economia.expComando
    if (chat.autolevelup) {
      const lvl = addExp(user, exp)
      if (lvl?.levelUp) await enviarImagenNivel(sock, m, user, lvl, mensajeNivel(user, lvl))
    } else {
      user.exp += exp
    }
  } catch (e) {
    console.error('❌ Error handler:', e)
  }
}
