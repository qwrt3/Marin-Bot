import { initUser } from '../../lib/database.js'

const formato = cantidad => Math.max(0, Number(cantidad) || 0).toLocaleString('es-PA')

let handler = async (m, { args, chat, usedPrefix, isAdmin, isOwner }) => {
  if (!m.isGroup) return m.reply('_La lotería solo está disponible en grupos._')

  // Obtener siempre la cuenta real del participante, incluso si aún no estaba inicializada.
  const account = initUser(m.sender)

  chat.lottery ||= { pot: 0, tickets: [] }
  const lottery = chat.lottery
  if (!Array.isArray(lottery.tickets)) lottery.tickets = []
  lottery.pot = Math.max(0, Number(lottery.pot) || 0)

  const action = String(args[0] || '').trim().toLowerCase()

  if (['sortear', 'draw'].includes(action)) {
    if (!isAdmin && !isOwner) return m.reply('_Solo los administradores pueden sortear la lotería._')
    if (lottery.tickets.length < 2 || lottery.pot <= 0) {
      return m.reply('_Se necesitan al menos dos boletos para realizar el sorteo._')
    }

    const validTickets = lottery.tickets.filter(ticket =>
      ticket?.userId && Number.isSafeInteger(Number(ticket.amount)) && Number(ticket.amount) > 0
    )
    const totalWeight = validTickets.reduce((sum, ticket) => sum + Number(ticket.amount), 0)

    if (!validTickets.length || !totalWeight) {
      return m.reply('_No hay boletos válidos para sortear._')
    }

    let selection = Math.random() * totalWeight
    let winner = validTickets[validTickets.length - 1]

    for (const ticket of validTickets) {
      selection -= Number(ticket.amount)
      if (selection < 0) {
        winner = ticket
        break
      }
    }

    const winnerUser = initUser(winner.userId)
    const winnerName = winnerUser.name || global.db.data.nombres?.[winner.userId] || 'Usuario'
    const prize = lottery.pot
    const ticketCount = validTickets.length

    winnerUser.coins = (Number(winnerUser.coins) || 0) + prize
    chat.lottery = { pot: 0, tickets: [] }

    return m.reply(
      `🎉 ¡*${winnerName}* ganó la lotería!\n\n` +
      `🏆 Premio: *${formato(prize)} yenes*\n` +
      `🎟️ Boletos participantes: *${ticketCount}*`,
      { mentions: [winner.userId] }
    )
  }

  if (action) {
    if (!/^\d+$/.test(action)) {
      return m.reply(`_Indica cuánto quieres apostar._\n> Ejemplo: *${usedPrefix}loteria 100*`)
    }

    const amount = Number(action)
    if (!Number.isSafeInteger(amount) || amount < 10) {
      return m.reply(`_El boleto cuesta como mínimo 10 yenes._\n> Ejemplo: *${usedPrefix}loteria 100*`)
    }

    if (lottery.tickets.length >= 1000) {
      return m.reply('_Este sorteo alcanzó el límite de 1000 boletos._')
    }

    const balance = Math.max(0, Number(account.coins) || 0)
    if (balance < amount) {
      return m.reply(`_No tienes suficientes yenes. Tu saldo es de *${formato(balance)}*._\n> Consigue yenes con los comandos de economía y vuelve a intentarlo.`)
    }

    account.coins = balance - amount
    lottery.pot += amount
    lottery.tickets.push({ userId: m.sender, amount })

    return m.reply(
      `🎟️ Boleto comprado correctamente.\n\n` +
      `Aportaste: *${formato(amount)} yenes*\n` +
      `🏆 Bote actual: *${formato(lottery.pot)} yenes*\n` +
      `🎟️ Tus boletos cuentan como participaciones para el sorteo.`
    )
  }

  return m.reply(
    `🎟️ *「 LOTERÍA DEL GRUPO 」*\n\n` +
    `Boletos vendidos: *${lottery.tickets.length}*\n` +
    `Premio acumulado: *${formato(lottery.pot)} yenes*\n\n` +
    `> Comprar boleto: *${usedPrefix}loteria 100*\n` +
    `> Sortear (admin): *${usedPrefix}loteria sortear*`
  )
}

handler.command = ['lottery', 'loteria', 'lotería']
handler.help = ['loteria', 'loteria <cantidad>', 'loteria sortear']
handler.tags = ['eco']
handler.group = true
handler.exp = 0

handler.desc = 'Consulta la lotería, compra boletos o sortea el premio.'

export default handler
