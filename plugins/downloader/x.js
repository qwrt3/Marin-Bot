import { precios, siHayTexto } from '../../lib/economia.js'

let handler = async (m, { conn, args }) => {
  const url = args[0]
  if (!/^https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\//i.test(url || '')) {
    await m.reply('_Ingresa el link del tweet o publicación de X que quieres descargar._')
    return false
  }

  await m.espera()
  try {
    const endpoint = new URL(`${global.api.marin.url.replace(/\/+$/, '')}/api/download/twitter`)
    endpoint.searchParams.set('url', url)
    endpoint.searchParams.set('apiKey', global.api.marin.key)

    const response = await fetch(endpoint, { signal: AbortSignal.timeout(120000) })
    const result = await response.json()

    if (!response.ok || !result?.status || !result.data) {
      await m.reply(result?.message || '_No se encontró contenido descargable en esa publicación._')
      return false
    }

    const post = result.data
    const media = Array.isArray(post.media) ? post.media : []
    if (!media.length) {
      await m.reply('_Esta publicación no contiene archivos multimedia descargables._')
      return false
    }

    const caption = [post.author?.name ? `@${post.author.username || post.author.name}` : '', post.caption || ''].filter(Boolean).join('\n')
    let enviados = 0

    // X puede devolver el mismo video en varias entradas/calidades.
    // Se conserva únicamente la variante de video con mayor bitrate.
    const imagenes = media.filter(item => {
      const tipo = String(item?.type || '').toLowerCase()
      return tipo === 'photo' || tipo === 'image'
    })

    const videos = media
      .filter(item => ['video', 'animated_gif', 'gif'].includes(String(item?.type || '').toLowerCase()))
      .flatMap(item => {
        const opciones = Array.isArray(item.result) ? item.result : []
        const variantes = opciones.filter(opcion => opcion?.url)
        if (variantes.length) return variantes
        return item.url ? [{ url: item.url, bitrate: 0 }] : []
      })
      .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))

    const archivos = [
      ...imagenes.map(item => ({ url: item.url || item.result?.[0]?.url, tipo: 'image' })),
      ...(videos.length ? [{ url: videos[0].url, tipo: 'video' }] : [])
    ]

    for (const archivo of archivos) {
      if (!archivo.url) continue

      const mediaResponse = await fetch(archivo.url, { signal: AbortSignal.timeout(120000) })
      if (!mediaResponse.ok) throw new Error(`Error al descargar el archivo (HTTP ${mediaResponse.status})`)

      const buffer = Buffer.from(await mediaResponse.arrayBuffer())
      if (!buffer.length) continue

      const contentType = String(mediaResponse.headers.get('content-type') || '').toLowerCase()
      const esImagen = archivo.tipo === 'image' || contentType.startsWith('image/') || /\\.(jpe?g|png|webp)(?:\\?|$)/i.test(archivo.url)

      if (esImagen) {
        await conn.sendMessage(m.chat, { image: buffer, mimetype: contentType.startsWith('image/') ? contentType : 'image/jpeg', caption: enviados === 0 ? caption : '' }, { quoted: m })
      } else {
        await conn.sendMessage(m.chat, { video: buffer, mimetype: 'video/mp4', caption: enviados === 0 ? caption : '' }, { quoted: m })
      }
      enviados++
    }

    if (!enviados) {
      await m.reply('_No se pudieron obtener los archivos multimedia de esta publicación._')
      return false
    }
    return true
  } catch (e) {
    console.error('❌ twitter:', e.message)
    await m.reply(global.messages?.error || '_Ocurrió un error al descargar el contenido de X._')
    return false
  }
}

handler.command = ['x', 'twitter', 'tw']
handler.help = ['x <url>']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler
