const handler = async (m, { conn, text }) => {
  const prompt = String(text || '').trim()
  if (!prompt) {
    return m.reply('Escribe el texto para generar el Brat animado. Ejemplo: .bratvid Hola')
  }

  await m.espera()

  try {
    const endpoint = new URL('/api/generate/bratvid', 'https://marin-api.cc.cd')
    endpoint.searchParams.set('apiKey', 'marin-api')
    endpoint.searchParams.set('text', prompt)

    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json, video/mp4' },
      signal: AbortSignal.timeout(90000)
    })

    if (!response.ok) {
      throw new Error(`Marin API respondió HTTP ${response.status}.`)
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    let mediaUrl = ''
    let mimetype = 'video/mp4'
    let filename = 'bratvid.mp4'
    let buffer

    if (contentType.includes('application/json')) {
      const data = await response.json()
      if (data?.status !== true || !data?.result?.url) {
        throw new Error(data?.message || data?.error || 'La API no devolvió la URL del video.')
      }

      mediaUrl = data.result.url
      mimetype = data.result.mimetype || mimetype
      filename = data.result.filename || filename

      const parsedUrl = new URL(mediaUrl)
      if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'marin-api.cc.cd') {
        throw new Error('La API devolvió una URL de video no válida.')
      }

      const mediaResponse = await fetch(parsedUrl, {
        headers: { Accept: 'video/mp4, video/*' },
        signal: AbortSignal.timeout(90000)
      })
      if (!mediaResponse.ok) {
        throw new Error(`No pude descargar el video generado (HTTP ${mediaResponse.status}).`)
      }

      mimetype = String(mediaResponse.headers.get('content-type') || mimetype).split(';')[0]
      buffer = Buffer.from(await mediaResponse.arrayBuffer())
    } else if (contentType.startsWith('video/')) {
      mimetype = contentType.split(';')[0]
      buffer = Buffer.from(await response.arrayBuffer())
    } else {
      throw new Error(`Formato inesperado de Marin API: ${contentType || 'desconocido'}.`)
    }

    if (!buffer?.length) throw new Error('La API devolvió un video vacío.')

    return await conn.sendMessage(m.chat, {
      video: buffer,
      mimetype,
      fileName: filename
    }, { quoted: m })
  } catch (error) {
    console.error('[bratvid]', error)
    return m.reply(`No pude generar el Brat animado: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(bratvid)$/i
handler.help = ['bratvid <texto>']
handler.tags = ['tool']
handler.registered = true

export default handler
