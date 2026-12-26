const extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
}

async function subirImagen(buffer, mime, nombre, baseUrl, apiKey) {
  const endpoint = new URL('/api/tools/tourl', baseUrl)
  endpoint.searchParams.set('apiKey', apiKey)

  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mime }), nombre)

  const response = await fetch(endpoint, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(120000)
  })

  const json = await response.json().catch(() => ({}))
  const url = json?.result?.files?.[0]?.url || json?.result?.url || json?.url

  if (!response.ok || json?.status === false || !url || !/^https?:\/\//i.test(url)) {
    throw new Error(json?.message || json?.error || `No se pudo subir la imagen (HTTP ${response.status}).`)
  }

  return url
}

const handler = async (m, { conn, text }) => {
  const media = m.quoted?.download ? m.quoted : m
  const mime = String(media.mimetype || media.msg?.mimetype || '').toLowerCase()
  const esImagen = mime.startsWith('image/')

  if (!esImagen || typeof media.download !== 'function') {
    return m.reply('Envía una imagen con *.xxxcard Título* o responde a una imagen con *.xxxcard Título*.')
  }

  const title = String(text || '').trim()
  if (!title) {
    return m.reply('Falta el título. Ejemplo: *.xxxcard Mi video*')
  }

  const config = global.api?.marin
  const baseUrl = (config?.url || 'https://marin-api.cc.cd').replace(/\/+$/, '')
  const apiKey = config?.key || 'marin-api'

  await m.espera('Preparando imagen y generando tarjeta...')
  try {
    const buffer = await media.download()
    if (!buffer?.length) throw new Error('No se pudo descargar la imagen de WhatsApp.')
    if (buffer.length > 8 * 1024 * 1024) throw new Error('La imagen supera el límite de 8 MB.')

    const tipo = ['image/jpeg', 'image/png', 'image/webp'].includes(mime) ? mime : 'image/jpeg'
    const extension = extensiones[tipo] || 'jpg'
    const nombre = media.fileName || media.msg?.fileName || `xxxcard-${Date.now()}.${extension}`

    const imageUrl = await subirImagen(buffer, tipo, nombre, baseUrl, apiKey)

    const endpoint = new URL('/api/generate/video-card', baseUrl)
    endpoint.searchParams.set('apiKey', apiKey)
    endpoint.searchParams.set('image', imageUrl)
    endpoint.searchParams.set('title', title)

    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'image/png, application/json' },
      signal: AbortSignal.timeout(90000)
    })

    const result = Buffer.from(await response.arrayBuffer())
    const contentType = String(response.headers.get('content-type') || '').toLowerCase()

    if (!response.ok || !contentType.includes('image/png')) {
      let detail = ''
      try {
        const json = JSON.parse(result.toString('utf8'))
        detail = json?.error || json?.message || ''
      } catch {}
      throw new Error(detail || `Marin API respondió HTTP ${response.status}.`)
    }

    if (!result.length || result[0] !== 0x89 || result[1] !== 0x50) {
      throw new Error('La API no devolvió una imagen PNG válida.')
    }

    return conn.sendMessage(m.chat, {
      image: result,
      mimetype: 'image/png',
      caption: `*VIDEO CARD*\n\n${title}`
    }, { quoted: m })
  } catch (error) {
    console.error('xxxcard:', error)
    return m.reply(`No se pudo generar la tarjeta: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(xxxcard|xnxxcard)$/i
handler.help = ['xxxcard <título>']
handler.tags = ['tools']
handler.registered = true

export default handler
