import { getTarget, tag } from '../../lib/simple.js'
import { cuentaDe } from '../../lib/database.js'

const CHALLENGE_TTL = 5 * 60 * 1000
const pendingDuels = globalThis.__marinEconomyDuels ||= []

const formato = cantidad => Math.max(0, Number(cantidad) || 0).toLocaleString('es-PA')

let handler = async (m, { args, user, usedPrefix }) => {
  if (!m.isGroup) return m.reply('_Los duelos solo están disponibles en grupos._')

  const now = Date.now()
  for (let i = pendingDuels.length - 1; i >= 0; i--) {
    if (pendingDuels[i].expiresAt <= now) pendingDuels.splice(i, 1)
  }

  if (!args.length) {
    const index = pendingDuels.findIndex(duel =>
      duel.groupId === m.chat && duel.toId === m.sender
    )
    if (index < 0) return m.reply('_No tienes ningún reto pendiente para aceptar._')

    const duel = pendingDuels[index]
    const challenger = cuentaDe(duel.fromId)
    const opponent = cuentaDe(m.sender)

    if (!challenger?.registered || !opponent?.registered) {
      pendingDuels.splice(index, 1)
      return m.reply('_El reto fue cancelado porque uno de los participantes ya no está registrado._')
    }

    if ((Number(opponent.coins) || 0) < duel.amount) {
      pendingDuels.splice(index, 1)
      return m.reply(`_No tienes las *${formato(duel.amount)} yenes* necesarias; el reto fue cancelado._`)
    }

    if ((Number(challenger.coins) || 0) < duel.amount) {
      pendingDuels.splice(index, 1)
      return m.reply(`_${tag(duel.fromId)} ya no tiene las yenes necesarias; el reto fue cancelado._`, {
        mentions: [duel.fromId]
      })
    }

    pendingDuels.splice(index, 1)

    const challengerRoll = Math.floor(Math.random() * 6) + 1
    const opponentRoll = Math.floor(Math.random() * 6) + 1

    if (challengerRoll === opponentRoll) {
      return m.reply(
        `🎲 *「 DUELO DE DADOS 」*\n\n` +
        `@${duel.fromId.split('@')[0]} lanzó: *${challengerRoll}*\n` +
        `@${m.sender.split('@')[0]} lanzó: *${opponentRoll}*\n\n` +
        '_¡Empate! Nadie gana ni pierde yenes._',
        { mentions: [duel.fromId, m.sender] }
      )
    }

    const challengerWins = challengerRoll > opponentRoll
    const winnerId = challengerWins ? duel.fromId : m.sender
    const loserId = challengerWins ? m.sender : duel.fromId
    const winner = cuentaDe(winnerId)
    const loser = cuentaDe(loserId)

    loser.coins = Math.max(0, Number(loser.coins) || 0) - duel.amount
    winner.coins = (Number(winner.coins) || 0) + duel.amount

    return m.reply(
      `🎲 *「 DUELO DE DADOS 」*\n\n` +
      `@${duel.fromId.split('@')[0]} lanzó: *${challengerRoll}*\n` +
      `@${m.sender.split('@')[0]} lanzó: *${opponentRoll}*\n\n` +
      `🏆 Ganador: *@${winnerId.split('@')[0]}*\n` +
      `Premio: *${formato(duel.amount)} yenes*.`,
      { mentions: [duel.fromId, m.sender, winnerId] }
    )
  }

  const target = m.pn(getTarget(m, ''))
  if (!target) {
    return m.reply(`_Menciona o responde al usuario que quieres retar._\n> Ejemplo: *${usedPrefix}duelo @usuario 100*`)
  }

  if (target === m.sender) return m.reply('_No puedes retarte a ti mismo._')

  const challenger = cuentaDe(m.sender)
  const opponent = cuentaDe(target)

  if (!challenger?.registered) return m.reply('_Debes estar registrado para retar a alguien._')
  if (!opponent?.registered) {
    return m.reply(`_ ${tag(target)} no está registrado._`.replace('_ ', '_'), {
      mentions: [target]
    })
  }

  const rawAmount = String(args[1] || '').trim()
  if (!/^\\d+$/.test(rawAmount)) {
    return m.reply(`_Indica una apuesta válida._\n> Ejemplo: *${usedPrefix}duelo @usuario 100*`)
  }

  const amount = Number(rawAmount)
  if (!Number.isSafeInteger(amount) || amount < 10) {
    return m.reply('_La apuesta mínima es de 10 yenes._')
  }

  if ((Number(challenger.coins) || 0) < amount) {
    return m.reply(`_No tienes suficientes yenes. Tu saldo es de *${formato(challenger.coins)}*._`)
  }

  if ((Number(opponent.coins) || 0) < amount) {
    return m.reply(`_${tag(target)} no tiene suficientes yenes para cubrir la apuesta._`, {
      mentions: [target]
    })
  }

  const existing = pendingDuels.find(duel =>
    duel.groupId === m.chat && duel.fromId === m.sender
  )
  if (existing) {
    return m.reply('_Ya tienes un reto pendiente. Espera a que lo acepten o expire._')
  }

  pendingDuels.push({
    groupId: m.chat,
    fromId: m.sender,
    toId: target,
    amount,
    expiresAt: now + CHALLENGE_TTL
  })

  return m.reply(
    `🎲 *「 RETO DE DADOS 」*\n\n` +
    `@${m.sender.split('@')[0]} retó a @${target.split('@')[0]} por *${formato(amount)} yenes*.\n\n` +
    `> Para aceptar, @${target.split('@')[0]} debe escribir *${usedPrefix}duelo* en los próximos 5 minutos.`,
    { mentions: [m.sender, target] }
  )
}

handler.command = ['duel', 'duelo']
handler.help = ['duelo @usuario <cantidad>', 'duelo']
handler.tags = ['eco']
handler.group = true
handler.registered = true
handler.exp = 0

handler.desc = 'Reta a otro usuario a un duelo con una apuesta de yenes.'

export default handler
