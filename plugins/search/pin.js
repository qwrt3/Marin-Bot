import { getJson } from '../../lib/helpers/http.js'
import { descargar } from '../../lib/helpers/ytdlp.js'
import { precios } from '../../lib/economia.js'

const maxResultados = 5
const porDefecto = 5

async function downloadPin(url) {
  let id = url.match(/pin\/(\d+)/)?.[1]
  if (!id) {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) })
    id = res.url.match(/pin\/(\d+)/)?.[1]
  }
  if (!id) throw new Error('pin no encontrado')

  const info = await getJson(`https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${id}`).catch(() => null)
  const pin = info?.data?.[0]
  if (pin?.images && !pin.videos) {
    const mejor = Object.values(pin.images).sort((a, b) => b.width * b.height - a.width * a.height)[0].url
    for (const link of [mejor.replace(/\/\d+x\//, '/originals/'), mejor]) {
      const res = await fetch(link, { signal: AbortSignal.timeout(30_000) })
      if (res.ok) return { video: false, buffer: Buffer.from(await res.arrayBuffer()) }
    }
  }

  const [{ buffer }] = await descargar(`https://www.pinterest.com/pin/${id}/`, 'video')
  return { video: true, buffer }
}

async function searchPins(query) {
  const endpoint = `${global.api.marin.url}/api/search/pinterest?apiKey=${global.api.marin.key}&query=${encodeURIComponent(query)}`
  const res = await getJson(endpoint)
  const items = Array.isArray(res?.results) ? res.results
    : Array.isArray(res?.data) ? res.data
    : Array.isArray(res?.result?.results) ? res.result.results
    : []

  return items
    .map(item => {
      const image = item.image_url || item.image || item.images?.[0]?.url ||
        item.images?.[0] || item.thumbnail || item.thumbnail_url || item.url
      const video = item.video_url || item.video
      const url = video || image
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null

      const isVideo = Boolean(video)
      const title = item.grid_title || item.title || item.name || ''
      const description = item.description || item.alt || ''
      const author = item.pinner?.full_name || item.author?.name || item.author || item.pinner?.username || ''

      return {
        type: isVideo ? 'video' : 'image',
        url,
        caption: [
          'ㅤ۟∩　ׅ　★　ׅ　🅟𝖨𝖭 🅢earch　ׄᰙ　',
          title ? `𖣣ֶㅤ֯⌗ ☆  ⬭ *Título* › ${title}` : '',
          description ? `𖣣ֶㅤ֯⌗ ☆  ⬭ *Descripción* › ${description}` : '',
          author ? `𖣣ֶㅤ֯⌗ ☆  ⬭ *Autor* › ${author}` : ''
        ].filter(Boolean).join('\n\n')
      }
    })
    .filter(Boolean)
}

let handler = async (m, { conn, text, args, usedPrefix, command }) => {
  if (!text) return m.reply(`_Usa *${usedPrefix + command} <búsqueda> <1-5>* (El número es la cantidad de imágenes que quieres)._`)

  await m.espera(text.includes('https://') ? undefined : '🔍')
  try {
    if (text.includes('https://')) {
      const { video, buffer } = await downloadPin(args[0])
      await conn.sendMessage(m.chat, video ? { video: buffer, mimetype: 'video/mp4' } : { image: buffer }, { quoted: m })
      return
    }

    const [, busqueda, numero] = text.trim().match(/^(.*?)(?:\s+([1-5]))?$/)
    const cantidad = numero ? Number(numero) : porDefecto

    const results = await searchPins(busqueda)
    if (!results.length) {
      await m.reply(`_No encontré resultados para *${busqueda}*._`)
      return false
    }

    const medias = results.filter(media => media.type === 'image').slice(0, Math.min(cantidad, maxResultados))
    if (!medias.length) {
      await m.reply(`_No encontré imágenes para *${busqueda}*._`)
      return false
    }
    if (medias.length === 1) {
      await conn.sendMessage(m.chat, { image: { url: medias[0].url }, caption: medias[0].caption }, { quoted: m })
    } else {
      await conn.sendMessage(m.chat, {
        albumMessage: medias.map((media, index) => ({ image: { url: media.url }, ...(index === 0 && media.caption ? { caption: media.caption } : {}) }))
      }, { quoted: m })
    }
  } catch (e) {
    console.error('❌ pinterest:', e)
    await m.reply(global.messages.error)
    return false
  }
}

handler.command = ['pinterest', 'pin', 'pins']
handler.help = ['pinterest']
handler.tags = ['bs']
handler.registered = true
handler.diamonds = (m, { text }) => text?.includes('https://') ? precios.descarga : 0

export default handler