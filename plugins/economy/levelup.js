import { getNeedExp, subirNivel, mensajeNivel } from '../../lib/level.js'

async function enviarImagenNivel(conn, m, user, lvl, texto) {
  const username = user.name || global.db?.data?.nombres?.[m.sender] || m.pushName || m.sender.split('@')[0]
  const ejemplo = 'https://marin-api.cc.cd/templates/example.jpg'
  let avatar = ejemplo

  try { avatar = await conn.profilePictureUrl(m.sender, 'image') || ejemplo } catch {}

  const payload = {
    username,
    avatar,
    background: ejemplo,
    currentLevel: Math.max(0, user.level - lvl.niveles),
    nextLevel: user.level
  }

  for (const imagePayload of [payload, { ...payload, avatar: ejemplo }]) {
    try {
      const response = await fetch('https://marin-api.cc.cd/api/generate/canvafy/levelup?apiKey=marin-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'image/png' },
        body: JSON.stringify(imagePayload),
        signal: AbortSignal.timeout(20_000)
      })
      if (!response.ok) throw new Error('Marin API respondió HTTP ' + response.status)

      const image = Buffer.from(await response.arrayBuffer())
      if (image.length < 8 || image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
        throw new Error('Marin API no devolvió un PNG válido')
      }

      await conn.sendMessage(m.chat, { image, caption: texto }, { quoted: m })
      return
    } catch (error) {
      console.error('❌ Imagen level-up:', error.message)
    }
  }

  for (const url of [avatar, ejemplo]) {
    try {
      await conn.sendMessage(m.chat, { image: { url }, caption: texto }, { quoted: m })
      return
    } catch (error) {
      console.error('❌ Respaldo de imagen level-up:', error.message)
    }
  }

  console.error('❌ No se pudo enviar ninguna imagen de level-up.')
}
let handler = async (m, { user, conn }) => {
  const lvl = subirNivel(user)
  if (!lvl) {
    const falta = getNeedExp(user.level) - user.exp
    return m.reply(`- _Te falta *${falta}* XP para subir al nivel *${user.level + 1}*._ ⚡`)
  }
  return enviarImagenNivel(conn, m, user, lvl, mensajeNivel(user, lvl))
}

handler.command = ['levelup', 'subirnivel']
handler.help = ['subirnivel']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0

handler.desc = 'Consulta o procesa las recompensas disponibles al subir de nivel.'

export default handler
