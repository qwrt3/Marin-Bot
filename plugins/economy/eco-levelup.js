import { getNeedExp, subirNivel, mensajeNivel } from '../../lib/level.js'

async function enviarImagenNivel(conn, m, user, lvl, texto) {
  const username = user.name || global.db?.data?.nombres?.[m.sender] || m.pushName || m.sender.split('@')[0]
  const ejemplo = 'https://marin-api.cc.cd/templates/example.jpg'
  let avatar = ejemplo

  try { avatar = await conn.profilePictureUrl(m.sender, 'image') || ejemplo } catch {}

  try {
    const response = await fetch('https://marin-api.cc.cd/api/generate/canvafy/levelup?apiKey=marin-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'image/png' },
      body: JSON.stringify({
        username, avatar, background: ejemplo,
        currentLevel: Math.max(0, user.level - lvl.niveles),
        nextLevel: user.level
      }),
      signal: AbortSignal.timeout(45_000)
    })
    if (!response.ok) throw new Error('Marin API respondió HTTP ' + response.status)
    const image = Buffer.from(await response.arrayBuffer())
    if (!image.length) throw new Error('La API devolvió una imagen vacía')
    await conn.sendMessage(m.chat, { image, caption: texto }, { quoted: m })
  } catch (error) {
    console.error('❌ Imagen level-up:', error.message)
    await m.reply(texto)
  }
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

export default handler
