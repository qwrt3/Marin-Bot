import yts from 'yt-search'
import { precios, mensajeSinDiamantes } from '../../lib/economia.js'

const comandosAudio = ['play', 'ytmp3', 'yt']
const comandosVideo = ['play2', 'ytmp4', 'yt2']

const newsletterJid = '120363415145211181@newsletter'
const newsletterName = 'Marin Channel'
const newsletterContext = {
  forwardingScore: 999,
  isForwarded: true,
  forwardedNewsletterMessageInfo: {
    newsletterJid,
    newsletterName,
    serverMessageId: 1
  }
}

const esLink = texto => /youtube\.com|youtu\.be/.test(texto || '')
const precio = command => comandosVideo.includes(command) ? precios.videoYoutube : precios.descarga

let handler = async (m, { conn, args, text, command, user, usedPrefix }) => {
  if (!text) return m.reply('_Escribe lo que quieres buscar._')

  const isAudio = comandosAudio.includes(command)
  const conLink = esLink(args[0])
  const costo = precio(command)

  if (!conLink && user.diamonds < costo) {
    return m.reply(mensajeSinDiamantes(costo, user, usedPrefix))
  }

  await m.espera()

  let etapa = 'buscando el video'
  try {
    let video
    if (!conLink) {
      const search = await yts(text)
      video = search.videos?.[0]
      if (!video) {
        await m.reply('_No se encontraron resultados._')
        return false
      }
    } else {
      const url = args[0]
      const id = url.split('v=')[1]?.split('&')[0] || url.split('/').pop().split('?')[0]
      video = { ...(await yts({ videoId: id }).catch(() => null)), url }
    }

    const videoUrl = video.url || args[0]
    etapa = 'consultando Marín API'
    const api = global.api
    if (!api?.url || !api?.key) throw new Error('Marin API no está configurada en settings.js')
    const endpoint = isAudio ? 'ytaudio' : 'ytvideo'
    const dlUrl = new URL(`/api/download/${endpoint}`, api.url)
    dlUrl.searchParams.set('url', videoUrl)
    dlUrl.searchParams.set('apiKey', api.key)
    dlUrl.searchParams.set('download', 'true')
    if (!isAudio) dlUrl.searchParams.set('quality', '720')

    const apiResponse = await fetch(dlUrl, { signal: AbortSignal.timeout(120000) })
    if (!apiResponse.ok) throw new Error(`API HTTP ${apiResponse.status}`)

    // Marín API puede responder con JSON (URL de descarga) o con el
    // archivo multimedia directamente. No intentes parsear un MP3/MP4 como JSON.
    const apiType = String(apiResponse.headers.get('content-type') || '').toLowerCase()
    const apiBuffer = Buffer.from(await apiResponse.arrayBuffer())
    if (!apiBuffer.length) throw new Error('La API devolvió una respuesta vacía')

    let resDl = null
    let payload = {}
    let dl = null
    let mediaBuffer = null
    const pareceJson = apiType.includes('application/json') ||
      /^[\\s]*[\\[{]/.test(apiBuffer.subarray(0, 64).toString('utf8'))

    if (pareceJson) {
      try {
        resDl = JSON.parse(apiBuffer.toString('utf8'))
      } catch {
        throw new Error('La API devolvió JSON inválido')
      }
      payload = resDl?.result || resDl?.data || {}
      dl = payload.download_url || payload.dl || payload.url
      if (!resDl?.status || !dl) {
        console.error('Error en respuesta API:', resDl)
        throw new Error(resDl?.message || resDl?.error || 'La API no devolvió un enlace de descarga')
      }
    } else {
      // Ejemplo: los MP3 suelen comenzar con la firma ID3.
      mediaBuffer = apiBuffer
    }

    const title = payload.title || video.title || 'YouTube'
    const canal = payload.channel || payload.author || video.author?.name || 'Desconocido'
    const duracion = payload.duration || video.timestamp || 'Desconocida'
    const thumbnail = payload.thumbnail || video.thumbnail || null

    if (!conLink && costo > 0) user.diamonds -= costo

    const caption = `00:00 ━━━━⬤─────── ${duracion}

» _${title}_

» 𝙀𝙉𝙑𝙄𝘼𝙉𝘿𝙊 ${isAudio ? '𝘼𝙐𝘿𝙄𝙊' : '𝙑𝙄𝘿𝙀𝙊'}
» 𝘼𝙂𝙐𝘼𝙍𝘿𝙀 𝙐𝙉 𝙋𝙊𝘾𝙊 . . .

*⇆‌ ㅤ ㅤ◁ㅤㅤ❚❚ㅤㅤ▷ㅤ ㅤㅤ↻*`

    if (thumbnail) {
      await conn.sendMessage(m.chat, {
        image: { url: thumbnail },
        caption,
        contextInfo: newsletterContext
      }, { quoted: m }).catch(() => m.reply(caption))
    } else {
      await m.reply(caption)
    }

    if (!mediaBuffer) {
      etapa = 'descargando el archivo'
      const urls = [dl, !isAudio ? payload.api_download : null].filter(Boolean)
      let ultimoError
      for (const enlace of urls) {
        try {
          const mediaUrl = new URL(enlace, api.url).toString()
          const mediaRes = await fetch(mediaUrl, { signal: AbortSignal.timeout(600000) })
          if (!mediaRes.ok) throw new Error(`HTTP ${mediaRes.status}`)
          const buffer = Buffer.from(await mediaRes.arrayBuffer())
          const tipo = String(mediaRes.headers.get('content-type') || '').toLowerCase()
          if (!buffer.length || tipo.includes('application/json') || tipo.includes('text/html')) {
            throw new Error(`Respuesta no multimedia (${tipo || 'sin content-type'})`)
          }
          mediaBuffer = buffer
          break
        } catch (error) {
          ultimoError = error
        }
      }
      if (!mediaBuffer) throw new Error(ultimoError?.message || 'No se pudo obtener el archivo multimedia')
    }

    if (!mediaBuffer.length) {
      await m.reply('_Error al procesar el archivo descargado._')
      return false
    }

    const safeName = title.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim() || 'media'

    etapa = 'enviando el archivo por WhatsApp'
    if (isAudio) {
      await conn.sendMessage(m.chat, {
        audio: mediaBuffer,
        mimetype: 'audio/mpeg',
        fileName: `${safeName}.mp3`,
        ptt: false,
        contextInfo: newsletterContext
      }, { quoted: m })
    } else {
      await conn.sendMessage(m.chat, {
        video: mediaBuffer,
        mimetype: 'video/mp4',
        fileName: `${safeName}.mp4`
      }, { quoted: m })
    }

    return true
  } catch (e) {
    console.error('youtube:', etapa, e?.stack || e)
    await m.reply(`_No se pudo completar YouTube (${etapa}): ${e?.message || 'error desconocido'}._`)
    return false
  }
}

handler.command = [...comandosAudio, ...comandosVideo]
handler.descarga = true
handler.registered = true
handler.help = ['play', 'play2']
handler.tags = ['dl']
handler.diamonds = (m, { args, command }) => esLink(args[0]) ? precio(command) : 0

export default handler
