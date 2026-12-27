const handler = async (m, { conn, text }) => {
  const username = String(text || '').trim().replace(/^@/, '').split(/\s+/)[0]
  if (!username) return m.reply('Escribe un usuario de TikTok. Ejemplo: *.stalktiktok usuario*')

  const config = global.api?.marin
  if (!config?.url || !config?.key) return m.reply('La API de Marin no está configurada correctamente.')

  await m.espera()
  try {
    const endpoint = new URL('/api/stalk/tiktok', config.url)
    endpoint.searchParams.set('query', username)
    endpoint.searchParams.set('apiKey', config.key)

    const response = await fetch(endpoint, { signal: AbortSignal.timeout(60000) })
    const json = await response.json().catch(() => null)
    if (!response.ok || !json || json.status !== true || !json.profile) {
      throw new Error(json?.message || json?.error || `Marin API respondió HTTP ${response.status} o devolvió un perfil inválido.`)
    }

    const profile = json.profile
    const number = value => value == null ? 'No disponible' : Number(value).toLocaleString('es')
    const caption = [
      '*PERFIL DE TIKTOK*',
      '',
      `Nombre: ${profile.nickname || 'No disponible'}`,
      `Usuario: @${profile.username || username}`,
      `Seguidores: ${number(profile.followers)}`,
      `Siguiendo: ${number(profile.following)}`,
      `Amigos: ${number(profile.friends)}`,
      `Me gusta: ${number(profile.likes)}`,
      `Videos: ${number(profile.videos)}`,
      `Verificado: ${profile.verified ? 'Sí' : 'No'}`,
      `Cuenta privada: ${profile.private ? 'Sí' : 'No'}`,
      '',
      `Biografía: ${profile.bio || 'Sin biografía'}`,
      '',
      profile.profile_url || `https://www.tiktok.com/@${encodeURIComponent(profile.username || username)}`
    ].join('\n')

    if (profile.avatar && /^https?:\/\//i.test(profile.avatar)) {
      try {
        const image = await fetch(profile.avatar, { signal: AbortSignal.timeout(30000) })
        if (image.ok) {
          const buffer = Buffer.from(await image.arrayBuffer())
          if (buffer.length) return conn.sendMessage(m.chat, { image: buffer, caption }, { quoted: m })
        }
      } catch (error) {
        console.error('No se pudo cargar el avatar de TikTok:', error.message)
      }
    }

    return m.reply(caption)
  } catch (error) {
    console.error('❌ stalktiktok:', error)
    return m.reply(`No pude consultar el perfil: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(stalktiktok|tiktokstalk)$/i
handler.help = ['stalktiktok <usuario>']
handler.tags = ['tools']
handler.registered = true

export default handler
