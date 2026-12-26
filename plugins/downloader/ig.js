import { precios, siHayTexto } from '../../lib/economia.js'

let handler = async (m, { conn, args }) => {
  const url = args[0]
  if (!/^https?:\\/\\/\\S*instagram\\.com\\//i.test(url || '')) {
    await m.reply('_Ingresa el link de la publicación, reel o video de Instagram que quieres descargar._')
    return false
  }

  const config = global.api?.marin
  if (!config?.url || !config?.key) {
    await m.reply('_Marin API no está configurada._')
    return false
  }

  await m.espera()
  try {
    const endpoint = new URL(`${config.url.replace(/\\/+$/, '')}/api/download/instagram`)
    endpoint.searchParams.set('url', url)
    endpoint.searchParams.set('apiKey', config.key)

    const response = await fetch(endpoint, { signal: AbortSignal.timeout(120000) })
    const result = await response.json().catch(() => null)

    if (!response.ok || !result?.status || !Array.isArray(result.data) || !result.data.length) {
      console.error('Marin API Instagram:', result)
      await m.reply(result?.message || '_No se encontraron archivos descargables en esa publicación de Instagram._')
      return false
    }

    for (const item of result.data) {
      if (!item?.url) continue

      const mediaResponse = await fetch(item.url, { signal: AbortSignal.timeout(120000) })
      if (!mediaResponse.ok) throw new Error(`Error al descargar el archivo (HTTP ${mediaResponse.status})`)

      const buffer = Buffer.from(await mediaResponse.arrayBuffer())
      if (!buffer.length) throw new Error('Instagram devolvió un archivo vacío')

      const contentType = String(mediaResponse.headers.get('content-type') || '').toLowerCase()
      const esImagen = contentType.startsWith('image/') || /\\.(jpe?g|png|webp)(?:\\?|$)/i.test(item.url)
      if (esImagen) {
        await conn.sendMessage(m.chat, { image: buffer, mimetype: contentType || 'image/jpeg', caption: 'Instagram' }, { quoted: m })
      } else {
        await conn.sendMessage(m.chat, { video: buffer, mimetype: 'video/mp4', caption: 'Instagram' }, { quoted: m })
      }
    }
    return true
  } catch (e) {
    console.error('❌ instagram:', e.message)
    await m.reply(global.messages?.error || '_Ocurrió un error al descargar el contenido de Instagram._')
    return false
  }
}

handler.command = ['ig', 'instagram']
handler.help = ['ig <url>']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler
