import fs from 'fs'
import { fileURLToPath } from 'url'

const banner = fileURLToPath(new URL('../../src/img/menu.jpg', import.meta.url))

const categories = {
  main: 'INFORMACIÓN',
  dl: 'DESCARGAS',
  sticker: 'STICKERS',
  bs: 'BUSCADORES',
  eco: 'ECONOMÍA',
  host: 'SERVIDOR',
  socket: 'SUB-BOTS',
  tool: 'HERRAMIENTAS'
}

const categoryMarks = {
  main: '🎀', dl: '💌', sticker: '🫧', bs: '🔎',
  eco: '🍰', host: '🗝️', socket: '🦢', tool: '🌷'
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

function clockString(ms) {
  const h = Math.floor(ms / 3600000)
  const m = Math.floor(ms / 60000) % 60
  const s = Math.floor(ms / 1000) % 60
  return [h, m, s].map(v => String(v).padStart(2, '0')).join(':')
}

const ownerName = () => [].concat(global.config?.owner || [])?.[0]?.name || global.dev || 'Equipo Marín'

let handler = async (m, { conn, usedPrefix, user, args = [] }) => {
  try {
    const prefix = usedPrefix
    const name = user?.name || m.pushName || await conn.getName(m.sender)
    const botName = global.config?.bot?.name || global.botName || 'Marín Bot'
    const version = global.config?.bot?.version || global.version || '2.0.0'
    const uptime = clockString(process.uptime() * 1000)
    const mode = global.opts?.self ? 'Privado' : 'Público'
    const owner = ownerName()

    const help = Object.values(global.plugins || {})
      .filter(plugin => !plugin.disabled)
      .map(plugin => ({
        help: Array.isArray(plugin.help) ? plugin.help : plugin.help ? [plugin.help] : [],
        tags: Array.isArray(plugin.tags) ? plugin.tags : plugin.tags ? [plugin.tags] : [],
        customPrefix: 'customPrefix' in plugin,
        premium: plugin.premium
      }))
      .filter(plugin => plugin.help.length)

    const totalCommands = help.reduce((total, plugin) => total + plugin.help.length, 0)
    const totalUsers = Object.values(global.db?.data?.users || {}).filter(item => item.registered).length

    const available = { ...categories }
    for (const plugin of help) {
      for (const tag of plugin.tags) {
        if (tag && !(tag in available)) available[tag] = String(tag).replace(/[-_]/g, ' ').toUpperCase()
      }
    }

    const categoryOrder = Object.keys(available)
    const categoryList = categoryOrder.map(tag => {
      const count = help
        .filter(plugin => plugin.tags.includes(tag))
        .reduce((total, plugin) => total + plugin.help.length, 0)
      const mark = categoryMarks[tag] || '✧'
      return count ? `⃞̨࣪▒ ${mark}̨ᩧ *${prefix}menu ${tag}*  ·  ${available[tag]} (${count})` : null
    }).filter(Boolean)

    const requested = String(args.join(' ').trim()).toLowerCase()
    let body
    if (requested) {
      const key = categoryOrder.find(tag => tag.toLowerCase() === requested)
      if (!key) {
        return m.reply(`Esa categoría no existe. Usa ${prefix}menu para ver las categorías disponibles.`)
      }
      const entries = help
        .filter(plugin => plugin.tags.includes(key))
        .flatMap(plugin => plugin.help.map(command => `݃ㅤׅ✧ ${plugin.customPrefix ? command : prefix + command}${plugin.premium ? '  [PREMIUM]' : ''}`))
      body = [`⌗ ${categoryMarks[key] || '✧'}̨ᩧ *${available[key]}*`, '', ...entries].join('\n')
    } else {
      body = ['⌗ 🌷̨ᩧ *CATEGORÍAS DISPONIBLES*', '', ...categoryList, '', `> Usa *${prefix}menu categoría* para ver sus comandos.`].join('\n')
    }

    const caption = [
      `🌟ᩙ͚   ⠞  ¡Hola, ${greeting()} *${name}*!`,
      `Soy *${botName}*, aquí tienes mi lista de comandos:`,
      '𓈒     ֯     ִ ⏝͜︶  𓈒       ׄ    ִ   𖩤⚓𖩣 𓈒',
      '',
      `╭─「 *${botName}* 」`,
      `│ 🎀 Usuario: *${name}*`,
      `│ 🩰 Prefijo: *${prefix}*`,
      `│ 🦢 Comandos: *${totalCommands}*`,
      `│ 🪞 Usuarios registrados: *${totalUsers}*`,
      `│ 🍰 Yen: *¥${Number(user?.coins) || 0}*`,
      `│ 🌸 Versión: *${version}*`,
      `│ ◈ Estado: *${mode}*`,
      `│ ⏱ Activo: *${uptime}*`,
      '╰──────────────',
      '',
      '⌗ 🪪̨ᩧ *CÓMO REGISTRARSE*',
      `› *${prefix}reg nombre edad*`,
      `› Ejemplo: *${prefix}reg Luis 20*`,
      '› Guarda tu nombre, edad e ID.',
      '',
      body,
      '',
      `> Desarrollado por *${owner}*`
    ].join('\n').replace(/\n{3,}/g, '\n\n')

    const mentions = [m.sender]
    const canal = global.canal || { ch: '120363415145211181@newsletter', name: 'Marin Channel' }
    const contextInfo = {
      forwardingScore: 1,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: canal.ch,
        newsletterName: canal.name,
        serverMessageId: 0
      }
    }

    if (fs.existsSync(banner)) {
      await conn.sendMessage(m.chat, {
        image: fs.readFileSync(banner),
        caption,
        mentions,
        contextInfo
      }, { quoted: m })
    } else {
      await conn.sendMessage(m.chat, { text: caption, mentions, contextInfo }, { quoted: m })
    }
  } catch (error) {
    console.error('[MENU] Error:', error)
    await m.reply('No se pudo mostrar el menú. Inténtalo nuevamente.')
  }
}

handler.command = /^(menu|help|ayuda|comandos|menú|\\?)$/i
handler.help = ['menu']
handler.tags = ['main']
handler.registered = true

export default handler
