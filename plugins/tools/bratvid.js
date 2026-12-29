import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ffmpegPath from 'ffmpeg-static'

const convertToSticker = async (videoBuffer) => {
  if (!ffmpegPath) throw new Error('FFmpeg no está disponible en este servidor.')

  const dir = await mkdtemp(join(tmpdir(), 'bratvid-'))
  const input = join(dir, 'input.mp4')
  const output = join(dir, 'sticker.webp')

  try {
    await writeFile(input, videoBuffer)

    await new Promise((resolve, reject) => {
      const args = [
        '-y', '-i', input,
        '-t', '10',
        '-an',
        '-vf', 'fps=12,scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p',
        '-loop', '0',
        '-c:v', 'libwebp',
        '-quality', '50',
        '-compression_level', '6',
        output
      ]

      const process = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] })
      let stderr = ''
      process.stderr.on('data', chunk => { stderr += chunk.toString() })
      process.once('error', reject)
      process.once('close', code => {
        if (code === 0) resolve()
        else reject(new Error(`No se pudo convertir el video a sticker: ${stderr.slice(-700)}`))
      })
    })

    const info = await stat(output)
    if (!info.size) throw new Error('La conversión produjo un sticker vacío.')
    if (info.size > 500 * 1024) throw new Error('El sticker supera el límite de 500 KB.')
    return await readFile(output)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

const handler = async (m, { conn, text }) => {
  const prompt = String(text || '').trim()
  if (!prompt) {
    return m.reply('Escribe el texto para generar el Brat animado. Ejemplo: .bratvid Hola')
  }

  await m.espera()

  try {
    const endpoint = new URL('/api/generate/bratvid', 'https://marin-api.cc.cd')
    endpoint.searchParams.set('apiKey', 'marin-api')
    endpoint.searchParams.set('text', prompt)

    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json, video/mp4' },
      signal: AbortSignal.timeout(90000)
    })

    if (!response.ok) {
      throw new Error(`Marin API respondió HTTP ${response.status}.`)
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    let videoBuffer

    if (contentType.includes('application/json')) {
      const data = await response.json()
      if (data?.status !== true || !data?.result?.url) {
        throw new Error(data?.message || data?.error || 'La API no devolvió la URL del video.')
      }

      const parsedUrl = new URL(data.result.url)
      if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'marin-api.cc.cd') {
        throw new Error('La API devolvió una URL de video no válida.')
      }

      const mediaResponse = await fetch(parsedUrl, {
        headers: { Accept: 'video/mp4, video/*' },
        signal: AbortSignal.timeout(90000)
      })
      if (!mediaResponse.ok) {
        throw new Error(`No pude descargar el video generado (HTTP ${mediaResponse.status}).`)
      }

      videoBuffer = Buffer.from(await mediaResponse.arrayBuffer())
    } else if (contentType.startsWith('video/')) {
      videoBuffer = Buffer.from(await response.arrayBuffer())
    } else {
      throw new Error(`Formato inesperado de Marin API: ${contentType || 'desconocido'}.`)
    }

    if (!videoBuffer?.length) throw new Error('La API devolvió un video vacío.')

    const sticker = await convertToSticker(videoBuffer)
    return await conn.sendMessage(m.chat, { sticker }, { quoted: m })
  } catch (error) {
    console.error('[bratvid]', error)
    return m.reply(`No pude generar el sticker Brat animado: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(bratvid)$/i
handler.help = ['bratvid <texto>']
handler.tags = ['tool']
handler.registered = true

export default handler
