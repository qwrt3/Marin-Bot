import { createSticker, autorSticker } from '../../lib/sticker.js'

const isImage = media => media && (
  media.mtype === 'stickerMessage' ||
  /^image\//i.test(media.mimetype || '')
)

const handler = async (m, { conn, user }) => {
  const source = isImage(m) ? m : isImage(m.quoted) ? m.quoted : null

  if (!source) {
    return m.reply('_Envía una captura o responde a una imagen con *.sr* para recortar los stickers visibles._')
  }

  await m.espera()

  try {
    const config = global.api
    if (!config?.url || !config?.key) {
      throw new Error('La configuración de Marín API no está disponible.')
    }

    const input = await source.download()
    if (!input?.length) throw new Error('No pude descargar la imagen.')

    const mime = (source.mimetype || 'image/jpeg').split(';')[0].toLowerCase()
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) {
      throw new Error('La API solo acepta imágenes PNG, JPG o WEBP.')
    }

    const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
    const form = new FormData()
    form.append('image', new Blob([input], { type: mime }), `image.${extension}`)

    const endpoint = new URL('/api/sticker/cutout', config.url)
    endpoint.searchParams.set('apiKey', config.key)

    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(90000)
    })

    const raw = await response.text()
    let data

    try {
      data = JSON.parse(raw)
    } catch {
      const preview = raw.slice(0, 180).replace(/\s+/g, ' ')
      throw new Error(`Marín API devolvió una respuesta no válida (HTTP ${response.status}): ${preview || '(vacía)'}`)
    }

    if (!response.ok || data?.status !== true) {
      throw new Error(data?.error || data?.message || `Marín API respondió HTTP ${response.status}.`)
    }

    if (!Array.isArray(data.stickers) || !data.stickers.length) {
      throw new Error('Marín API no detectó stickers en esa imagen.')
    }

    let sent = 0
    for (const item of data.stickers.slice(0, 24)) {
      if (!item?.data) continue

      const image = Buffer.from(item.data, 'base64')
      if (!image.length) continue

      const sticker = await createSticker(image, {
        isVideo: false,
        ...autorSticker(m, user)
      })

      await conn.sendMessage(m.chat, { sticker }, { quoted: m })
      sent++
    }

    if (!sent) throw new Error('La API no devolvió imágenes de stickers válidas.')
    if (sent > 1) await m.reply(`Listo, recorté ${sent} stickers.`)
  } catch (error) {
    console.error('[sticker-cutout]', error)
    await m.reply(`_No pude recortar los stickers._\n${error.message || global.messages?.error || ''}`)
    return false
  }
}

handler.command = /^(sr|cutout|removebg)$/i
handler.help = ['sr (responde a una captura con stickers)']
handler.tags = ['sticker']
handler.registered = true

export default handler
