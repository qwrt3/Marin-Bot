let handler = async (m, { args, user, usedPrefix }) => {
  const rawAmount = String(args[0] || '').trim()
  if (!/^\d+$/.test(rawAmount)) {
    return m.reply(`_Indica cuánto quieres apostar._\n> Ejemplo: *${usedPrefix}coinflip 100 cara*`)
  }

  const wager = Number(rawAmount)
  if (!Number.isSafeInteger(wager) || wager < 10) {
    return m.reply('_La apuesta mínima es de 10 monedas._')
  }

  const choice = String(args[1] || '').toLowerCase()
  if (!['cara', 'cruz'].includes(choice)) {
    return m.reply(`_Elige cara o cruz._\n> Ejemplo: *${usedPrefix}coinflip 100 cara*`)
  }

  const balance = Math.max(0, Number(user.coins) || 0)
  if (balance < wager) {
    return m.reply(`_No tienes suficientes monedas. Tu saldo es de *${balance.toLocaleString('es-PA')}*._`)
  }

  const result = Math.random() < 0.5 ? 'cara' : 'cruz'
  const won = result === choice

  user.coins = balance + (won ? wager : -wager)

  return m.reply(
    `🪙 *「 CARA O CRUZ 」*\n\n` +
    `Salió: *${result.toUpperCase()}*\n` +
    (won
      ? `¡Ganaste *${wager.toLocaleString('es-PA')} monedas*!`
      : `Perdiste *${wager.toLocaleString('es-PA')} monedas*. ¡Suerte en la próxima!`) +
    `\n\n> Saldo actual: *${user.coins.toLocaleString('es-PA')} monedas*`
  )
}

handler.command = ['coinflip', 'flip', 'cf']
handler.help = ['coinflip <cantidad> <cara/cruz>']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0

export default handler
