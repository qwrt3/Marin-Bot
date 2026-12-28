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
      // Algunas variantes de Baileys entregan el flag en el propio mediaMessage.
      if (media?.viewOnce === true || media?.isViewOnce === true) esViewOnce = true
      return { type, media, esViewOnce }
    }

    return null
  }

  return null
}

const handler = async (m, { conn }) => {
  if (!m.quoted) {
    return m.reply('Responde a un mensaje de visualización única.')
  }

  // En Baileys 7, normalizeMessageContent puede desenvolver el wrapper.
  // Revisamos primero el quotedMessage original y después las variantes normalizadas.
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
    return m.reply('No pude identificar el contenido como visualización única. Responde directamente a la foto o video original.')
  }

  try {
    const mediaType = found.type === 'imageMessage' ? 'image' : 'video'
    const stream = await downloadContentFromMessage(found.media, mediaType)
    const chunks = []

    for await (const chunk of stream) chunks.push(chunk)

    const buffer = Buffer.concat(chunks)
    if (!buffer.length) throw new Error('El archivo descargado está vacío.')

    const media = mediaType === 'image'
      ? { image: buffer }
      : { video: buffer }

    return conn.sendMessage(
      m.chat,
      { ...media, caption: found.media.caption || '' },
      { quoted: m }
    )
  } catch (error) {
    console.error('[readviewonce]:', error)
    return m.reply('No pude descargar ese archivo. Puede haber expirado o WhatsApp no permite recuperarlo.')
  }
}

handler.command = ['readviewonce', 'read', 'ver', 'readvo']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
