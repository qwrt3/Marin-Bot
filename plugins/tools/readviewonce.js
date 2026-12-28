import { downloadContentFromMessage } from '@whiskeysockets/baileys'

const handler = async (m, { conn }) => {
  if (!m.quoted) {
    return m.reply('Responde a un mensaje de visualización única.')
  }

  // Conserva el mensaje original: smsg normaliza algunos contenedores de Baileys.
  let quoted = m.msg?.contextInfo?.quotedMessage || m.quoted.message
  let viewOnce = false

  while (quoted) {
    const key = Object.keys(quoted).find(k =>
      ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'].includes(k)
    )

    if (key) {
      viewOnce = true
      quoted = quoted[key]?.message
      continue
    }

    const ephemeral = quoted.ephemeralMessage
    if (ephemeral?.message) {
      quoted = ephemeral.message
      continue
    }

    break
  }

  if (!viewOnce) {
    return m.reply('Ese mensaje no es de visualización única.')
  }

  const type = quoted && Object.keys(quoted).find(k =>
    k === 'imageMessage' || k === 'videoMessage'
  )

  if (!type) {
    return m.reply('El mensaje de visualización única no contiene una imagen ni un video compatible.')
  }

  try {
    const mediaType = type === 'imageMessage' ? 'image' : 'video'
    const stream = await downloadContentFromMessage(quoted[type], mediaType)
    const chunks = []

    for await (const chunk of stream) chunks.push(chunk)

    const buffer = Buffer.concat(chunks)
    if (!buffer.length) throw new Error('El archivo descargado está vacío.')

    const isVideo = mediaType === 'video'
    const media = isVideo ? { video: buffer } : { image: buffer }
    const caption = quoted[type].caption || ''

    return conn.sendMessage(
      m.chat,
      { ...media, caption },
      { quoted: m }
    )
  } catch (error) {
    console.error('[readviewonce]:', error)
    return m.reply('No pude recuperar ese archivo. Puede que haya expirado o que WhatsApp no permita descargarlo.')
  }
}

handler.command = ['readviewonce', 'read', 'ver', 'readvo']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
