const maxMb = 100
export const maxSegundos = 63 * 60

export async function descargarYoutube(url, tipo = 'audio') {
  const config = global.api?.marin
  if (!config?.url || !config?.key) throw new Error('Marin API no está configurada')

  const endpoint = tipo === 'audio' ? 'ytaudio' : 'ytvideo'
  const apiUrl = new URL(`${config.url.replace(/\\/+$/, '')}/api/download/${endpoint}`)
  apiUrl.searchParams.set('url', url)
  apiUrl.searchParams.set('apiKey', config.key)
  if (tipo !== 'audio') apiUrl.searchParams.set('quality', '720')

  const respuesta = await fetch(apiUrl, { signal: AbortSignal.timeout(10 * 60_000) })
  const json = await respuesta.json().catch(() => null)
  if (!respuesta.ok || !json) throw new Error(`Marin API ${endpoint}: HTTP ${respuesta.status}`)

  const payload = json.result || json.data || json
  const enlace = payload.download_url || payload.dl || payload.url
  if (!json.status || !enlace || typeof enlace !== 'string') {
    console.error(`Marin API ${endpoint} respuesta inválida:`, json)
    throw new Error(payload.message || json.message || 'Marin API no devolvió un enlace de descarga')
  }

  const archivo = await fetch(enlace, { signal: AbortSignal.timeout(10 * 60_000) })
  if (!archivo.ok) throw new Error(`No se pudo descargar el archivo (HTTP ${archivo.status})`)
  const contentType = String(archivo.headers.get('content-type') || '').toLowerCase()
  if (tipo !== 'audio' && contentType.startsWith('image/')) throw new Error('Marin API devolvió una imagen en vez de un video')
  const buffer = Buffer.from(await archivo.arrayBuffer())
  if (!buffer.length) throw new Error('Marin API devolvió un archivo vacío')
  if (buffer.length > maxMb * 1024 * 1024) throw new Error(`El archivo supera el límite de ${maxMb} MB`)
  if (tipo !== 'audio') {
    const firmaMp4 = buffer.indexOf(Buffer.from('ftyp'))
    if (firmaMp4 < 0 || firmaMp4 > 32) throw new Error('Marin API no devolvió un MP4 válido')
  }
  return buffer
}

async function mandarArchivo(conn, chat, quoted, archivo, title, isAudio) {
  if (isAudio) {
    await conn.sendMessage(chat, { audio: archivo, mimetype: 'audio/mp4', fileName: `${title}.m4a`, ptt: false }, { quoted })
  } else {
    await conn.sendMessage(chat, { video: archivo, mimetype: 'video/mp4', fileName: `${title}.mp4` }, { quoted })
  }
}

export async function enviarYoutube(conn, m, video, isAudio) {
  if (video.seconds > maxSegundos) {
    await m.reply('_El video supera el límite de duración permitido (63 minutos)._')
    return false
  }

  const title = video.title || 'YouTube'
  const details = `- _*Título:* ${title}_\n- _*Duración:* ${video.timestamp || 'Desconocida'}_\n- _*Tipo:* ${isAudio ? 'Audio' : 'Video'}_\n- _*Fuente:* YouTube_`
  const miniatura = video.thumbnail || video.image

  try {
    if (miniatura) await conn.sendMessage(m.chat, { image: { url: miniatura }, caption: details }, { quoted: m })
    else await m.reply(details)
  } catch {
    await m.reply(details)
  }

  const archivo = await descargarYoutube(video.url, isAudio ? 'audio' : 'video')
  await mandarArchivo(conn, m.chat, m, archivo, title, isAudio)
  return true
}
