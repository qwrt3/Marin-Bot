import { createSticker, autorSticker } from '../../lib/sticker.js'

const fetchSticker = async (text, attempt = 1) => {
  const config = global.api
  if (!config?.url || !config?.key) throw new Error('La API de Marin no está configurada correctamente.')

  const endpoint = new URL('/api/generate/bratanime', config.url)
  endpoint.searchParams.set('text', text)
  endpoint.searchParams.set('apiKey', config.key)

  const response = await fetch(endpoint, { signal: AbortSignal.timeout(60000) })
  if (response.status === 429 && attempt < 4) {
    const retryAfter = Number(response.headers.get('retry-after')) || 5
    await new Promise(resolve => setTimeout(resolve, retryAfter * 1000))
    return fetchSticker(text, attempt + 1)
  }
  if (!response.ok) throw new Error(`Marin API respondió HTTP ${response.status}.`)

  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    const json = await response.json()
    throw new Error(json?.message || json?.error || 'La API no devolvió la imagen del sticker.')
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  if (!buffer.length) throw new Error('La API devolvió una imagen vacía.')
  return buffer
}

const handler = async (m, { conn, text, user }) => {
  const value = String(text || '').trim()
  if (!value) return m.reply('Escribe el texto para el sticker. Ejemplo: *.bratanime Hola*')

  await m.espera()
  try {
    const buffer = await fetchSticker(value)
    const sticker = await createSticker(buffer, {
      isVideo: false,
      ...autorSticker(m, user)
    })
    await conn.sendMessage(m.chat, { sticker }, { quoted: m })
  } catch (error) {
    console.error('❌ bratanime:', error)
    await m.reply(`No pude crear el sticker: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(bratanime|animebrat)$/i
handler.help = ['bratanime <texto>']
handler.tags = ['sticker']
handler.registered = true

handler.desc = 'Genera un sticker Brat con estilo anime y texto.'

export default handler
