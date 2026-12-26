const MAX_SIZE = 25 * 1024 * 1024

function buscarCampo(obj, rutas) {
  for (const ruta of rutas) {
    const valor = ruta.split('.').reduce((actual, clave) => actual?.[clave], obj)
    if (valor !== undefined && valor !== null && valor !== '') return valor
  }
  return null
}

function extraerResultado(json) {
  const track = json?.result?.track || json?.data?.track || json?.track || json?.result?.data || json?.data || json?.result || json
  const titulo = buscarCampo(track, ['title', 'name', 'track.title', 'track.name'])
  const artista = buscarCampo(track, ['artist', 'subtitle', 'artists.0.name', 'artist.name', 'track.subtitle'])
  const album = buscarCampo(track, ['album', 'sections.0.metadata.0.text', 'track.album.name'])
  const portada = buscarCampo(track, ['images.coverart', 'images.coverArt', 'coverart', 'cover', 'thumbnail', 'artwork', 'track.images.coverart'])
  const enlace = buscarCampo(track, ['url', 'share.href', 'hub.actions.0.uri', 'track.url'])

  if (json?.status === false || json?.success === false || (!titulo && !artista)) {
    throw new Error(json?.message || json?.error || 'No se encontró una canción en ese archivo.')
  }

  return { titulo: titulo || 'Desconocido', artista: artista || 'Artista desconocido', album, portada, enlace }
}

const handler = async (m, { conn }) => {
  const media = m.quoted?.download ? m.quoted : m
  const mime = String(media.mimetype || media.msg?.mimetype || '').toLowerCase()
  const tipo = media.mtype || ''
  const esAudio = mime.startsWith('audio/') || ['audioMessage', 'pttMessage'].includes(tipo)
  const esVideo = mime.startsWith('video/') || tipo === 'videoMessage'

  if (!esAudio && !esVideo) {
    return m.reply('Responde a una nota de voz, audio o video con *.shazam* para identificar la canción.')
  }

  const config = global.api?.marin
  if (!config?.url || !config?.key) {
    return m.reply('La API de Marin no está configurada correctamente.')
  }

  await m.espera()
  try {
    const buffer = await media.download()
    if (!buffer?.length) throw new Error('No pude descargar el audio o video.')
    if (buffer.length > MAX_SIZE) throw new Error('El archivo supera el límite de 25 MB.')

    const extension = esVideo
      ? (mime.includes('webm') ? 'webm' : 'mp4')
      : (mime.includes('ogg') ? 'ogg' : mime.includes('mpeg') ? 'mp3' : mime.includes('wav') ? 'wav' : 'mp4')
    const nombre = media.msg?.fileName || media.fileName || `shazam-${Date.now()}.${extension}`
    const endpoint = new URL('/api/tools/shazam', config.url)
    endpoint.searchParams.set('apiKey', config.key)

    const form = new FormData()
    const archivo = new Blob([buffer], { type: mime || (esVideo ? 'video/mp4' : 'audio/ogg') })
    form.append('audio', archivo, nombre)

    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120000)
    })

    const json = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(json?.message || json?.error || `Marin API respondió HTTP ${response.status}.`)
    }
    if (!json) throw new Error('La API devolvió una respuesta no válida.')

    const song = extraerResultado(json)
    const caption = [
      '🎵 *CANCIÓN IDENTIFICADA*',
      '',
      `*Título:* ${song.titulo}`,
      `*Artista:* ${song.artista}`,
      song.album ? `*Álbum:* ${song.album}` : null,
      song.enlace ? `*Enlace:* ${song.enlace}` : null,
      '',
      '_Identificado con Marin API._'
    ].filter(Boolean).join('\n')

    if (song.portada && /^https?:\/\//i.test(String(song.portada))) {
      try {
        const image = await fetch(song.portada, { signal: AbortSignal.timeout(30000) })
        if (image.ok) {
          const cover = Buffer.from(await image.arrayBuffer())
          if (cover.length) return conn.sendMessage(m.chat, { image: cover, caption }, { quoted: m })
        }
      } catch {}
    }

    return m.reply(caption)
  } catch (error) {
    console.error('❌ Shazam:', error)
    return m.reply(`No pude identificar la canción: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(shazam)$/i
handler.help = ['shazam']
handler.tags = ['tools']
handler.registered = true

export default handler
