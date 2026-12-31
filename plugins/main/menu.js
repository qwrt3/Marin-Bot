import fs from 'fs'
import { fileURLToPath } from 'url'
import os from 'os'

const banner = fileURLToPath(new URL('../../src/img/menu.jpg', import.meta.url))

const tags = {
Main: '𝑰𝑵𝑭𝑶𝑩𝑶𝑻 🌸',
dl: '𝑫𝑬𝑺𝑪𝑨𝑹𝑮𝑨𝑺 🎀',
sticker: '𝑺𝑻𝑰𝑪𝑲𝑬𝑹 🧸',
bs: '𝑩𝑼𝑺𝑪𝑨𝑫𝑶𝑹𝑬𝑺 🔮',
eco: '𝑬𝑪𝑶𝑵𝑶𝑴𝑰𝑨 🍡',
owner: '𝑶𝑾𝑵𝑬𝑹 🪷',
group: '𝑮𝑹𝑼𝑷𝑶 🎎',
host: '𝑩𝑶𝑿𝑴𝑰𝑵𝑬 🏮',
socket: '𝑺𝑶𝑪𝑲𝑬𝑻 🪄',
tool: '𝑻𝑶𝑶𝑳𝑺 🎐'
}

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
    const name = user?.name || m.pushName || await conn.getName(m.sender)
    const platform = os.platform()
    const uptime = clockString(process.uptime() * 1000)
    const totalfeatures = Object.values(global.plugins || {}).filter(v => v.help && v.tags).length
    const totalreg = Object.keys(global.db?.data?.users || {}).length
    const rtotalreg = Object.values(global.db?.data?.users || {}).filter(u => u.registered).length
    const mode = global.opts?.self ? 'Private' : 'Public'
    const botName = global.config?.bot?.name || global.wm || 'Marin Kitagawa'
    const apimarin = global.api?.url || 'No configurada'
    const version = global.config?.bot?.version || '1.0.0'

    let help = Object.values(global.plugins || {})
      .filter(plugin => !plugin.disabled)
      .map(plugin => ({
        help: Array.isArray(plugin.help) ? plugin.help : [plugin.help],
        tags: Array.isArray(plugin.tags) ? plugin.tags : [plugin.tags],
        prefix: 'customPrefix' in plugin,
        coins: plugin.coins,
        premium: plugin.premium
      }))

    for (let plugin of help) {
      if (plugin?.tags) {
        for (let tag of plugin.tags) {
          if (tag && !(tag in tags)) tags[tag] = tag
        }
      }
    }

    if (!chat?.nsfw) {
      delete tags.nsfw
      delete tags.ansfw
    }

    // Menú principal
    const before = `
𝑴𝑨𝑹𝑰𝑵 𝑩𝑶𝑻

🍄 ${ucapan()} @${m.sender.split('@')[0]}

≡ 💖 \`𝗡𝗼𝗺𝗯𝗿𝗲 :\` ${name}
≡ 💴 \`𝗬𝗲𝗻𝗲𝘀 :\` ¥${user?.dinero ?? 0}
≡ 🍓 \`𝗛𝗼𝘀𝘁𝗶𝗻𝗴:\` BoxMine
≡ 🫧 \`𝗔𝗽𝗶 :\` ${apimarin}
≡ 😻 \`𝗖𝗿𝗲𝗮𝗱𝗼𝗿 :\` ${ownerName()}
≡ 🎀 \`𝗣𝗿𝗲𝗳𝗶𝘅 :\` [ *${p}* ]
≡ 🌸 \`𝗩𝗲𝗿𝘀𝗶𝗼𝗻 :\` ${version}}
≡ 👤 \`𝗨𝘀𝘂𝗮𝗿𝗶𝗼𝘀 :\` ${rtotalreg}
`

    const header = `乂 \`%category\`\n`
    const body = `\t◦  \`%cmd\` %isdiamond %isPremium\n`
    const footer = `\n`
    const after = `\n${botName} | Powered By ${ownerName()}`

    const normalizeCategory = value => String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .trim()

    const requestedCategory = normalizeCategory(
      String(m.text || m.body || '').trim().split(/\\s+/).slice(1).join(' ')
    )

    const categoryKeys = Object.keys(tags).filter(tag =>
      help.some(menu => menu.tags?.includes(tag) && menu.help?.some(Boolean))
    )

    const categoryContent = tag => {
      const commands = help
        .filter(menu => menu.tags?.includes(tag) && menu.help)
        .flatMap(menu => menu.help.map(helpCmd =>
          body
            .replace(/%cmd/g, menu.prefix ? helpCmd : p + helpCmd)
            .replace(/%isdiamond/g, menu.coins ? '¥' : '')
            .replace(/%isPremium/g, menu.premium ? '🪙' : '')
            .trim()
        ))
      return header.replace(/%category/g, tags[tag]) + '\\n' + commands.join('\\n') + footer
    }

    let selectedCategory = ''
    if (requestedCategory) {
      selectedCategory = categoryKeys.find(tag =>
        normalizeCategory(tag) === requestedCategory ||
        normalizeCategory(tags[tag]) === requestedCategory
      ) || ''
      if (!selectedCategory) {
        const available = categoryKeys.map(tag => `• ${p}menu ${tag}`).join('\\n')
        return m.reply(`La categoría *${requestedCategory}* no existe.\\n\\nCategorías disponibles:\\n${available}`)
      }
    }

    const categoryList = categoryKeys.map(tag =>
      `• ${p}menu ${tag} — ${tags[tag]}`
    ).join('\\n')

    const _text = selectedCategory
      ? [before, categoryContent(selectedCategory), after].join('\\n')
      : [before, '*MENÚ POR CATEGORÍAS*\\n' + categoryList, after].join('\\n')

    const text = _text.trim()
    const mentions = [m.sender]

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
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:${botName};Bot;;;\nFN:${botName.replace(/[^a-zA-Z0-9]/g, '')}\nTEL;waid=${m.sender.split('@')[0]}:${m.sender.split('@')[0]}\nEND:VCARD`
        }
      }
    }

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
