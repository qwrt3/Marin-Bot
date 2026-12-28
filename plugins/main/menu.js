import fs from 'fs'
import { fileURLToPath } from 'url'
import os from 'os'

const banner = fileURLToPath(new URL('../../src/img/menu.jpg', import.meta.url))


const tags = {
  main: 'INFOBOT ℹ️',
  dl: 'DESCARGAS 🚀',
  sticker: 'STICKERS ❄️',
  bs: 'BUSCADORES 🔍',
  eco: 'ECONOMÍA 🌱',
  socket: 'SOCKET 🌸',
  tool: 'TOOLS 🔨'
}

const categoryAliases = {
  info: 'main',
  host: 'main',
  boxmine: 'main',
  infobot: 'main',
  api: 'main',
  tools: 'tool',
  utilities: 'tool'
}

const categoryOrder = ['main', 'dl', 'sticker', 'bs', 'eco', 'socket', 'tool']


function ucapan() {
  const h = new Date().getHours()
  if (h >= 18) return 'Good night. 🌃'
  if (h >= 15) return 'Good afternoon. 🌇'
  if (h >= 10) return 'Good afternoon. 🌇'
  if (h >= 4) return 'Good morning. ⛅'
  return 'Hello.'
}

function clockString(ms) {
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000)
  const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60
  return [h, 'h ', m, 'm ', s, 's'].map(v => v.toString().padStart(2, '0')).join('')
}

const ownerName = () => [].concat(global.config?.owner)?.[0]?.name ?? 'Owner'


let handler = async (m, { conn, usedPrefix, user, chat }) => {
  try {
    m.react('🍂')
    
    const p = usedPrefix
    // m.sender identifica al usuario que ejecutó el comando.
    const mentionJid = m.sender
    const senderNumber = mentionJid?.split('@')[0] || ''
    const name = user?.name || m.pushName || await conn.getName(m.sender)
    const platform = os.platform()
    const uptime = clockString(process.uptime() * 1000)
    const totalfeatures = Object.values(global.plugins || {}).filter(v => v.help && v.tags).length
    const totalreg = Object.keys(global.db?.data?.users || {}).length
    const rtotalreg = Object.values(global.db?.data?.users || {}).filter(u => u.registered).length
    const mode = global.opts?.self ? 'Private' : 'Public'
    const botName = global.config?.bot?.name || global.wm || 'Marin Kitagawa'
    const apimarin = global.api.marin.url
    const version = global.config?.bot?.version || '1.0.0'
    
    
    let help = Object.values(global.plugins || {})
      .filter(plugin => !plugin.disabled)
      .map(plugin => ({
        help: Array.isArray(plugin.help) ? plugin.help : [plugin.help],
        tags: Array.isArray(plugin.tags) ? plugin.tags : [plugin.tags],
        prefix: 'customPrefix' in plugin,
        diamond: plugin.diamond,
        premium: plugin.premium
      }))
    
    const normalizeTag = tag => categoryAliases[String(tag || '').toLowerCase()] || String(tag || '').toLowerCase()

    const availableTags = [...new Set(
      help.flatMap(plugin => plugin.tags || [])
        .filter(Boolean)
        .map(normalizeTag)
        .filter(tag => chat?.nsfw || !['nsfw', 'ansfw'].includes(tag))
    )]

    const orderedTags = [
      ...categoryOrder.filter(tag => availableTags.includes(tag)),
      ...availableTags.filter(tag => !categoryOrder.includes(tag)).sort((a, b) => a.localeCompare(b))
    ]

    const categoryLabels = { ...tags }
    for (const tag of orderedTags) {
      if (!categoryLabels[tag]) categoryLabels[tag] = tag.toUpperCase()
    }

    // Fuck World 
    const before = `
「 ${botName} ㊎ 」

🍄 ${ucapan()} @${senderNumber}

  乂 \`I  N  F  O\`
  
≡ \`Bot Name :\` ${botName}
≡ \`Host :\` BoxMine
≡ \`Api :\` ${apimarin}
≡ \`Uptime :\` ${uptime}
≡ \`Version :\` ${version}
`
    
    
    
    const header = `乂 \`%category\`\n`
    const body = `\t◦  \`%cmd\` %isdiamond %isPremium\n`
    const footer = `\n`
    const after = `\n${botName} | Powered By ${ownerName()}`
    
    let _text = [
      before,
      ...orderedTags.map(tag => {
        const commands = help
          .filter(menu => (menu.tags || []).some(item => normalizeTag(item) === tag) && menu.help)
          .flatMap(menu => menu.help.map(helpCmd => ({
            command: helpCmd,
            prefix: menu.prefix,
            diamond: menu.diamond,
            premium: menu.premium
          })))
          .sort((a, b) => a.command.localeCompare(b.command, 'es', { sensitivity: 'base' }))

        if (!commands.length) return ''

        return header.replace(/%category/g, categoryLabels[tag]) + '\n' + [
          ...commands.map(item => body
            .replace(/%cmd/g, item.prefix ? item.command : p + item.command)
            .replace(/%isdiamond/g, item.diamond ? '💎' : '')
            .replace(/%isPremium/g, item.premium ? '🪙' : '')
            .trim()),
          footer
        ].join('\n')
      }).filter(Boolean),
      after
    ].join('\n')
    
    const text = _text.trim()
    const mentions = mentionJid ? [mentionJid] : []
    
    // Usar la configuración del canal si está disponible; fallback evita
    // que el menú falle si el plugin se ejecuta en otro contexto.
    const canal = global.canal || {
      ch: '120363415145211181@newsletter',
      name: '𝑴𝒂𝒓𝒊𝒏 𝑪𝒉𝒂𝒏𝒏𝒆𝒍'
    }

    const newsletterContext = {
      forwardingScore: 999,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: canal.ch,
        newsletterName: canal.name,
        serverMessageId: 0
      }
    }

    const fkontak = {
      key: { participants: '0@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false, id: 'Halo' },
      message: {
        contactMessage: {
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:${botName};Bot;;;\nFN:${botName.replace(/[^a-zA-Z0-9]/g, '')}\nTEL;waid=${senderNumber}:${senderNumber}\nEND:VCARD`
        }
      }
    };
    
    if (fs.existsSync(banner)) {
      await conn.sendMessage(m.chat, {
        image: fs.readFileSync(banner),
        caption: text,
        mentions,
        contextInfo: newsletterContext
      }, { quoted: fkontak })
    } else {
      await conn.sendMessage(m.chat, {
        text,
        mentions,
        contextInfo: newsletterContext
      }, { quoted: fkontak })
    }
    
  } catch (e) {
    console.error('[MENU] Error:', e)
    await conn.sendMessage(m.chat, { text: '❎ Lo sentimos, el menú tiene un error\n\n' + String(e) }, { quoted: m })
  }
}

handler.command = /^(menu|help|ayuda|comandos|menú|\?)$/i
handler.help = ['menu']
handler.tags = ['main']
handler.registered = true

export default handler