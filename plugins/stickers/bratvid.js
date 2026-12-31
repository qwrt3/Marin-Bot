import { createSticker, autorSticker } from '../../lib/sticker.js'

const handler = async (m, { conn, text, user }) => {
  const prompt = String(text || '').trim()
  if (!prompt) {
    return m.reply('Escribe el texto para generar el Brat animado. Ejemplo: .bratvid Hola')
  }

  await m.espera()

  try {
    const config = global.api
    if (!config?.url || !config?.key) throw new Error('La API de Marin no está configurada correctamente.')
    const endpoint = new URL('/api/generate/bratvid', config.url)
    endpoint.searchParams.set('apiKey', config.key)
    endpoint.searchParams.set('text', prompt)

    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json, video/mp4' },
      signal: AbortSignal.timeout(90000)
    })

    if (!response.ok) {
      throw new Error(`Marin API respondió HTTP ${response.status}.`)
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    let videoBuffer

    if (contentType.includes('application/json')) {
      const data = await response.json()
      if (data?.status !== true || !data?.result?.url) {
        throw new Error(data?.message || data?.error || 'La API no devolvió la URL del video.')
      }

      const mediaUrl = new URL(data.result.url)
      if (mediaUrl.protocol !== 'https:' || mediaUrl.origin !== new URL(config.url).origin) {
        throw new Error('La API devolvió una URL de video no válida.')
      }

      const mediaResponse = await fetch(mediaUrl, {
        headers: { Accept: 'video/mp4, video/*' },
        signal: AbortSignal.timeout(90000)
      })
      if (!mediaResponse.ok) {
        throw new Error(`No pude descargar el video generado (HTTP ${mediaResponse.status}).`)
      }

      videoBuffer = Buffer.from(await mediaResponse.arrayBuffer())
    } else if (contentType.startsWith('video/')) {
      videoBuffer = Buffer.from(await response.arrayBuffer())
    } else {
      throw new Error(`Formato inesperado de Marin API: ${contentType || 'desconocido'}.`)
    }

    if (!videoBuffer.length) throw new Error('La API devolvió un video vacío.')

    // Reutiliza el convertidor FFmpeg y los metadatos EXIF del sistema de stickers del bot.
    const sticker = await createSticker(videoBuffer, {
      isVideo: true,
      ...autorSticker(m, user)
    })

    return await conn.sendMessage(m.chat, { sticker }, { quoted: m })
  } catch (error) {
    console.error('[bratvid]', error)
    return m.reply(`No pude generar el sticker Brat animado: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(bratvid)$/i
handler.help = ['bratvid <texto>']
handler.tags = ['tool']
handler.registered = true

handler.desc = 'Genera un sticker animado estilo Brat a partir de un texto.'

export default handler
