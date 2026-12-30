let handler = async (m, { conn, text, usedPrefix, command }) => {
  const query = String(text || '').trim()
  if (!query) {
    return m.reply(`_Escribe *${usedPrefix + command} <nombre de canción o artista>* para buscar en Spotify._`)
  }

  await m.espera()
  try {
    let base = String(global.api?.marin?.url || 'https://marin-api.cc.cd')
    while (base.endsWith('/')) base = base.slice(0, -1)
    const apiKey = global.api?.marin?.key || 'marin-api'
    const endpoint = new URL(`${base}/api/search/spotify`)
    endpoint.searchParams.set('action', 'search')
    endpoint.searchParams.set('query', query)
    endpoint.searchParams.set('apiKey', apiKey)

    const response = await fetch(endpoint, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(60000)
    })
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(result?.message || result?.error || `Spotify API respondió HTTP ${response.status}`)
    }
    if (!result?.status || !Array.isArray(result.results)) {
      throw new Error(result?.message || result?.error || 'La API no devolvió resultados válidos')
    }

    const tracks = result.results.slice(0, 10)
    if (!tracks.length) {
      return m.reply(`_No encontré canciones para *${query}* en Spotify._`)
    }

    const formatDuration = ms => {
      const total = Math.floor((Number(ms) || 0) / 1000)
      return total ? `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}` : 'N/D'
    }

    const lista = tracks.map((track, index) => {
      const artists = Array.isArray(track.artists) ? track.artists.join(', ') : 'Artista desconocido'
      return [
        `*${index + 1}. ${track.name || 'Sin título'}*`,
        `- Artista: ${artists}`,
        `- Álbum: ${track.album || 'Desconocido'}`,
        `- Duración: ${formatDuration(track.duration_ms)}`,
        `- Popularidad: ${Number(track.popularity) || 0}/100`,
        track.explicit ? '- Contenido explícito' : '',
        track.external_url ? `- Spotify: ${track.external_url}` : ''
      ].filter(Boolean).join('\n')
    }).join('\n\n')

    const caption = '*SPOTIFY — BUSCADOR*\n\n_Búsqueda: ' + query + '_\n_Resultados: ' + tracks.length + '_\n\n' + lista
    const cover = tracks.find(track => track.image)?.image

    if (cover) {
      await conn.sendMessage(m.chat, { image: { url: cover }, caption }, { quoted: m })
    } else {
      await m.reply(caption)
    }
    return true
  } catch (error) {
    console.error('Spotify search error:', error?.stack || error)
    await m.reply(`_No se pudo buscar en Spotify: ${error?.message || 'error desconocido'}._`)
    return false
  }
}

handler.command = ['spotifysearch', 'spsearch', 'sps']
handler.help = ['spotifysearch <canción o artista>']
handler.tags = ['search']
handler.registered = true

export default handler
