import { precios, siHayTexto } from '../../lib/economia.js'

let handler = async (m, { args }) => {
  if (!/^https?:\/\/\S*(facebook\.com|fb\.watch|fb\.com)\//i.test(args[0] || '')) {
    await m.reply('_Ingresa el link del video de Facebook que quieres descargar._')
    return false
  }
  await m.reply('_El soporte de Facebook se conectará a Marin API. Ya no se utiliza yt-dlp._')
  return false
}

handler.command = ['facebook', 'fb', 'fbvideo']
handler.help = ['facebook']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler