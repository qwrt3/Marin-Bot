const handler = async (m, { conn }) => {
  await m.espera()

  try {
    const config = global.api
    if (!config?.url || !config?.key) throw new Error('La API de Marin no está configurada correctamente.')
    const endpoint = new URL('/api/generate/mclovin', config.url)
    endpoint.searchParams.set('apiKey', config.key)

    // Usa la imagen de ejemplo de la API si el usuario no tiene foto de perfil.
    endpoint.searchParams.set('image', new URL('/templates/example.jpg', config.url).toString())

    try {
      const avatar = await conn.profilePictureUrl(m.sender, 'image')
      if (avatar) endpoint.searchParams.set('image', avatar)
    } catch {
      // Se conserva templates/example.jpg como imagen de respaldo.
    }

    const response = await fetch(endpoint, {
      headers: { Accept: 'image/png, application/json' },
      signal: AbortSignal.timeout(60000)
    })

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    if (!response.ok || !contentType.includes('image/')) {
      let detail = ''
      try {
        const json = await response.json()
        detail = json?.message || json?.error || ''
      } catch {}
      throw new Error(detail || `Marin API respondió HTTP ${response.status}.`)
    }

    const buffer = Buffer.from(await response.arrayBuffer())
    if (
      buffer.length < 8 ||
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47
    ) {
      throw new Error('La API no devolvió una imagen PNG válida.')
    }

    return await conn.sendMessage(m.chat, {
      image: buffer,
      mimetype: 'image/png'
    }, { quoted: m })
  } catch (error) {
    console.error('[mclovin]', error)
    return m.reply(`No pude generar la McLovin Card: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(mclovin|mclovincard)$/i
handler.help = ['mclovin']
handler.tags = ['tool']
handler.registered = true

export default handler
