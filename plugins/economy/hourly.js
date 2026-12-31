import { hms } from '../../lib/simple.js'
import { economia, azar } from '../../lib/economia.js'
import { conImagen } from '../../lib/helpers/caja.js'

const cfg = economia.hourly

let handler = async (m, { conn, user }) => {
  const recompensa = azar(cfg.monedas)
  const xpRecompensa = azar(cfg.exp)

  user.coins += recompensa
  user.exp += xpRecompensa

  const lineas = [
    '- _Reclamaste tu recompensa de la hora, obtienes:_\n',
    `- _*${recompensa}* yenes._ ¥`,
    `- _*${xpRecompensa}* XP._ ✨`
  ]
  return conImagen(conn, m, 'hourly.jpg', lineas.join('\n'))
}

handler.command = ['hourly', 'horario', 'hora']
handler.help = ['hora']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0
handler.cooldown = {
  key: 'lastHourly',
  time: cfg.espera,
  message: ms => {
    const { m, s } = hms(ms)
    return `_Ya reclamaste tu recompensa de la hora._ ⏰\n_Puedes volver a reclamarla en ${m}m ${s}s._`
  }
}

handler.desc = 'Reclama tu recompensa de yenes por hora.'

export default handler
