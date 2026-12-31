import { precios, siHayTexto } from '../../lib/economia.js'

const API_URL = 'https://marin-api.cc.cd/api/download/capcut'
const API_KEY = 'marin-api'

function obtenerVideo(data) {
  if (typeof data === 'string') return data
  if (Array.isArray(data)) {
    for (const item of data) {
      const url = obtenerVideo(item)
      if (url) return url
    }
    return ''
  }
  if (!data || typeof data !== 'object') return ''

  const keys = ['video', 'videoUrl', 'video_url', 'download', 'downloadUrl', 'download_url', 'play', 'url']
  for (const key of keys) {
    const value = data[key]
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) return value
    if (value && typeof value === 'object') {
      const nested = obtenerVideo(value)
      if (nested) return nested
    }
  }

  for (const value of Object.values(data)) {
    if (value && typeof value === 'object') {
      const nested = obtenerVideo(value)
      if (nested) return nested
    }
  }
  return ''
}

let handler = async (m, { conn, args }) => {
  const url = args[0]
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {}

  if (!url || !/^https?:\/\//i.test(url) || !/(^|\.)capcut\.com$|(^|\.)capcut\.cn$/.test(host)) {
    await m.reply('_Ingresa un enlace válido de CapCut para descargar el video._')
    return false
  }

  await m.espera()
  try {
    const endpoint = new URL(API_URL)
    endpoint.searchParams.set('url', url)
    endpoint.searchParams.set('apiKey', API_KEY)

    const response = await fetch(endpoint, { signal: AbortSignal.timeout(120000) })
    const contentType = String(response.headers.get('content-type') || '').toLowerCase()

    if (!response.ok) throw new Error(`CapCut API: HTTP ${response.status}`)

    let videoUrl = ''
    let title = ''
    if (contentType.includes('json')) {
      const result = await response.json()
      if (!result?.status || !result?.data) {
        await m.reply(result?.message || result?.error || '_No se pudo obtener el video de ese enlace de CapCut._')
        return false
      }

      const data = result.data
      videoUrl = obtenerVideo(data)
      title = data?.title || data?.name || data?.caption || ''
    } else if (contentType.startsWith('video/')) {
      const buffer = Buffer.from(await response.arrayBuffer())
      if (!buffer.length) throw new Error('La API devolvió un video vacío')
      await conn.sendMessage(m.chat, { video: buffer, mimetype: contentType, caption: 'CapCut' }, { quoted: m })
      return true
    }

    if (!videoUrl) throw new Error('La API no devolvió un enlace de video')

    const mediaResponse = await fetch(videoUrl, { signal: AbortSignal.timeout(120000) })
    if (!mediaResponse.ok) throw new Error(`Error al descargar el video (HTTP ${mediaResponse.status})`)

    const buffer = Buffer.from(await mediaResponse.arrayBuffer())
    if (!buffer.length) throw new Error('CapCut devolvió un archivo vacío')

    const mime = String(mediaResponse.headers.get('content-type') || '').toLowerCase()
    if (mime && !mime.startsWith('video/') && !/\.mp4(?:\?|$)/i.test(videoUrl)) {
      throw new Error('El enlace recibido no corresponde a un video')
    }

    await conn.sendMessage(m.chat, {
      video: buffer,
      mimetype: mime.startsWith('video/') ? mime : 'video/mp4',
      caption: title ? `*CapCut*\n${title}` : '*CapCut*'
    }, { quoted: m })
    return true
  } catch (e) {
    console.error('❌ capcut:', e.message)
    await m.reply(global.messages?.error || '_Ocurrió un error al descargar el video de CapCut._')
    return false
  }
}

handler.command = ['capcut', 'cc']
handler.help = ['capcut <url>']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler
