import { voBufferCache } from '../../handler.js'

const handler = async (m, { conn, isAdmin, isOwner }) => {
  if (m.isGroup && !isAdmin && !isOwner) {
    return m.reply('Solo los administradores del grupo o el owner pueden usar este comando.')
  }

  const quoted = m.quoted
  if (!quoted) {
    return m.reply('Responde directamente a una foto, video o audio de visualización única.')
  }

  const id = m.msg?.contextInfo?.stanzaId || quoted.key?.id
  const hit = id ? voBufferCache.get(id) : null

  if (!hit?.buf?.length) {
    return m.reply(
      '❌ No tengo ese View Once en caché.\n' +
      'El bot tiene que haber estado encendido al recibirlo y debes responder directamente al mensaje original.'
    )
  }

  const { buf, type, mimetype, caption, ptt, seconds, gifPlayback } = hit
  const withCaption = caption ? { caption } : {}
  const withSeconds = seconds ? { seconds } : {}

  let payload
  switch (type) {
    case 'imageMessage':
      payload = { image: buf, mimetype: mimetype || 'image/jpeg', ...withCaption }
      break
    case 'videoMessage':
      payload = {
        video: buf,
        mimetype: mimetype || 'video/mp4',
        ...withCaption,
        ...withSeconds,
        ...(gifPlayback ? { gifPlayback: true } : {})
      }
      break
    case 'ptvMessage':
      payload = { video: buf, ptv: true, mimetype: mimetype || 'video/mp4', ...withSeconds }
      break
    case 'audioMessage':
      payload = {
        audio: buf,
        mimetype: mimetype || 'audio/ogg; codecs=opus',
        ptt: Boolean(ptt),
        ...withSeconds
      }
      break
    case 'stickerMessage':
      payload = { sticker: buf }
      break
    case 'documentMessage':
      payload = {
        document: buf,
        mimetype: mimetype || 'application/octet-stream',
        fileName: `viewonce_${Date.now()}`,
        ...withCaption
      }
      break
    default:
      return m.reply('Ese formato multimedia todavía no es compatible con este comando.')
  }

  try {
    return await conn.sendMessage(m.chat, payload, { quoted: m })
  } catch (error) {
    console.error('[readviewonce] Error al reenviar:', error?.stack || error)
    return m.reply('El archivo estaba en caché, pero no se pudo reenviar.')
  }
}

handler.command = ['readviewonce', 'read', 'ver', 'readvo', 'reveal', 'viewonce']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
