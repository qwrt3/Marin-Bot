import {
  captureViewOnce,
  getViewOnce,
  downloadViewOnce,
  buildViewOncePayload
} from '../../lib/viewonce.js'

async function before(m) {
  // m.message conserva el mensaje original recibido por Baileys.
  captureViewOnce(m?.message, m?.key?.id)
  return false
}

const handler = async (m, { conn, isAdmin, isOwner }) => {
  if (m.isGroup && !isAdmin && !isOwner) {
    return m.reply('Solo los administradores del grupo o el owner pueden usar este comando.')
  }

  const quoted = m.quoted
  if (!quoted) {
    return m.reply('Responde directamente a una foto, video o audio de visualización única.')
  }

  const stanzaId = m.msg?.contextInfo?.stanzaId || quoted.key?.id
  const rawQuoted = m.msg?.contextInfo?.quotedMessage

  // Primero se intenta reconocer el wrapper original; la caché cubre
  // los casos en los que Baileys ya normalizó el mensaje citado.
  const fromQuote = captureViewOnce(rawQuoted, '__readviewonce_probe__')
    ? getViewOnce('__readviewonce_probe__')
    : null

  const cached = getViewOnce(stanzaId)
  const revealed = fromQuote || cached

  if (!revealed) {
    return m.reply('No pude reconocer el mensaje como View Once. Responde al mensaje original, no a una captura o reenvío.')
  }

  const downloadData = {
    ...revealed,
    remoteJid: quoted.key?.remoteJid || m.chat,
    id: stanzaId,
    participant: quoted.key?.participant
  }

  const buffer = await downloadViewOnce(conn, downloadData, quoted)
  if (!buffer?.length) {
    return m.reply('WhatsApp/Baileys no entregó el archivo multimedia. Si el mensaje llegó como no disponible en este dispositivo, no existe contenido que el comando pueda descargar.')
  }

  const payload = buildViewOncePayload(revealed, buffer)
  if (!payload) {
    return m.reply('Ese formato multimedia todavía no es compatible con este comando.')
  }

  try {
    return await conn.sendMessage(m.chat, payload, { quoted: m })
  } catch (error) {
    console.error('[readviewonce] Error al reenviar:', error?.stack || error)
    return m.reply('El archivo se descargó, pero no se pudo reenviar.')
  }
}

handler.before = before
handler.command = ['readviewonce', 'read', 'ver', 'readvo', 'reveal', 'viewonce']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
