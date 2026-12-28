import { getJson } from '../../lib/helpers/http.js'
import { precios } from '../../lib/economia.js'

const maxResultados = 5
const porDefecto = 5

async function downloadPin(url) {
  const endpoint = `${global.api.marin.url}/api/download/pinterest?url=${encodeURIComponent(url)}&apiKey=${global.api.marin.key}`
  const response = await getJson(endpoint)
  const media = response?.data?.media_urls || response?.result?.media_urls || []
  if (!response?.status || !media.length) throw new Error(response?.error || 'No se encontró contenido en el pin')

  const video = media.find(item => item.type === 'video')
  if (video?.url) return { video: true, url: video.url }

  const image = media.find(item => item.type === 'image' && /original/i.test(item.quality || '')) ||
    media.find(item => item.type === 'image')
  if (!image?.url) throw new Error('El pin no contiene una imagen disponible')
  return { video: false, url: image.url }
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
      const { video, url } = await downloadPin(args[0])
      await conn.sendMessage(m.chat, video
        ? { video: { url }, mimetype: 'video/mp4' }
        : { image: { url } }, { quoted: m })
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
    const albumId = await conn.relayMessage(m.chat, {
      albumMessage: { expectedImageCount: medias.length, expectedVideoCount: 0 }
    })

    if (!albumId) throw new Error('No se pudo iniciar el álbum de Pinterest')

    const parent = {
      remoteJid: m.chat,
      fromMe: true,
      id: albumId
    }

    for (let index = 0; index < medias.length; index++) {
      const media = medias[index]
      await conn.sendMessage(m.chat, {
        image: { url: media.url },
        ...(index === 0 && media.caption ? { caption: media.caption } : {}),
        contextInfo: {
          messageAssociation: {
            associationType: 1,
            parentMessageKey: parent,
            messageIndex: index
          }
        }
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