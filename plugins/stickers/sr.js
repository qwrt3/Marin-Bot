import { createSticker, autorSticker } from '../../lib/sticker.js'

const isImage = media => media && (
  media.mtype === 'stickerMessage' ||
  /^image\//i.test(media.mimetype || '')
)

const getResultUrl = data => {
  const result = data?.result ?? data?.data ?? data
  return result?.url ||
    result?.image_url ||
    result?.imageUrl ||
    result?.download_url ||
    result?.downloadUrl ||
    result?.output ||
    null
}

const handler = async (m, { conn, user }) => {
  const source = isImage(m) ? m : isImage(m.quoted) ? m.quoted : null

  if (!source) {
    return m.reply('_Envía o responde a una imagen con *.sr* para quitarle el fondo._')
  }

  await m.espera()

  try {
    const config = global.api
    if (!config?.url || !config?.key) {
      throw new Error('La configuración de Marin API no está disponible.')
    }

    const input = await source.download()
    if (!input?.length) throw new Error('No pude descargar la imagen.')

    const mime = source.mimetype || 'image/jpeg'
    const extension = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg'
    const form = new FormData()
    form.append('image', new Blob([input], { type: mime }), `image.${extension}`)

    const endpoint = new URL('/api/sticker/cutout', config.url)
    endpoint.searchParams.set('apiKey', config.key)

    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      headers: { accept: 'image/*, application/json' },
      signal: AbortSignal.timeout(90000)
    })

    const contentType = (response.headers.get('content-type') || '').toLowerCase()

    if (!response.ok) {
      const errorText = await response.text().catch(() => '')
      let message = `Marin API respondió HTTP ${response.status}.`
      try {
        const errorJson = JSON.parse(errorText)
        message = errorJson?.message || errorJson?.error || message
      } catch {}
      throw new Error(message)
    }

    let output

    if (contentType.includes('application/json')) {
      const raw = await response.text()
      let data

      try {
        data = JSON.parse(raw)
      } catch (error) {
        const preview = raw.slice(0, 180).replace(/\s+/g, ' ')
        throw new Error(`Marin API devolvió JSON inválido. Respuesta: ${preview || '(vacía)'}`)
      }

      if (data?.status === false) {
        throw new Error(data?.message || data?.error || 'La API no pudo quitar el fondo.')
      }

      const imageUrl = getResultUrl(data)
      if (imageUrl) {
        const mediaUrl = new URL(imageUrl, config.url)
        if (!['http:', 'https:'].includes(mediaUrl.protocol)) {
          throw new Error('La API devolvió un enlace de imagen no válido.')
        }
        const imageResponse = await fetch(mediaUrl, {
          headers: { accept: 'image/*' },
          signal: AbortSignal.timeout(60000)
        })
        if (!imageResponse.ok) {
          throw new Error(`No pude descargar el resultado (HTTP ${imageResponse.status}).`)
        }
        output = Buffer.from(await imageResponse.arrayBuffer())
      } else {
        const base64 = data?.result?.base64 || data?.data?.base64 || data?.base64
        if (!base64) throw new Error(data?.message || data?.error || 'La API no devolvió la imagen procesada.')
        output = Buffer.from(base64.replace(/^data:image\/[^;]+;base64,/i, ''), 'base64')
      }
    } else if (contentType.startsWith('image/')) {
      output = Buffer.from(await response.arrayBuffer())
    } else {
      const raw = await response.text().catch(() => '')
      throw new Error(`Formato de respuesta no compatible: ${contentType || 'desconocido'}. ${raw.slice(0, 120)}`)
    }

    if (!output?.length) throw new Error('La imagen procesada está vacía.')

    const sticker = await createSticker(output, {
      isVideo: false,
      ...autorSticker(m, user)
    })
    await conn.sendMessage(m.chat, { sticker }, { quoted: m })
  } catch (error) {
    console.error('[sticker-cutout]', error)
    await m.reply(`_No pude quitar el fondo de la imagen._\n${error.message || global.messages?.error || ''}`)
    return false
  }
}

handler.command = /^(sr|cutout|removebg)$/i
handler.help = ['sr (responde a una imagen)']
handler.tags = ['sticker']
handler.registered = true

export default handler
