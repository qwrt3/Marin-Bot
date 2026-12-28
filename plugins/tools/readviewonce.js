import { downloadContentFromMessage } from '@whiskeysockets/baileys'

const WRAPPERS = [
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'deviceSentMessage'
]

function extraerMedia(message) {
  let current = message
  let esViewOnce = false
  let profundidad = 0

  while (current && typeof current === 'object' && profundidad++ < 10) {
    const wrapper = WRAPPERS.find(key => current[key]?.message)

    if (wrapper) {
      if (wrapper.startsWith('viewOnceMessage')) esViewOnce = true
      current = current[wrapper].message
      continue
    }

    const type = Object.keys(current).find(key =>
      key === 'imageMessage' || key === 'videoMessage'
    )

    if (type) {
      const media = current[type]
      if (media?.viewOnce === true || media?.isViewOnce === true) esViewOnce = true
      return { type, media, esViewOnce }
    }

    return null
  }

  return null
}

async function descargarStream(media, tipo) {
  const stream = await downloadContentFromMessage(media, tipo)
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return Buffer.concat(chunks)
}

const handler = async (m, { conn }) => {
  if (!m.quoted) {
    return m.reply('Responde a un mensaje de visualización única.')
  }

  const contextInfo = m.msg?.contextInfo
  const candidates = [
    contextInfo?.quotedMessage,
    m.quoted.message,
    m.quoted.msg ? { [m.quoted.mtype]: m.quoted.msg } : null
  ].filter(Boolean)

  let found = null
  for (const candidate of candidates) {
    const result = extraerMedia(candidate)
    if (result?.esViewOnce) {
      found = result
      break
    }
  }

  if (!found) {
    return m.reply('No pude reconocer el formato de ese mensaje. Responde directamente a la foto o video original.')
  }

  const mediaType = found.type === 'imageMessage' ? 'image' : 'video'
  let buffer
  let streamError

  // Método directo para Baileys 7.
  try {
    buffer = await descargarStream(found.media, mediaType)
  } catch (error) {
    streamError = error
    console.error('[readviewonce] downloadContentFromMessage:', error?.stack || error)
  }

  // Respaldo con el descargador que ya utiliza el adaptador smsg del bot.
  if (!buffer?.length && typeof m.quoted.download === 'function') {
    try {
      buffer = await m.quoted.download()
    } catch (error) {
      console.error('[readviewonce] quoted.download:', error?.stack || error)
    }
  }

  if (!buffer?.length) {
    console.error('[readviewonce] No se obtuvo contenido multimedia.', {
      tipo: mediaType,
      id: m.quoted.key?.id,
      error: streamError?.message
    })
    return m.reply('Baileys no pudo descifrar el archivo. Reenvía el mensaje de visualización única y vuelve a responderlo.')
  }

  try {
    const media = mediaType === 'image'
      ? { image: buffer }
      : { video: buffer }

    return await conn.sendMessage(
      m.chat,
      { ...media, caption: found.media.caption || '' },
      { quoted: m }
    )
  } catch (error) {
    console.error('[readviewonce] Error enviando el archivo:', error?.stack || error)
    return m.reply('El archivo se descargó, pero WhatsApp no permitió enviarlo.')
  }
}

handler.command = ['readviewonce', 'read', 'ver', 'readvo']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
