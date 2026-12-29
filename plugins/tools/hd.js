const extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
}
  
const handler = async (m, { conn, text}) => {
const media = m.quoted?.download ? m.quoted : m
const mime = media.mimetype || media.msg?.mimetype || ''

if (!mime.startsWith('image/') || typeof media.download !== 'function') {
  return m.reply('Envia o Responde a una imagen')
}

 return await conn.sendMessage(m.chat, {
      image: buffer,
      image: buffer,
      mimetype: 'image/png'
    }, { quoted: m })

}
handler.command = ['hd']
handler.help = ['hd']
handler.tags = ['tools']
handler.registered = true 

export default handler