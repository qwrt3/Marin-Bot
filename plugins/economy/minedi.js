import { hms } from '../../lib/simple.js'
import { economia, azar } from '../../lib/economia.js'

const cfg = economia.mine3

let handler = async (m, { user }) => {
  const minedYen = azar(cfg.monedas)

  user.coins += minedYen

  return m.reply(`_Minaste y encontraste *${minedYen} yenes*._ ¥`)
}

handler.command = ['mine3', 'minar3', 'minedi']
handler.help = ['diamantes']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0
handler.cooldown = {
  key: 'lastMine3',
  time: cfg.espera,
  message: ms => {
    const { h, m, s } = hms(ms)
    return `_¡Acabaste de minar!_ ⛏️\n_Puedes volver a minar yenes en ${h}h ${m}m y ${s}s._ ⏰`
  }
}

export default handler
