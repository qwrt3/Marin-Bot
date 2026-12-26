import { precios, siHayTexto } from '../../lib/economia.js'

let handler = async (m, { conn, args }) => {
  const input = args.join(' ').trim()
  if (!input) {
    await m.reply('_Escribe el nombre de una canción o pega un enlace de Spotify._')
    return false
  }

  const esUrl = /^https?:\/\/(?:open\.)?spotify\.com\/(?:track|album|playlist)\//i.test(input)
  await m.espera()

  try {
    const base = global.api.marin.url.replace(/\/+$/, '')
    const endpoint = new URL(`${base}/api/download/spotify`)
    endpoint.searchParams.set(esUrl ? 'url' : 'query', input)
    endpoint.searchParams.set('apiKey', global.api.marin.key)

    const response = await fetch(endpoint, { signal: AbortSignal.timeout(120000) })
    const result = await response.json()

    if (!response.ok || !result?.status || !Array.isArray(result.data) || !result.data.length) {
      await m.reply(result?.message || '_No se encontró esa canción en Spotify._')
      return false
    }

    const track = result.data[0]
    if (!track?.download_api) {
      await m.reply('_La API no proporcionó el enlace de descarga de esta canción._')
      return false
    }

    const downloadUrl = new URL(track.download_api, base)
    downloadUrl.searchParams.set('apiKey', global.api.marin.key)

    const audioResponse = await fetch(downloadUrl, { signal: AbortSignal.timeout(180000) })
    if (!audioResponse.ok) throw new Error(`Error al obtener el audio (HTTP ${audioResponse.status})`)

    const contentType = String(audioResponse.headers.get('content-type') || '').toLowerCase()
    let audioBuffer

    if (contentType.includes('json')) {
      const audioResult = await audioResponse.json()
      const audioUrl = audioResult?.data?.url || audioResult?.data?.download || audioResult?.url || audioResult?.download || audioResult?.stream
      if (!audioResult?.status || !audioUrl) {
        throw new Error('La API devolvió metadatos, pero no un enlace de audio')
      }

      const streamResponse = await fetch(new URL(audioUrl, base), { signal: AbortSignal.timeout(180000) })
      if (!streamResponse.ok) throw new Error(`Error al descargar el audio (HTTP ${streamResponse.status})`)
      audioBuffer = Buffer.from(await streamResponse.arrayBuffer())
    } else {
      audioBuffer = Buffer.from(await audioResponse.arrayBuffer())
    }

    if (!audioBuffer?.length) throw new Error('El archivo de audio llegó vacío')

    const duration = track.duration
      ? `${Math.floor(track.duration / 60)}:${String(track.duration % 60).padStart(2, '0')}`
      : ''
    const caption = [
      `*Spotify • ${track.title || 'Canción'}*`,
      track.artist ? `Artista: ${track.artist}` : '',
      track.album ? `Álbum: ${track.album}` : '',
      duration ? `Duración: ${duration}` : ''
    ].filter(Boolean).join('\n')

    await conn.sendMessage(m.chat, {
      audio: audioBuffer,
      mimetype: 'audio/mpeg',
      fileName: `${(track.title || 'spotify').replace(/[\\/:*?"<>|]/g, '').slice(0, 80)}.mp3`,
      caption
    }, { quoted: m })

    return true
  } catch (e) {
    console.error('❌ spotify:', e.message)
    await m.reply(global.messages?.error || '_No se pudo descargar esa canción de Spotify._')
    return false
  }
}

handler.command = ['spotify', 'sp']
handler.help = ['spotify <canción o enlace>']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler
