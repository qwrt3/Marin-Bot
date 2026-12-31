import { getTarget, tag } from '../../lib/simple.js'
import { cuentaDe, initChat, parejasDe } from '../../lib/database.js'

const tiempoPropuesta = 10 * 60 * 1000

let handler = async (m, { conn, text, command, usedPrefix }) => {
  if (!m.isGroup) return m.reply(global.messages.group)

  const users = global.db.data.users
  const chat = initChat(m.chat)
  chat.propuestasPareja ||= {}

  const sender = m.pn(m.sender)
  const user = cuentaDe(sender)
  if (!user?.registered) return m.reply(global.messages.registered)

  const parejas = parejasDe(m)
  const parejaActual = parejas[sender]

  if (command === 'pareja') {
    const target = m.pn(getTarget(m, text))
    if (!target) {
      if (parejaActual) {
        return m.reply(`_Tu pareja es ${tag(parejaActual)}._ 💕`, { mentions: [parejaActual] })
      }
      return m.reply(`_Etiqueta a alguien para pedirle que sea tu pareja._\n_Ejemplo: *${usedPrefix}pareja @usuario*_`)
    }

    if (target === sender) return m.reply('_No puedes ser tu propia pareja._')
    const miembros = new Set((m.participants || []).flatMap(p => [p.id, p.jid, p.phoneNumber]).filter(Boolean).map(j => m.pn(j)))
    if (!miembros.has(target)) return m.reply('_Esa persona no está en este grupo._')

    const targetUser = cuentaDe(target)
    if (!targetUser?.registered) return m.reply('_Esa persona debe registrarse primero._')
    if (parejaActual || user.marry) return m.reply('_Ya tienes una pareja. Primero termina tu relación actual._')
    if (targetUser.marry || parejas[target]) return m.reply('_Esa persona ya tiene pareja._')

    const pendiente = chat.propuestasPareja[target]
    if (pendiente && Date.now() - pendiente.at < tiempoPropuesta) {
      return m.reply('_Esa persona ya tiene una propuesta pendiente._')
    }

    chat.propuestasPareja[target] = { from: sender, at: Date.now() }
    return conn.sendMessage(m.chat, {
      text: `💕 ¡Propuesta de pareja!\n\n${tag(sender)} quiere ser pareja de ${tag(target)}.\n\n` +
        `Para aceptar: *${usedPrefix}aceptarpareja*\nPara rechazar: *${usedPrefix}rechazarpareja*\n\n` +
        '_La propuesta vence en 10 minutos._',
      mentions: [sender, target]
    }, { quoted: m })
  }

  if (command === 'aceptarpareja' || command === 'rechazarpareja') {
    const propuesta = chat.propuestasPareja[sender]
    if (!propuesta) return m.reply('_No tienes ninguna propuesta de pareja pendiente._')
    if (Date.now() - propuesta.at >= tiempoPropuesta) {
      delete chat.propuestasPareja[sender]
      return m.reply('_La propuesta ya venció. Pide otra._')
    }

    const otro = propuesta.from
    const otroUser = cuentaDe(otro)
    if (!otroUser?.registered || !user.registered) {
      delete chat.propuestasPareja[sender]
      return m.reply('_La propuesta ya no es válida._')
    }

    if (command === 'rechazarpareja') {
      delete chat.propuestasPareja[sender]
      return conn.sendMessage(m.chat, {
        text: `_${tag(sender)} rechazó la propuesta de ${tag(otro)}._`,
        mentions: [sender, otro]
      }, { quoted: m })
    }

    if (user.marry || otroUser.marry || parejas[sender] || parejas[otro]) {
      delete chat.propuestasPareja[sender]
      return m.reply('_Uno de los dos ya tiene pareja. La propuesta fue cancelada._')
    }

    user.marry = otro
    otroUser.marry = sender
    parejas[sender] = otro
    parejas[otro] = sender
    delete chat.propuestasPareja[sender]

    return conn.sendMessage(m.chat, {
      text: `💕 ¡Ahora son pareja!\n\n${tag(sender)} + ${tag(otro)}\n\n_¡Felicidades!_`,
      mentions: [sender, otro]
    }, { quoted: m })
  }

  if (command === 'divorcio') {
    if (!parejaActual && !user.marry) return m.reply('_No tienes pareja actualmente._')
    const otro = parejaActual || user.marry
    user.marry = null
    if (users[otro]) users[otro].marry = null
    delete parejas[sender]
    delete parejas[otro]
    for (const [destino, propuesta] of Object.entries(chat.propuestasPareja)) {
      if (destino === sender || destino === otro || propuesta.from === sender || propuesta.from === otro) {
        delete chat.propuestasPareja[destino]
      }
    }
    return conn.sendMessage(m.chat, {
      text: `💔 ${tag(sender)} terminó su relación con ${tag(otro)}.`,
      mentions: [sender, otro]
    }, { quoted: m })
  }
}

handler.command = /^(pareja|aceptarpareja|rechazarpareja|divorcio)$/i
handler.help = ['pareja @usuario', 'aceptarpareja', 'rechazarpareja', 'divorcio']
handler.tags = ['eco']
handler.registered = true

handler.desc = 'Administra solicitudes de pareja, acepta propuestas o termina una relación.'

export default handler
