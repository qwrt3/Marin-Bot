function firstValue(obj, paths) {
  for (const path of paths) {
    const value = path.split('.').reduce((current, key) => current?.[key], obj)
    if (value !== undefined && value !== null && value !== '') return value
  }
  return null
}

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
    if (!response.ok || !json || json.status === false || json.success === false) {
      throw new Error(json?.message || json?.error || `Marin API respondió HTTP ${response.status}.`)
    }

    const data = json.result?.user || json.result?.data || json.data?.user || json.data || json.result || json.user || json
    const name = firstValue(data, ['nickname', 'nickName', 'name', 'user.nickname']) || username
    const uniqueId = firstValue(data, ['uniqueId', 'username', 'user.uniqueId', 'user.username']) || username
    const bio = firstValue(data, ['signature', 'bio', 'description']) || 'Sin biografía'
    const followers = firstValue(data, ['followerCount', 'followers', 'stats.followerCount', 'userStats.followerCount'])
    const following = firstValue(data, ['followingCount', 'following', 'stats.followingCount', 'userStats.followingCount'])
    const likes = firstValue(data, ['heartCount', 'totalLikes', 'likes', 'stats.heartCount', 'userStats.heartCount'])
    const videos = firstValue(data, ['videoCount', 'videos', 'stats.videoCount', 'userStats.videoCount'])
    const avatar = firstValue(data, ['avatarLarger', 'avatarMedium', 'avatar', 'profilePicture', 'user.avatarLarger'])

    const number = value => value == null ? 'No disponible' : Number(value).toLocaleString('es')
    const caption = [
      '*PERFIL DE TIKTOK*',
      '',
      `Nombre: ${name}`,
      `Usuario: @${uniqueId}`,
      `Seguidores: ${number(followers)}`,
      `Siguiendo: ${number(following)}`,
      `Me gusta: ${number(likes)}`,
      `Videos: ${number(videos)}`,
      `Verificado: ${firstValue(data, ['verified', 'user.verified']) ? 'Sí' : 'No'}`,
      '',
      `Biografía: ${bio}`,
      '',
      `https://www.tiktok.com/@${encodeURIComponent(uniqueId)}`
    ].join('\n')

    if (avatar && /^https?:\/\//i.test(String(avatar))) {
      try {
        const image = await fetch(avatar, { signal: AbortSignal.timeout(30000) })
        if (image.ok) {
          const buffer = Buffer.from(await image.arrayBuffer())
          if (buffer.length) return conn.sendMessage(m.chat, { image: buffer, caption }, { quoted: m })
        }
      } catch {}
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
