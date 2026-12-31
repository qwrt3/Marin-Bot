import sharp from 'sharp'
import { autorSticker, createSticker, addExif } from '../../lib/sticker.js'
import { getBuffer } from '../../lib/helpers/http.js'

const maxStickers = 6

const crearSticker = async (buffer, options) => {
  const isMp4 = buffer.length > 12 && buffer.toString('ascii', 4, 8) === 'ftyp'
  if (isMp4) return createSticker(buffer, { ...options, isVideo: true })

  const metadata = await sharp(buffer, { animated: true }).metadata()
  if ((metadata.pages || 1) > 1) {
    const webp = await sharp(buffer, { animated: true })
      .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ loop: 0, quality: 75, effort: 4 })
      .toBuffer()
    return addExif(webp, undefined, undefined)
  }
  return createSticker(buffer, options)
}
const getItems = (json) => {
  const value = json?.result ?? json?.data ?? json?.packs ?? json?.results ?? json
  if (Array.isArray(value)) return value
  if (Array.isArray(value?.packs)) return value.packs
  if (Array.isArray(value?.results)) return value.results
  if (Array.isArray(value?.items)) return value.items
  if (Array.isArray(value?.stickers)) return value.stickers
  return value && typeof value === 'object' ? [value] : []
}

const getPackId = (pack) =>
  pack?.id ?? pack?.packId ?? pack?.pack_id ?? pack?.id_pack ?? pack?.pack?.id

const getStickerUrls = (detail) => {
  const candidates = [
    detail?.stickers,
    detail?.result?.stickers,
    detail?.data?.stickers,
    detail?.pack?.stickers,
    detail?.result?.pack?.stickers,
    detail?.data?.pack?.stickers,
    detail?.items
  ]
  const stickers = candidates.find(Array.isArray) || []
  return stickers.map(item =>
    typeof item === 'string'
      ? item
      : item?.url ?? item?.image ?? item?.file ?? item?.src ?? item?.sticker
  ).filter(url => typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://')))
}

const request = async (path, params) => {
  const config = global.api
  if (!config?.url || !config?.key) throw new Error('La API de Marin no está configurada correctamente.')
  const url = new URL(path, config.url)
  url.search = new URLSearchParams({ apiKey: config.key, ...params }).toString()
  const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30000) })
  const json = await response.json().catch(() => ({}))
  if (!response.ok || json?.status === false) {
    throw new Error(json?.message || json?.error || `API respondió HTTP ${response.status}`)
  }
  return json
}

let handler = async (m, { conn, text, user }) => {
  const query = (text || '').trim()
  if (!query) {
    await m.reply('_Escribe qué stickers quieres buscar._')
    return false
  }

  await m.espera('🧩')
  try {
    const search = await request('/api/search/stickerly', {
      query,
      animated: '',
      limit: '3'
    })
    const packs = getItems(search).filter(pack => getPackId(pack))
    if (!packs.length) {
      await m.reply('_No encontré paquetes de stickers con esa búsqueda._')
      return false
    }

    const pack = packs[Math.floor(Math.random() * packs.length)]
    const packId = getPackId(pack)
    const detail = await request('/api/search/stickerly/detail', { id: String(packId) })
    const stickers = getStickerUrls(detail)
    if (!stickers.length) {
      await m.reply('_Encontré el paquete, pero no contiene stickers disponibles._')
      return false
    }

    const options = autorSticker(m, user)
    let sent = 0
    for (const url of stickers.slice(0, maxStickers + 3)) {
      if (sent >= maxStickers) break
      try {
        const buffer = await getBuffer(url, { timeout: 20000 })
        const sticker = await crearSticker(buffer, options)
        await conn.sendMessage(m.chat, { sticker }, { quoted: m })
        sent++
      } catch (error) {
        console.error('Stickerly sticker error:', error.message)
      }
    }

    if (!sent) throw new Error('No se pudo descargar ni convertir ningún sticker.')
  } catch (error) {
    console.error('Stickerly search error:', error)
    await m.reply(`_No se pudieron obtener los stickers._\\n\\n${error.message || global.messages.error}`)
    return false
  }
}

handler.command = ['stickers', 'stickerpack', 'buscarsticker', 'buscarstickers']
handler.help = ["stickers <búsqueda>","stickerpack <búsqueda>"]
handler.tags = ["sticker"]

handler.desc = 'Busca paquetes de stickers y permite consultar sus stickers.'

export default handler