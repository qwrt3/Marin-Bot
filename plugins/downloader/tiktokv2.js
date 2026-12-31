const API = 'https://www.tikwm.com/api/'
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
const MAX_PHOTOS = 20

async function obtenerTikTok(url) {
  const endpoint = new URL(API)
  endpoint.searchParams.set('url', url)
  endpoint.searchParams.set('hd', '1')

  const response = await fetch(endpoint, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(45000)
  })

  const json = await response.json().catch(() => null)
  if (!response.ok || json?.code !== 0 || !json?.data) {
    throw new Error(json?.msg || `TikWM respondió HTTP ${response.status}`)
  }

  const data = json.data
  const images = Array.isArray(data.images)
    ? data.images.map(item => typeof item === 'string' ? item : item?.url).filter(Boolean)
    : []

  const music = data.music || data.music_info?.play || data.music_info?.url || null
  const video = data.hdplay || data.play || data.wmplay || null

  return {
    title: data.title || '',
    images,
    video,
    music
  }
}

async function descargar(url, tipo) {
  if (!url) return null

  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Referer: 'https://www.tikwm.com/'
    },
    signal: AbortSignal.timeout(120000)
  })

  if (!response.ok) throw new Error(`No se pudo descargar ${tipo} (HTTP ${response.status})`)

  const buffer = Buffer.from(await response.arrayBuffer())
  const contentType = String(response.headers.get('content-type') || '').toLowerCase()

  if (!buffer.length || contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(`TikTok devolvió un archivo inválido para ${tipo}`)
  }

  return { buffer, contentType }
}

let handler = async (m, { conn, args }) => {
  const url = args[0] || ''
  if (!/^https?:\/\/(?:www\.|vm\.|vt\.)?tiktok\.com\//i.test(url)) {
    await m.reply('_Usa .tiktokv2 <enlace de TikTok> para probar la descarga._')
    return false
  }

  await m.espera()

  try {
    const data = await obtenerTikTok(url)
    const caption = data.title ? data.title.slice(0, 900) : 'TikTok'

    if (data.images.length) {
      const fotos = data.images.slice(0, MAX_PHOTOS)
      let enviadas = 0

      for (const foto of fotos) {
        const media = await descargar(foto, 'imagen')
        if (!media) continue

        await conn.sendMessage(m.chat, {
          image: media.buffer,
          mimetype: media.contentType.startsWith('image/') ? media.contentType : 'image/jpeg',
          caption: enviadas === 0 ? caption : ''
        }, { quoted: m })
        enviadas++
      }

      if (!enviadas) throw new Error('No se pudo enviar ninguna foto')

      if (data.music) {
        const audio = await descargar(data.music, 'audio')
        await conn.sendMessage(m.chat, {
          audio: audio.buffer,
          mimetype: audio.contentType.startsWith('audio/') ? audio.contentType : 'audio/mpeg',
          fileName: 'tiktok-audio.mp3',
          ptt: false
        }, { quoted: m })
      } else {
        await m.reply('_Se enviaron las fotos, pero TikWM no proporcionó el audio de esta publicación._')
      }

      return true
    }

    if (!data.video) throw new Error('No se encontró el video de TikTok')

    const video = await descargar(data.video, 'video')
    await conn.sendMessage(m.chat, {
      video: video.buffer,
      mimetype: video.contentType.startsWith('video/') ? video.contentType : 'video/mp4',
      caption
    }, { quoted: m })

    if (data.music) {
      const audio = await descargar(data.music, 'audio')
      await conn.sendMessage(m.chat, {
        audio: audio.buffer,
        mimetype: audio.contentType.startsWith('audio/') ? audio.contentType : 'audio/mpeg',
        fileName: 'tiktok-audio.mp3',
        ptt: false
      }, { quoted: m })
    } else {
      await m.reply('_El video se envió, pero TikWM no proporcionó un enlace separado para su audio._')
    }

    return true
  } catch (error) {
    console.error('❌ tiktokv2:', error.stack || error)
    await m.reply(`_No se pudo completar la prueba de TikTok V2: ${error.message || 'error desconocido'}._`)
    return false
  }
}

handler.command = ['tiktokv2']
handler.help = ['tiktokv2 <url>']
handler.tags = ['dl']
handler.descarga = true
handler.registered = true

export default handler
