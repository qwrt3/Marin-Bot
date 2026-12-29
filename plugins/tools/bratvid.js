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
      headers: { Accept: 'video/mp4, video/webm, image/gif, image/*, application/json' },
      signal: AbortSignal.timeout(90000)
    })

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    if (!response.ok || contentType.includes('application/json') || !contentType.startsWith('video/') && !contentType.startsWith('image/')) {
      let detail = ''
      try {
        const json = await response.json()
        detail = json?.message || json?.error || ''
      } catch {}
      throw new Error(detail || `Marin API respondió HTTP ${response.status} (${contentType || 'tipo desconocido'}).`)
    }

    const buffer = Buffer.from(await response.arrayBuffer())
    if (!buffer.length) throw new Error('La API devolvió un archivo vacío.')

    if (contentType.startsWith('video/')) {
      return await conn.sendMessage(m.chat, {
        video: buffer,
        mimetype: contentType.split(';')[0],
        fileName: 'bratvid.mp4'
      }, { quoted: m })
    }

    return await conn.sendMessage(m.chat, {
      image: buffer,
      mimetype: contentType.split(';')[0]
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
