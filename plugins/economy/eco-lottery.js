import { cuentaDe } from '../../lib/database.js'
import { tag } from '../../lib/simple.js'

const formato = cantidad => Math.max(0, Number(cantidad) || 0).toLocaleString('es-PA')

let handler = async (m, { args, user, chat, usedPrefix, isAdmin, isOwner }) => {
  if (!m.isGroup) return m.reply('_La lotería solo está disponible en grupos._')

  chat.lottery ||= { pot: 0, tickets: [] }
  const lottery = chat.lottery
  if (!Array.isArray(lottery.tickets)) lottery.tickets = []
  lottery.pot = Math.max(0, Number(lottery.pot) || 0)

  const action = String(args[0] || '').toLowerCase()

  if (['sortear', 'draw'].includes(action)) {
    if (!isAdmin && !isOwner) return m.reply('_Solo los administradores pueden sortear la lotería._')
    if (lottery.tickets.length < 2 || lottery.pot <= 0) {
      return m.reply('_Se necesitan al menos dos boletos para realizar el sorteo._')
    }

    const totalWeight = lottery.tickets.reduce((sum, ticket) => {
      const amount = Number(ticket.amount)
      return sum + (Number.isFinite(amount) && amount > 0 ? amount : 0)
    }, 0)

    if (!totalWeight) return m.reply('_No hay boletos válidos para sortear._')

    let selection = Math.random() * totalWeight
    let winner = lottery.tickets[lottery.tickets.length - 1]

    for (const ticket of lottery.tickets) {
      selection -= Number(ticket.amount) || 0
      if (selection < 0) {
        winner = ticket
        break
      }
    }

    const winnerUser = cuentaDe(winner.userId)
    const winnerName = winnerUser?.name || global.db.data.nombres?.[winner.userId] || 'Usuario'
    const prize = lottery.pot

    winnerUser.coins = (Number(winnerUser.coins) || 0) + prize
    chat.lottery = { pot: 0, tickets: [] }

    return m.reply(
      `🎉 ¡* ${winnerName} * ganó la lotería!\n\n` +
      `🏆 Premio: *${formato(prize)} monedas*\n` +
      `🎟️ Boletos participantes: *${lottery.tickets.length}*`,
      { mentions: [winner.userId] }
    )
  }

  if (action) {
    if (!/^\\d+$/.test(action)) {
      return m.reply(`_Indica cuánto quieres apostar._\n> Ejemplo: *${usedPrefix}loteria 100*`)
    }

    const amount = Number(action)
    if (!Number.isSafeInteger(amount) || amount < 10) {
      return m.reply(`_El boleto cuesta como mínimo 10 monedas._\n> Ejemplo: *${usedPrefix}loteria 100*`)
    }

    if (lottery.tickets.length >= 1000) {
      return m.reply('_Este sorteo alcanzó el límite de 1000 boletos._')
    }

    if ((Number(user.coins) || 0) < amount) {
      return m.reply(`_No tienes suficientes monedas. Tu saldo es de *${formato(user.coins)}*._`)
    }

    user.coins -= amount
    lottery.pot += amount
    lottery.tickets.push({ userId: m.sender, amount })

    return m.reply(
      `🎟️ Boleto comprado correctamente.\n\n` +
      `Aportaste: *${formato(amount)} monedas*\n` +
      `🏆 Bote actual: *${formato(lottery.pot)} monedas*\n` +
      `🎟️ Tus boletos cuentan como participaciones para el sorteo.`
    )
  }

  return m.reply(
    `🎟️ *「 LOTERÍA DEL GRUPO 」*\n\n` +
    `Boletos vendidos: *${lottery.tickets.length}*\n` +
    `Premio acumulado: *${formato(lottery.pot)} monedas*\n\n` +
    `> Comprar boleto: *${usedPrefix}loteria 100*\n` +
    `> Sortear (admin): *${usedPrefix}loteria sortear*`
  )
}

handler.command = ['lottery', 'loteria']
handler.help = ['loteria', 'loteria <cantidad>', 'loteria sortear']
handler.tags = ['eco']
handler.group = true
handler.registered = true
handler.exp = 0

export default handler
