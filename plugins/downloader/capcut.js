import { precios, siHayTexto } from '../../lib/economia.js'

const API_URL = 'https://marin-api.cc.cd'

let handler = async (m, { conn, args }) => {
  const input = args.join(' ').trim()
  if (!input) {
    return m.reply('_Envía el enlace de una plantilla de CapCut._')
  }

  let templateUrl
  try {
    templateUrl = new URL(input)
    if (!['http:', 'https:'].includes(templateUrl.protocol)) throw new Error()
    if (!/(^|\.)capcut\.(com|net)$/i.test(templateUrl.hostname)) throw new Error()
  } catch {
    return m.reply('_El enlace no parece ser una URL válida de CapCut._')
  }

  const config = global.api?.marin
  if (!config?.key) {
    return m.reply('_La clave de Marin API no está configurada._')
  }

  await m.espera()
  try {
    const endpoint = new URL('/api/download/capcut', config.url || API_URL)
    endpoint.searchParams.set('action', 'download')
    endpoint.searchParams.set('url', templateUrl.href)
    endpoint.searchParams.set('apiKey', config.key)

    const response = await fetch(endpoint, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(120000)
    })
    const data = await response.json().catch(() => ({}))
    const result = data?.result || data?.data || {}
    const template = result?.data || result

    if (!response.ok || data?.status !== true) {
      throw new Error(data?.message || data?.error || result?.message || (typeof data?.result === 'string' ? data.result : null) || `CapCut API respondió HTTP ${response.status}`)
    }

    const media = Array.isArray(template?.mediaUrls)
      ? template.mediaUrls.find(item => item?.type === 'video' && item?.url) || template.mediaUrls.find(item => item?.url)
      : null
    const videoUrl = media?.url || template.video_url || template.download_url || template.videoUrl || result.video_url || result.download_url || result.videoUrl
    const capcutUrl = template.orignalUrl || template.originalUrl || template.template_url || template.templateUrl || result.template_url || result.templateUrl || templateUrl.href
    if (!videoUrl) {
      return m.reply(`_Se encontró la plantilla, pero la API no devolvió el video de vista previa._\n\nPlantilla: ${capcutUrl}`)
    }

    let validVideoUrl
    try {
      validVideoUrl = new URL(videoUrl)
      if (!['http:', 'https:'].includes(validVideoUrl.protocol)) throw new Error()
    } catch {
      throw new Error('La API devolvió un enlace de video no válido')
    }

    const mediaResponse = await fetch(validVideoUrl, {
      headers: { accept: 'video/mp4, video/*, application/octet-stream, */*' },
      signal: AbortSignal.timeout(180000)
    })
    if (!mediaResponse.ok) throw new Error(`No se pudo descargar la vista previa (HTTP ${mediaResponse.status})`)

    const video = Buffer.from(await mediaResponse.arrayBuffer())
    if (!video.length) throw new Error('El video recibido está vacío')

    const title = template.title || template.full_title || template.short_title || result.title || 'Plantilla CapCut'
    const author = template.author_name || template.author || result.author_name || result.author || 'Desconocido'
    const caption = `*𝗖𝗔𝗣𝗖𝗨𝗧 𝗧𝗘𝗠𝗣𝗟𝗔𝗧𝗘*

» ${title}
» Creador: ${author}

» 𝗣𝗟𝗔𝗡𝗧𝗜𝗟𝗟𝗔 𝗗𝗘𝗦𝗖𝗔𝗥𝗚𝗔𝗗𝗔
» Usa el enlace para abrirla en CapCut:

${capcutUrl}`

    await conn.sendMessage(m.chat, {
      video,
      mimetype: 'video/mp4',
      fileName: 'capcut-template.mp4',
      caption
    }, { quoted: m })

    return true
  } catch (error) {
    console.error('CapCut download error:', error)
    await m.reply(`_No se pudo descargar la plantilla de CapCut._\n${error.message || global.messages?.error || ''}`)
    return false
  }
}

handler.command = ['capcut', 'cctemplate']
handler.help = ['capcut <enlace de plantilla>']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler
