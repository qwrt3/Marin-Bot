import { getTarget, tag } from '../../lib/simple.js'
import { cuentaDe, parejasDe } from '../../lib/database.js'
import { getNeedExp } from '../../lib/level.js'
import { profileImage } from '../../lib/helpers/caja.js'

let handler = async (m, { conn, text }) => {
  const targetJid = m.pn(getTarget(m, text)) || m.sender
  const u = cuentaDe(targetJid)

  if (!u) {
    return m.reply('_Usuario no registrado, no se puede mostrar su perfil._')
  }

  const mentions = [targetJid]
  const stats = u.stats || {}
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const recentDays = Object.entries(stats).filter(([date]) =>
    new Date(`${date}T12:00:00`) >= cutoff
  )
  const totalMsgs = recentDays.reduce((sum, [, day]) => sum + (Number(day.msgs) || 0), 0)
  const totalCmds = recentDays.reduce((sum, [, day]) => sum + (Number(day.cmds) || 0), 0)

  let pareja = '_Pareja: *Sin pareja*_'
  const suPareja = parejasDe(m)[targetJid]
  if (suPareja) {
    pareja = `_Pareja: *${tag(suPareja)}*_` 
    mentions.push(suPareja)
  }

  const caption = [
    '⌗ 👤 𝗣𝗘𝗥𝗙𝗜𝗟',
    '',
    ` _Nombre: *${u.name || 'Sin registrar'}*_ 👤`,
    ` _Edad: *${u.age ?? 'N/A'}*_ 🎂`,
    ` ${pareja}`,
    ` _Monedas: *${u.coins}*_ 🪙`,
    ` _Diamantes: *${u.diamonds}*_ 💎`,
    ` _Exp: *${u.exp}/${getNeedExp(u.level)}*_ ✨`,
    ` _Nivel: *${u.level}*_ ⭐`,
    ` _Rol: *${u.role}*_ 🏷️`,
    ` _Registrado: *${u.registered ? 'Sí' : 'No'}*_ 📝`,
    ` _Mensajes (30 días): *${totalMsgs}*_`,
    ` _Comandos (30 días): *${totalCmds}*_`,
    ` _ID: *${u.id || 'N/A'}*_ 🆔`
  ].join('\n')

  const base = global.api.url.replace(/\/+$/, '')
  const imageUrl = new URL(`${base}/api/generate/profile`)
  imageUrl.searchParams.set('apiKey', global.api.key)
  imageUrl.searchParams.set('name', String(u.name || 'Sin registrar'))
  imageUrl.searchParams.set('age', String(u.age ?? 'N/A'))
  imageUrl.searchParams.set('coins', String(u.coins || 0))
  imageUrl.searchParams.set('diamonds', String(u.diamonds || 0))
  imageUrl.searchParams.set('xp', String(u.exp || 0))
  imageUrl.searchParams.set('level', String(u.level || 0))
  imageUrl.searchParams.set('rank', String(u.role || 'Sin rango'))
  imageUrl.searchParams.set('partner', suPareja ? String(cuentaDe(suPareja)?.name || tag(suPareja)) : 'Sin pareja')

  try {
    const avatar = await conn.profilePictureUrl(targetJid, 'image')
    if (avatar) imageUrl.searchParams.set('avatar', avatar)
  } catch {
    // La API usará su avatar predeterminado.
  }

  try {
    const response = await fetch(imageUrl, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    let image

    if (contentType.includes('json')) {
      const result = await response.json()
      const url = result?.data?.url || result?.data?.image || result?.url || result?.image
      if (!url) throw new Error('La API no devolvió la imagen del perfil')
      const imageResponse = await fetch(new URL(url, base), { signal: AbortSignal.timeout(60000) })
      if (!imageResponse.ok) throw new Error(`HTTP ${imageResponse.status}`)
      image = Buffer.from(await imageResponse.arrayBuffer())
    } else {
      image = Buffer.from(await response.arrayBuffer())
    }

    if (!image.length) throw new Error('La imagen llegó vacía')

    return conn.sendMessage(m.chat, { image, caption, mentions }, { quoted: m })
  } catch (e) {
    console.error('❌ perfil rank:', e.message)
    const fallback = await profileImage(conn, targetJid)
    if (fallback) {
      return conn.sendMessage(m.chat, { image: fallback, caption, mentions }, { quoted: m })
    }
    return m.reply(caption, { mentions })
  }
}

handler.command = /^(profile|perfil|me)$/i
handler.help = ['perfil']
handler.tags = ['eco']
handler.registered = true

export default handler
