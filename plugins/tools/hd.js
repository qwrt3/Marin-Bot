import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
}
  
const handler = async (m, { conn, text}) => {
const media = m.quoted?.download ? m.quoted : m
const mime = media.mimetype || media.msg?.mimetype || ''

if (!mime.startsWith('image/') || typeof media.download !== 'function') {
  return m.reply('Responde a una imagen para enviarla a HD')
}

 const ext = extensiones[mime] || 'jpg'
  const tmpDir = os.tmpdir()
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const standardPath = path.join(tmpDir, `std_${id}.${ext}`)
  const hdPath = path.join(tmpDir, `hd_${id}.jpg`)

  try {
    const buffer = await media.download()
    if (!buffer?.length) throw new Error('No se pudo descargar la imagen de WhatsApp.')
    if (buffer.length > 8 * 1024 * 1024) throw new Error('La imagen supera el límite de 8 MB.')

  await fs.promises.writeFile(standardPath, buffer)
  
  await execFileAsync("ffmpeg", [
    "-y",
    "-i", standardPath,
    "-vf",
    "scale=iw*2:ih*2:flags=lanczos",
    "-q:v",
    "2",
    hdPath
  ])

  const hdBuffer = await fs.promises.readFile(hdPath)

 return await conn.sendMessage(
      m.chat,
      {
        image: hdBuffer,
        mimetype: 'image/jpeg'
      },
      { quoted: m }
    )
  } catch (err) {
    return m.reply(`No pude procesar la imagen en HD: ${err.message}`)
  } finally {
    await fs.promises.unlink(standardPath).catch(() => null)
    await fs.promises.unlink(hdPath).catch(() => null)
  }
}

handler.command = ['hd']
handler.help = ['hd']
handler.tags = ['tools']
handler.registered = true 

export default handler