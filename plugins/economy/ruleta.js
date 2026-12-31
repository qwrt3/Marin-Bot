let handler = async (m, { args, user, usedPrefix }) => {
  const color = String(args[0] || '').toLowerCase()
  const colors = {
    red: 'red',
    rojo: 'red',
    black: 'black',
    negro: 'black'
  }

  if (!colors[color]) {
    return m.reply(
      `_Elige rojo o negro para jugar._\n> Ejemplo: *${usedPrefix}ruleta rojo 100*\n> También puedes usar: *red* o *black*.`
    )
  }

  const rawAmount = String(args[1] || '').trim()
  if (!/^\d+$/.test(rawAmount)) {
    return m.reply(`_Indica cuánto quieres apostar._\n> Ejemplo: *${usedPrefix}ruleta rojo 100*`)
  }

  const wager = Number(rawAmount)
  if (!Number.isSafeInteger(wager) || wager < 10) {
    return m.reply('_La apuesta mínima es de 10 yenes._')
  }

  const balance = Math.max(0, Number(user.coins) || 0)
  if (balance < wager) {
    return m.reply(`_No tienes suficientes yenes. Tu saldo es de *${balance.toLocaleString('es-PA')}*._`)
  }

  const result = Math.floor(Math.random() * 100)
  const resultColor = result < 48 ? 'red' : result < 96 ? 'black' : 'green'
  const won = colors[color] === resultColor
  const label = resultColor === 'red' ? 'rojo' : resultColor === 'black' ? 'negro' : 'verde'

  user.coins = balance + (won ? wager : -wager)

  return m.reply(
    `🎡 *「 RULETA 」*\n\n` +
    `Resultado: *${label.toUpperCase()}* (${result})\n` +
    (won
      ? `¡Ganaste *${wager.toLocaleString('es-PA')} yenes*!`
      : `Perdiste *${wager.toLocaleString('es-PA')} yenes*.`) +
    `\n\n> Saldo actual: *${user.coins.toLocaleString('es-PA')} yenes*`
  )
}

handler.command = ['roulette', 'rt', 'ruleta']
handler.help = ['ruleta <rojo/negro> <cantidad>']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0

handler.desc = 'Apuesta yenes al rojo o negro en la ruleta.'

export default handler
