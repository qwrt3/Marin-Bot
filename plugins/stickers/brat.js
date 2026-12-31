import { createSticker, autorSticker } from '../../lib/sticker.js'

const fetchSticker = async (text, attempt = 1) => {
  try {
    const config = global.api
    if (!config?.url || !config?.key) throw new Error('La API de Marin no está configurada correctamente.')
    const endpoint = new URL('/api/generate/brat', config.url)
    endpoint.searchParams.set('apiKey', config.key)
    endpoint.searchParams.set('text', text)
    const response = await fetch(endpoint)
    
    if (response.status === 429 && attempt <= 3) {
      const retryAfterHeader = response.headers.get('retry-after')
      const retryAfter = retryAfterHeader ? parseInt(retryAfterHeader) : 5
      await new Promise(resolve => setTimeout(resolve, retryAfter * 1000))
      return fetchSticker(text, attempt + 1)
    }
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`)
    }
    
    // Convertimos la respuesta a un Buffer para que lo lea la librería de stickers
    const arrayBuffer = await response.arrayBuffer()
    return Buffer.from(arrayBuffer)
  } catch (error) {
    throw error
  }
}

let handler = async (m, { conn, text, user }) => {
  if (!text) {
    await m.reply('_Por favor, escribe un texto para generar el sticker brat. Ejemplo: .brat Hola_')
    return false
  }
  
  try {
    await m.reply('_Creando tu sticker brat, por favor espera..._')
    
    // Obtenemos los bytes de la imagen usando fetch nativo
    const buffer = await fetchSticker(text)
    
    // Creamos el sticker usando la librería del bot
    const sticker = await createSticker(buffer, {
      isVideo: false,
      ...autorSticker(m, user)
    })
    
    // Enviamos el sticker al chat
    await conn.sendMessage(m.chat, { sticker }, { quoted: m })
  } catch (e) {
    console.error('❌ Error creando sticker brat:', e)
    await m.reply('_Ocurrió un error al generar el sticker brat._')
    return false
  }
}

handler.command = /^(brat)$/i
handler.help = ['brat <texto>']
handler.tags = ['sticker']
handler.registered = true

handler.desc = 'Genera un sticker estilo Brat a partir de un texto.'

export default handler