import { hms } from '../../lib/simple.js'
import { economia, azar } from '../../lib/economia.js'
import { conImagen } from '../../lib/helpers/caja.js'

const cfg = economia.daily

let handler = async (m, { conn, user }) => {
  const recompensa = azar(cfg.monedas)
  const xpRecompensa = azar(cfg.exp)

  user.coins += recompensa
  user.exp += xpRecompensa

  return conImagen(conn, m, 'daily.jpg', `
- _Reclamaste tu recompensa diaria, obtienes:_\n
- _*${recompensa}* yenes._ ¥
- _*${xpRecompensa}* XP._ ✨`.trim())
}

handler.command = ['daily', 'diario', 'reclamar', 'recompensa']
handler.help = ['reclamar']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0
handler.cooldown = {
  key: 'lastDaily',
  time: cfg.espera,
  message: ms => {
    const { h, m, s } = hms(ms)
    return `_Ya reclamaste tu recompensa diaria._ ⏰\n_Puedes volver a reclamarla en ${h}h ${m}m ${s}s._`
  }
}

handler.desc = 'Reclama tu recompensa diaria de yenes.'

export default handler
