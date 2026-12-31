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
  const rawImages = Array.isArray(data.images) ? data.images : []
  const images = rawImages.slice(0, MAX_PHOTOS).map(item => ({
    url: typeof item === 'string' ? item : item?.url || item?.image || item?.image_url,
    liveVideo: typeof item === 'object'
      ? item?.video || item?.video_url || item?.live_video || item?.liveVideo || item?.play
      : null
  })).filter(item => item.url)

  return {
    title: data.title || '',
    images,
    video: data.hdplay || data.play || data.wmplay || null,
    liveVideo: data.live_video || data.liveVideo || data.live_photo_video || data.livePhotoVideo || null,
    music: data.music || data.music_info?.play || data.music_info?.url || null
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

  return {
    buffer,
    contentType: contentType.startsWith('image/') || contentType.startsWith('video/') || contentType.startsWith('audio/')
      ? contentType
      : tipo === 'imagen' ? 'image/jpeg' : tipo === 'video' ? 'video/mp4' : 'audio/mpeg'
  }
}

async function enviarAlbum(conn, chat, items, caption, quoted) {
  const imageCount = items.filter(item => item.type === 'image').length
  const videoCount = items.filter(item => item.type === 'video').length

  // Baileys crea el mensaje padre y agrupa los archivos asociados como un álbum.
  const parent = await conn.sendMessage(chat, {
    album: {
      expectedImageCount: imageCount,
      expectedVideoCount: videoCount
    }
  }, { quoted })

  for (let index = 0; index < items.length; index++) {
    const item = items[index]
    const media = item.type === 'image'
      ? { image: item.buffer, mimetype: item.mimetype }
      : { video: item.buffer, mimetype: item.mimetype }

    try {
      await conn.sendMessage(chat, {
        ...media,
        ...(index === 0 && caption ? { caption } : {}),
        association: { type: 'MEDIA_ALBUM', parent }
      })
    } catch (error) {
      // Si el cliente no admite la asociación del álbum, se entrega el archivo normal.
      console.error('TikTok V2: no se pudo asociar un elemento al álbum:', error.message)
      await conn.sendMessage(chat, {
        ...media,
        ...(index === 0 && caption ? { caption } : {})
      }, { quoted })
    }
  }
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
      const albumItems = []

      for (const foto of data.images) {
        const image = await descargar(foto.url, 'imagen')
        albumItems.push({ type: 'image', buffer: image.buffer, mimetype: image.contentType })

        // Algunas respuestas incluyen el clip corto que da movimiento a una Live Photo.
        const liveUrl = foto.liveVideo || data.liveVideo
        if (liveUrl) {
          const live = await descargar(liveUrl, 'video')
          albumItems.push({ type: 'video', buffer: live.buffer, mimetype: live.contentType })
        }
      }

      if (!albumItems.some(item => item.type === 'image')) {
        throw new Error('No se pudo descargar ninguna foto')
      }

      await enviarAlbum(conn, m.chat, albumItems, caption, m)

      if (data.music) {
        const audio = await descargar(data.music, 'audio')
        await conn.sendMessage(m.chat, {
          audio: audio.buffer,
          mimetype: audio.contentType,
          fileName: 'tiktok-audio.mp3',
          ptt: false
        }, { quoted: m })
      } else {
        await m.reply('_Se envió el álbum, pero TikWM no proporcionó el audio de esta publicación._')
      }

      return true
    }

    if (!data.video) throw new Error('No se encontró el video de TikTok')

    const video = await descargar(data.video, 'video')
    await conn.sendMessage(m.chat, {
      video: video.buffer,
      mimetype: video.contentType,
      caption
    }, { quoted: m })

    if (data.music) {
      const audio = await descargar(data.music, 'audio')
      await conn.sendMessage(m.chat, {
        audio: audio.buffer,
        mimetype: audio.contentType,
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

handler.desc = 'Descarga publicaciones de TikTok, incluidos álbumes y audio cuando están disponibles.'

export default handler
