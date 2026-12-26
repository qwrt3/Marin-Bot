const handler = async (m, { text }) => {
  const input = String(text || '').trim()
  if (!input) {
    return m.reply('Uso: *.xxxcard URL_DE_IMAGEN | Título del video*')
  }

  const [image, ...titleParts] = input.split('|')
  const imageUrl = image.trim()
  const title = titleParts.join('|').trim()

  if (!/^https?:\/\//i.test(imageUrl)) {
    return m.reply('Debes indicar una URL de imagen válida.')
  }
  if (!title) {
    return m.reply('Falta el título. Usa: *.xxxcard URL_DE_IMAGEN | Título del video*')
  }

  const config = global.api?.marin
  const baseUrl = (config?.url || 'https://marin-api.cc.cd').replace(/\/+$/, '')
  const apiKey = config?.key || 'marin-api'

  await m.espera('Generando tarjeta...')
  try {
    const endpoint = new URL('/api/generate/video-card', baseUrl)
    endpoint.searchParams.set('apiKey', apiKey)
    endpoint.searchParams.set('image', imageUrl)
    endpoint.searchParams.set('title', title)

    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'image/png, application/json' },
      signal: AbortSignal.timeout(90000)
    })

    const buffer = Buffer.from(await response.arrayBuffer())
    const contentType = String(response.headers.get('content-type') || '').toLowerCase()

    if (!response.ok || !contentType.includes('image/png')) {
      let detail = ''
      try {
        const json = JSON.parse(buffer.toString('utf8'))
        detail = json?.error || json?.message || ''
      } catch {}
      throw new Error(detail || `Marin API respondió HTTP ${response.status}.`)
    }

    if (!buffer.length || buffer[0] !== 0x89 || buffer[1] !== 0x50) {
      throw new Error('La API no devolvió una imagen PNG válida.')
    }

    return conn.sendMessage(m.chat, {
      image: buffer,
      mimetype: 'image/png',
      caption: `*VIDEO CARD*\n\n${title}`
    }, { quoted: m })
  } catch (error) {
    console.error('xxxcard:', error)
    return m.reply(`No se pudo generar la tarjeta: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(xxxcard|xnxxcard)$/i
handler.help = ['xxxcard <imagen> | <título>']
handler.tags = ['tools']
handler.registered = true

export default handler
