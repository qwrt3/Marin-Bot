import { economia } from '../../lib/economia.js'
import { caja, conImagen } from '../../lib/helpers/caja.js'

const cfg = economia.banco

let handler = async (m, { conn, user, args, usedPrefix, command }) => {
  if (command === 'bank' || command === 'banco') {
    const total = user.dinero + user.bank
    return conImagen(conn, m, 'bank.jpg', `- _*Saldo en el banco:* ¥${user.bank} yenes._ 🏦\n- _*Dinero total:* ¥${total} yenes._ 🪙\n\n_Usa *${usedPrefix}guardar <cantidad>* para guardar yenes._ 🪙\n_Usa *${usedPrefix}retirar <cantidad>* para retirar yenes._ 💸\n_Lo que está en el banco no te lo pueden robar._ 🔒`)
  }

  const cantidad = Number(args[0])

  if (command === 'bankg' || command === 'guardar') {
    if (!Number.isInteger(cantidad) || cantidad <= 0) return m.reply('_Ingresa una cantidad válida para guardar._')

    const minGuardar = cfg.minimo
    if (cantidad < minGuardar) {
      return m.reply(`_El monto mínimo para guardar dinero en el banco es de *${minGuardar}* yenes._`)
    }

    const comision = Math.ceil(cantidad * cfg.comision)
    const totalDescontar = cantidad + comision

    if (user.dinero < totalDescontar) {
      return m.reply(`_No tienes suficientes yenes. Necesitas *${totalDescontar}* (incluyendo la comisión de *${comision}*)._`)
    }

    user.dinero -= totalDescontar
    user.bank += cantidad

    const texto = caja(' 🏦 *「 BANCO 」* 🏦', [
      ` _Guardaste: *${cantidad}* yenes._ 🪙`,
      ` _En el banco: *${user.bank}* yenes._ 🏦`,
      ` _En mano: *${user.dinero}* yenes._ 💰`
    ])
    return m.reply(`${texto}\n- _Comisión del bot: *${comision}* yenes._ 🤖`)
  }

  if (!Number.isInteger(cantidad) || cantidad <= 0) return m.reply('_Ingresa una cantidad válida para retirar._')

  if (user.bank < cantidad) {
    return m.reply(`_No tienes suficientes yenes en el banco. Tu saldo en el banco es de: *${user.bank}* yenes._`)
  }

  user.dinero += cantidad
  user.bank -= cantidad

  return m.reply(`- _Retiraste *${cantidad}* yenes del banco._ 🏦\n- _*Dinero en el banco:* ${user.bank} yenes._ 🪙\n- _*Tu saldo actual:* ${user.dinero} yenes._ 💰`)
}

handler.command = ['bank', 'banco', 'bankg', 'guardar', 'bankr', 'retirar']
handler.help = ['banco']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0

handler.desc = 'Consulta tus ahorros y administra los yenes guardados en el banco.'

export default handler