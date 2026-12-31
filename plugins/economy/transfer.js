import { getTarget, tag } from '../../lib/simple.js'
import { cuentaDe } from '../../lib/database.js'
import { economia } from '../../lib/economia.js'
import { caja } from '../../lib/helpers/caja.js'

const cfg = economia.transferMonedas

let handler = async (m, { user, args, usedPrefix, command }) => {
  if (args[0] === undefined) {
    return m.reply(`_Usa *${usedPrefix}${command} <cantidad> @usuario* para transferir yenes._ ¥\n_Comisión: *${cfg.comision * 100}%*. Mínimo: *${cfg.minimo}* yenes._`)
  }

  const cantidad = Number(args[0])
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    return m.reply(`_Ingresa una cantidad válida para transferir._`)
  }

  if (cantidad < cfg.minimo) {
    return m.reply(`_La cantidad mínima para transferir es de *${cfg.minimo}* yenes._`)
  }

  const target = m.pn(getTarget(m, ''))
  if (!target) return m.reply('_Menciona a un usuario o responde a su mensaje para transferirle._')

  if (target === m.sender) {
    return m.reply('_No puedes transferirte yenes a ti mismo, idiota._')
  }

  const targetUser = cuentaDe(target)
  if (!targetUser || !targetUser.registered) {
    return m.reply(`_*${tag(target)}* no está registrado, no puedes transferirle._`, { mentions: [target] })
  }

  const comision = Math.ceil(cantidad * cfg.comision)
  const totalDescontar = cantidad + comision

  if (user.coins < totalDescontar) {
    return m.reply(`_No tienes suficientes yenes. Necesitas *${totalDescontar}* (incluyendo la comisión de *${comision}*)._\n_Tu saldo actual es de: *${user.coins}* yenes._`)
  }

  user.coins -= totalDescontar
  targetUser.coins += cantidad

  const texto = caja(' ✅ *「 TRANSFER  」* ✅ ', [
    ` _Enviaste: *${cantidad}* yenes._ ¥`,
    ` _Saldo de *${tag(m.sender)}*: *${user.coins}* yenes._ 💰`,
    ` _Saldo de *${tag(target)}*: *${targetUser.coins}* yenes._ 💰`
  ])

  return m.reply(`${texto}\n- _Comisión del bot: *${comision}* yenes._ 🤖`, { mentions: [m.sender, target] })
}

handler.command = ['trans', 'transferir', 'transfer', 'transfer1', 'trans1', 'transferir1']
handler.help = ['transferir']
handler.tags = ['eco']
handler.group = true
handler.registered = true
handler.exp = 0

handler.desc = 'Transfiere yenes a otro usuario.'

export default handler
