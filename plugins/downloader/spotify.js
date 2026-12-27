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

    const durationSeconds = Math.floor(Number(track.duration_ms) / 1000)
    const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    const duration = durationSeconds > 0 ? formatTime(durationSeconds) : '0:00'
    const currentSeconds = durationSeconds > 1
      ? Math.floor(Math.random() * (durationSeconds - 1))
      : 0
    const currentTime = formatTime(currentSeconds)
    const title = track.title || 'Canción desconocida'
    const artist = track.artist || 'Artista desconocido'
    const newsletterContext = {
      forwardingScore: 999,
      isForwarded: true,
      forwardedNewsletterMessageInfo: {
        newsletterJid: '120363415145211181@newsletter',
        newsletterName: 'Marin Channel',
        serverMessageId: 1
      }
    }
    const caption = `${currentTime} ━━━━⬤─────── ${duration}

» _${title}_
» ${artist}
» 𝗦𝗣𝗢𝗧𝗜𝗙𝗬 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗𝗘𝗥

» 𝙀𝙉𝙑𝙄𝘼𝙉𝘿𝙊 𝘼𝙐𝘿𝙄𝙊
» 𝘼𝙂𝙐𝘼𝙍𝘿𝙀 𝙐𝙉 𝙋𝙊𝘾𝙊 . . .

*⇆‌ ㅤ ㅤ◁ㅤㅤ❚❚ㅤㅤ▷ㅤ ㅤㅤ↻*`

    if (track.thumbnail) {
      await conn.sendMessage(m.chat, { image: { url: track.thumbnail }, caption, contextInfo: newsletterContext }, { quoted: m }).catch(() => m.reply(caption))
    }

    await conn.sendMessage(m.chat, {
      audio: audioBuffer,
      mimetype: 'audio/mpeg',
      fileName: (track.title || 'spotify').replaceAll('/', '').replaceAll('\\', '').replace(/[ :*?"<>|]/g, '').slice(0, 80) + '.mp3',
      ptt: false,
      contextInfo: newsletterContext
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
