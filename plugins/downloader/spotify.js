import { precios, siHayTexto } from '../../lib/economia.js'

let handler = async (m, { conn, args }) => {
  const input = args.join(' ').trim()
  if (!input) {
    await m.reply('_Pega un enlace de una canción de Spotify._')
    return false
  }

  await m.espera()
  try {
    const base = global.api.marin.url.replace(/\/+$/, '')
    const endpoint = new URL(`${base}/api/download/spotify`)
    endpoint.searchParams.set('url', input)
    endpoint.searchParams.set('apiKey', 'marin-api')

    const response = await fetch(endpoint, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(120000) })
    const result = await response.json().catch(() => ({}))

    if (!response.ok || result?.status !== true) {
      throw new Error(result?.message || result?.error || `Spotify API respondió HTTP ${response.status}`)
    }

    const track = result
    const fileUrl = track?.download?.url
    if (!fileUrl) throw new Error('La API no devolvió download.url')

    const audioResponse = await fetch(fileUrl, {
      headers: { accept: 'audio/mpeg, application/octet-stream, */*' },
      signal: AbortSignal.timeout(180000)
    })
    if (!audioResponse.ok) throw new Error(`No se pudo descargar el MP3 (HTTP ${audioResponse.status})`)

    const audioBuffer = Buffer.from(await audioResponse.arrayBuffer())
    if (!audioBuffer.length) throw new Error('El archivo de audio llegó vacío')

    const duration = Number(track.duration_ms) > 0
      ? `${Math.floor(track.duration_ms / 60000)}:${String(Math.floor(track.duration_ms / 1000) % 60).padStart(2, '0')}`
      : ''
    const caption = [
      `*Spotify • ${track.title || 'Canción'}*`,
      track.artist ? `Artista: ${track.artist}` : '',
      track.album ? `Álbum: ${track.album}` : '',
      duration ? `Duración: ${duration}` : '',
      track.spotify_url || ''
    ].filter(Boolean).join('\n')

    if (track.thumbnail) {
      await conn.sendMessage(m.chat, { image: { url: track.thumbnail }, caption }, { quoted: m })
    }

    await conn.sendMessage(m.chat, {
      audio: audioBuffer,
      mimetype: 'audio/mpeg',
      fileName: (track.title || 'spotify').replaceAll('/', '').replaceAll('\\', '').replace(/[ :*?"<>|]/g, '').slice(0, 80) + '.mp3',
      ptt: false
    }, { quoted: m })

    return true
  } catch (e) {
    console.error('Spotify download error:', e)
    await m.reply('_No se pudo descargar la canción._\n' + (e.message || global.messages?.error || ''))
    return false
  }
}

handler.command = ['spotify', 'sp']
handler.help = ['spotify <enlace de Spotify>']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler
