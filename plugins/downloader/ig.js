import { precios, siHayTexto } from '../../lib/economia.js'

let handler = async (m, { args }) => {
  if (!/^https?:\/\/\S*instagram\.com\//i.test(args[0] || '')) {
    await m.reply('_Ingresa el link de la publicación o reel de Instagram que quieres descargar._')
    return false
  }
  await m.reply('_El soporte de Instagram se conectará a Marin API. Ya no se utiliza yt-dlp._')
  return false
}

handler.command = ['ig', 'instagram']
handler.help = ['instagram']
handler.tags = ['dl']
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)

export default handler