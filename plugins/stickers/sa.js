import { createSticker, autorSticker, enviarStickerAudio, tieneSonido } from '../../lib/sticker.js'

const tiempoEspera = 60 * 1000
const pendientes = new Map()

const clave = m => `${m.chat}|${m.sender}`
const esMedia = x => x && (x.mtype === 'stickerMessage' || /^(image|video)\//.test(x.mimetype || ''))

const avisoSeparado = '_No pude unir el sonido al sticker, así que te los mandé por separado._'

let handler = async (m, { conn, usedPrefix, command, user }) => {
  const src = esMedia(m) ? m : esMedia(m.quoted) ? m.quoted : null
  if (!src) {
    await m.reply([
      `- _Responde a una *foto, video o sticker* con *${usedPrefix + command}*._ 🔊`,
      '- _Si es un video con sonido, el sticker usa ese mismo sonido._',
      '- _Si no, después manda un *audio o nota de voz*._'
    ].join('\n'))
    return false
  }

  const esVideo = (src.mimetype || '').startsWith('video/')
  if (esVideo && (src.msg?.seconds || 0) > 10) {
    await m.reply('_El video debe durar máximo *10* segundos._')
    return false
  }

  await m.espera()
  let buffer
  let webp
  const esSticker = src.mtype === 'stickerMessage'
  try {
    buffer = await src.download()
    webp = esSticker ? buffer : await createSticker(buffer, { isVideo: esVideo, ...autorSticker(m, user) })
  } catch (e) {
    console.error('❌ Error preparando sticker para .sa:', e)
    await m.reply(esVideo
      ? '_No pude convertir ese video en sticker. Intenta con un video más corto o de menor resolución._'
      : '_No pude preparar ese sticker. Inténtalo de nuevo._')
    return false
  }
  const animado = esSticker ? !!src.msg?.isAnimated : esVideo

  if (esVideo && !src.msg?.gifPlayback && await tieneSonido(buffer)) {
    if (!(await enviarStickerAudio(conn, m.chat, webp, buffer, { animado, quoted: m }))) await m.reply(avisoSeparado)
    return
  }

  clearTimeout(pendientes.get(clave(m))?.timer)
  const timer = setTimeout(() => pendientes.delete(clave(m)), tiempoEspera)
  pendientes.set(clave(m), { webp, animado, timer })

  await m.reply('_Ahora manda un *audio o nota de voz*. Tienes 1 minuto._ 🎙️')
}

handler.before = async (m, { conn }) => {
  const pendiente = pendientes.get(clave(m))
  if (!pendiente) return false

  const audio = m.mtype === 'audioMessage' ? m : m.quoted?.mtype === 'audioMessage' ? m.quoted : null
  if (!audio) return false

  clearTimeout(pendiente.timer)
  pendientes.delete(clave(m))

  await m.react(global.reacciones?.wait ?? '⏳')
  try {
    const unido = await enviarStickerAudio(conn, m.chat, pendiente.webp, await audio.download(), { animado: pendiente.animado, quoted: m })
    if (!unido) await m.reply(avisoSeparado)
    await m.react(global.reacciones?.success ?? '✅')
  } catch (e) {
    console.error('❌ stickeraudio:', e.message)
    await m.react(global.reacciones?.error ?? '❌')
    await m.reply(global.messages.error)
  }
  return true
}

handler.command = ['stickeraudio', 'sa', 'as', 'stickersonido']
handler.help = ['stickeraudio']
handler.tags = ['sticker']
handler.registered = true
handler.xp = 0

handler.desc = 'Convierte contenido multimedia en un sticker con audio.'

export default handler
