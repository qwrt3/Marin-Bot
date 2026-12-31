import fs from 'fs'
import { fileURLToPath } from 'url'
import os from 'os'

const banner = fileURLToPath(new URL('../../src/img/menu.jpg', import.meta.url))

const tags = {
main: '𝑰𝑵𝑭𝑶𝑩𝑶𝑻 🌸',
dl: '𝑫𝑬𝑺𝑪𝑨𝑹𝑮𝑨𝑺 🎀',
sticker: '𝑺𝑻𝑰𝑪𝑲𝑬𝑹 🧸',
bs: '𝑩𝑼𝑺𝑪𝑨𝑫𝑶𝑹 🔮',
eco: '𝑬𝑪𝑶𝑵𝑶𝑴𝑰𝑨 🍡',
owner: '𝑶𝑾𝑵𝑬𝑹 🪷',
group: '𝑮𝑹𝑼𝑷𝑶 🎎',
host: '𝑩𝑶𝑿𝑴𝑰𝑵𝑬 🏮',
socket: '𝑺𝑶𝑪𝑲𝑬𝑻 🪄',
tool: '𝑻𝑶𝑶𝑳𝑺 🎐'
}

function ucapan() {
  const h = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Panama',
    hour: '2-digit',
    hourCycle: 'h23'
  }).format(new Date()))
  if (h >= 18) return 'Buenas noches'
  if (h >= 12) return 'Buenas tardes'
  return 'Buenos días'
}

function clockString(ms) {
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000)
  const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60
  return [h, 'h ', m, 'm ', s, 's'].map(v => v.toString().padStart(2, '0')).join('')
}

const ownerName = () => [].concat(global.config?.owner)?.[0]?.name ?? 'Owner'

const descriptions = {
  menu: 'Muestra el menú de comandos y sus categorías.',
  ping: 'Comprueba si el bot está activo y muestra su velocidad de respuesta.',
  capcut: 'Descarga videos de plantillas o publicaciones de CapCut.',
  ig: 'Descarga fotos, reels y videos de Instagram.',
  spotify: 'Descarga una canción de Spotify en formato MP3.',
  x: 'Descarga imágenes y videos de una publicación de X (Twitter).',
  tiktok: 'Descarga videos o fotos de TikTok.',
  tiktokv2: 'Prueba la descarga de TikTok; admite álbumes de fotos y audio cuando están disponibles.',
  play: 'Busca una canción en YouTube y descarga su audio.',
  play2: 'Busca un video en YouTube y lo descarga.',
  dinero: 'Consulta tu saldo de yenes, experiencia y nivel.',
  banco: 'Consulta tus ahorros y administra los yenes del banco.',
  reclamar: 'Reclama tu recompensa diaria de yenes y experiencia.',
  duelo: 'Reta a otro miembro a un duelo de dados con una apuesta.',
  hora: 'Reclama la recompensa de yenes y experiencia por hora.',
  ricos: 'Muestra el ranking de usuarios con más yenes del grupo.',
  nivel: 'Consulta tu nivel, rol y progreso de experiencia.',
  subirnivel: 'Comprueba y procesa el progreso para subir de nivel.',
  loteria: 'Consulta el bote, compra boletos o sortea la lotería del grupo.',
  minar: 'Mina para conseguir yenes y experiencia.',
  minarxp: 'Mina para conseguir puntos de experiencia.',
  pareja: 'Envía o administra una propuesta para tener pareja en el grupo.',
  on: 'Activa una función del bot o del grupo.',
  off: 'Desactiva una función del bot o del grupo.',
  profile: 'Muestra la información y estadísticas de tu perfil.',
  reg: 'Registra tu cuenta para utilizar las funciones del bot.',
  admin: 'Administra participantes y ajustes del grupo.',
  link: 'Muestra el enlace de invitación del grupo.',
  mute: 'Silencia a un participante del grupo.',
  warn: 'Administra advertencias para los participantes.',
  welcome: 'Configura los mensajes de bienvenida y despedida.',
  pin: 'Busca imágenes en Pinterest.',
  apk: 'Busca aplicaciones Android.',
  letra: 'Busca la letra de una canción.',
  yts: 'Busca videos en YouTube.',
  api: 'Muestra información de la API configurada.',
  host: 'Muestra información del servidor donde funciona el bot.',
  lid: 'Consulta información de identificación de WhatsApp.',
  reggroup: 'Registra o consulta información del grupo.',
  restart: 'Reinicia el bot.',
  update: 'Actualiza los archivos del bot.',
  resetdb: 'Restablece datos de la base de datos.',
  resetlevel: 'Restablece los niveles de usuarios.',
  checkplugins: 'Comprueba el estado de los plugins.',
  subbot: 'Conecta una cuenta como subbot.',
  subbots: 'Muestra los subbots vinculados.',
  bots: 'Muestra las conexiones de bots disponibles.',
  join: 'Hace que el bot se una a un grupo mediante su enlace.',
  leave: 'Hace que el bot salga del grupo actual.',
  logout: 'Desconecta la sesión del subbot.',
  reload: 'Recarga la sesión del subbot.',
  self: 'Cambia el modo de privacidad del subbot.',
  setbotname: 'Cambia el nombre del subbot.',
  setbotowner: 'Configura el propietario del subbot.',
  setbotprefix: 'Cambia el prefijo del subbot.',
  setpfp: 'Cambia la foto de perfil del subbot.',
  setstatus: 'Actualiza el estado del subbot.',
  setusername: 'Cambia el nombre de usuario del subbot.',
  brat: 'Crea un sticker con estilo Brat y texto personalizado.',
  bratv: 'Crea un sticker animado con estilo Brat.',
  s: 'Crea un sticker a partir de una imagen o video.',
  sa: 'Crea un sticker con audio.',
  sb: 'Crea un sticker con el efecto disponible.',
  wm: 'Cambia el nombre del paquete y autor de un sticker.'
}

