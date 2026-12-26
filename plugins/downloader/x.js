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

    for (const item of media) {
      let mediaUrl = ''
      const tipo = String(item?.type || '').toLowerCase()

      if (tipo === 'video' || tipo === 'animated_gif' || tipo === 'gif') {
        const opciones = Array.isArray(item.result) ? item.result : []
        const mejor = opciones
          .filter(opcion => opcion?.url)
          .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0]
        mediaUrl = mejor?.url || item.url
      } else {
        mediaUrl = item.url || item.result?.[0]?.url
      }

      if (!mediaUrl) continue

      const mediaResponse = await fetch(mediaUrl, { signal: AbortSignal.timeout(120000) })
      if (!mediaResponse.ok) throw new Error(`Error al descargar el archivo (HTTP ${mediaResponse.status})`)

      const buffer = Buffer.from(await mediaResponse.arrayBuffer())
      if (!buffer.length) continue

      const contentType = String(mediaResponse.headers.get('content-type') || '').toLowerCase()
      const esImagen = tipo === 'photo' || tipo === 'image' || contentType.startsWith('image/') || /\.(jpe?g|png|webp)(?:\?|$)/i.test(mediaUrl)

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