function descripcionComando(commands, tags) {
  for (const command of commands) {
    const key = String(command || '').replace(/^\\.+/, '').split(/[ <]/)[0].toLowerCase()
    if (descriptions[key]) return descriptions[key]
  }
  const category = (Array.isArray(tags) ? tags : [tags]).find(Boolean)
  const defaults = {
    main: 'Muestra información y herramientas principales del bot.',
    dl: 'Descarga contenido multimedia desde el servicio indicado.',
    sticker: 'Crea, modifica o administra stickers.',
    bs: 'Busca contenido en los servicios disponibles.',
    eco: 'Administra tu economía, yenes y experiencia.',
    owner: 'Ejecuta una herramienta de administración del propietario.',
    group: 'Administra participantes y funciones del grupo.',
    host: 'Consulta información del alojamiento del bot.',
    socket: 'Administra la conexión y configuración de los subbots.',
    tool: 'Utiliza una herramienta auxiliar del bot.'
  }
  return defaults[category] || 'Ejecuta esta función del bot.'
}

let handler = async (m, { conn, usedPrefix, user, chat }) => {
  try {
    m.react('🌸')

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
    const version = global.config?.bot?.version || '2.0'

    let help = Object.values(global.plugins || {})
      .filter(plugin => !plugin.disabled)
      .map(plugin => ({
        help: Array.isArray(plugin.help) ? plugin.help : [plugin.help],
        tags: Array.isArray(plugin.tags) ? plugin.tags : [plugin.tags],
        prefix: 'customPrefix' in plugin,
        coins: plugin.coins,
        premium: plugin.premium,
        desc: descripcionComando(Array.isArray(plugin.help) ? plugin.help : [plugin.help], plugin.tags)
      }))

    if (!chat?.nsfw) {
      delete tags.nsfw
      delete tags.ansfw
    }

    const totalVisibleCommands = help
      .filter(plugin => plugin.help && plugin.tags)
      .reduce((total, plugin) => total + plugin.help.filter(Boolean).length, 0)
    const dateParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Panama',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).formatToParts(new Date())
    const fecha = ['day', 'month', 'year']
      .map(type => dateParts.find(part => part.type === type)?.value || '')
      .join('/')
    const before = `
💖 ¡𝗛𝗼𝗹𝗮! ${ucapan()}, *${name}*.

⃞̨࣪▒ 🎀̨ᩧ 𝗖𝗿𝗲𝗮𝗱𝗼𝗿 : *${ownerName()}*
⃞̨࣪▒ 🩰̨ᩧ 𝗣𝗋𝖾𝖿𝗶𝗑 𝗔𝖼𝗍𝗂𝗏𝗈:  ﹙ *${p}* ﹚
⃞̨࣪▒ 🦢̨ᩧ 𝗖𝗈𝗺𝗮𝗇𝖽𝗈𝘀:  *${totalVisibleCommands}*
⃞̨࣪▒ 🪞̨ᩧ 𝗨𝘀𝗎𝖺𝗋𝗂𝗈𝗌:  *${rtotalreg}*
⃞̨࣪▒ 💴̨ᩧ 𝗠𝗈𝗇𝖾𝖽𝖺:  *Yen (¥)*
⃞̨࣪▒ 🌸̨ᩧ 𝗩𝖾𝗋𝗌𝗂𝗈́𝗇:  *${version}*
⃞̨࣪▒ 📅̨ᩧ 𝗙𝖾𝖼𝗁𝖺:  *${fecha}*
`

    const header = `乂 ` + '`%category`' + `\n`
    const body = `\t◦  ` + '`%cmd`' + ` %isdiamond %isPremium\n`
    const footer = `\n`
    const after = ''

    const normalizeCategory = value => String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()

    const rawCommand = String(m.text || m.body || '').trim()
    const requestedCategory = normalizeCategory(rawCommand.replace(/^\S+\s*/, ''))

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
            .trim() + `\\n> ${menu.desc}`
        ))
      return header.replace(/%category/g, tags[tag]) + '\n' + commands.join('\n') + footer
    }

    let selectedCategory = ''
    if (requestedCategory) {
      selectedCategory = categoryKeys.find(tag =>
        normalizeCategory(tag) === requestedCategory ||
        normalizeCategory(tags[tag]) === requestedCategory
      ) || ''
      if (!selectedCategory) {
        const available = categoryKeys.map(tag => `• ${p}menu ${tag}`).join('\n')
        return m.reply(`La categoría *${requestedCategory}* no existe.\n\nCategorías disponibles:\n${available}`)
      }
    }

    const categoryList = categoryKeys.map(tag =>
      `• ${p}menu ${tag} — ${tags[tag]}`
    ).join('\n')

    const bodySection = selectedCategory
      ? categoryContent(selectedCategory)
      : '*MENÚ POR CATEGORÍAS*\n' + categoryList
    const _text = [before, bodySection, after].join('\n')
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
    await conn.sendMessage(m.chat, { text: '❎ Lo sentimos, el menú tiene un error\\n\\n' + String(e) }, { quoted: m })
  }
}

handler.command = /^(menu|help|ayuda|comandos|menú|\?)$/i
handler.help = ['menu']
handler.tags = ['main']
handler.registered = true

export default handler
