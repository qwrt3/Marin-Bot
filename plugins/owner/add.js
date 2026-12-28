import { getTarget, tag } from '../../lib/simple.js'
import { initUser } from '../../lib/database.js'
import { addExp, getNeedExp } from '../../lib/level.js'

const tipos = {
  monedas: { campo: 'coins', nombre: 'monedas', emoji: '🪙' },
  diamantes: { campo: 'diamonds', nombre: 'diamantes', emoji: '💎' },
  xp: { campo: 'exp', nombre: 'XP', emoji: '✨' }
}

const operaciones = {
  addmonedas: ['monedas', true], addcoins: ['monedas', true], darmonedas: ['monedas', true],
  adddiamantes: ['diamantes', true], adddiamonds: ['diamantes', true], dardiamantes: ['diamantes', true],
  addxp: ['xp', true], addexp: ['xp', true], darxp: ['xp', true],
  quitarmonedas: ['monedas', false], removecoins: ['monedas', false], delmonedas: ['monedas', false],
  quitardiamantes: ['diamantes', false], removediamonds: ['diamantes', false], deldiamantes: ['diamantes', false],
  quitarxp: ['xp', false], removexp: ['xp', false], delxp: ['xp', false],
  add1: ['monedas', true], add2: ['diamantes', true], add3: ['xp', true],
  remove1: ['monedas', false], remove2: ['diamantes', false], remove3: ['xp', false]
}

async function enviarImagenXP(conn, m, jid, user, texto, nivelAntes) {
  const ejemplo = 'https://marin-api.cc.cd/templates/example.jpg'
  let avatar = ejemplo
  try { avatar = await conn.profilePictureUrl(jid, 'image') || ejemplo } catch {}

  const payload = {
    username: user.name || jid.split('@')[0],
    avatar,
    background: ejemplo,
    currentLevel: nivelAntes,
    nextLevel: user.level
  }

  for (const data of [payload, { ...payload, avatar: ejemplo }]) {
    try {
      const response = await fetch('https://marin-api.cc.cd/api/generate/canvafy/levelup?apiKey=marin-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'image/png' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(20_000)
      })
      if (!response.ok) throw new Error('Marin API HTTP ' + response.status)
      const image = Buffer.from(await response.arrayBuffer())
      if (image.length < 8 || image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
        throw new Error('Respuesta PNG inválida')
      }
      await conn.sendMessage(m.chat, { image, caption: texto }, { quoted: m, mentions: [jid] })
      return true
    } catch (error) {
      console.error('❌ Imagen add3:', error.message)
    }
  }

  for (const url of [avatar, ejemplo]) {
    try {
      await conn.sendMessage(m.chat, { image: { url }, caption: texto }, { quoted: m, mentions: [jid] })
      return true
    } catch (error) {
      console.error('❌ Respaldo imagen add3:', error.message)
    }
  }
  return false
}

let handler = async (m, { args, usedPrefix, command, chat, conn }) => {
  const p = usedPrefix

  if (command === 'add' || command === 'remove') {
    const [cmd, verbo] = command === 'add' ? ['add', 'agregar'] : ['remove', 'quitar']
    return m.reply([
      `- _Usa *${p}${cmd}1 <cantidad> [@usuario]* para ${verbo} monedas._ 🪙`,
      `- _Usa *${p}${cmd}2 <cantidad> [@usuario]* para ${verbo} diamantes._ 💎`,
      `- _Usa *${p}${cmd}3 <cantidad> [@usuario]* para ${verbo} XP._ ✨`
    ].join('\n'))
  }

  const [nombreTipo, sumar] = operaciones[command]
  const tipo = tipos[nombreTipo]
  const cantidad = Number(args.find(a => !a.startsWith('@')))

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    await m.reply(`- _Usa *${usedPrefix + command} <cantidad> [@usuario]*._\n- _Sin mención es para ti._`)
    return false
  }

  const jid = m.pn(getTarget(m, '')) || m.sender
  const user = initUser(jid, m.chat)
  const quien = jid === m.sender ? 'Tu saldo' : `Saldo de *${tag(jid)}*`

  if (nombreTipo === 'xp') {
    let lineas
    let resultadoNivel = null
    let nivelAntes = user.level
    if (sumar && !chat.autolevelup) {
      user.exp += cantidad
      lineas = [`- _Se agregaron *${cantidad}* XP._ ✨`]
      if (user.exp >= getNeedExp(user.level)) lineas.push(`- _El autolevelup está desactivado, usa *${p}levelup* para subir de nivel._ ⚡`)
    } else if (sumar) {
      nivelAntes = user.level
      const subio = addExp(user, cantidad)
      resultadoNivel = subio
      lineas = [`- _Se agregaron *${cantidad}* XP._ ✨`]
      if (subio) {
        lineas.push(`- _Subió del nivel *${nivelAntes}* al *${user.level}*._ 🔥`)
        lineas.push(`- _Premio por subir: *${subio.monedas}* monedas y *${subio.diamantes}* diamantes._ 🎁`)
        if (subio.role) lineas.push(`- _Nuevo rol: *${subio.role}*._ 🏷️`)
      }
    } else {
      const quitado = Math.min(cantidad, user.exp)
      user.exp -= quitado
      lineas = [`- _Se quitaron *${quitado}* XP._ ✨`]
      if (quitado < cantidad) lineas.push('- _No se baja de nivel: solo se quita la XP del nivel actual._')
    }
    lineas.push(`- _${quien}: nivel *${user.level}*, *${user.exp}/${getNeedExp(user.level)}* XP._`)
    const texto = lineas.join('\n')
    if (sumar && resultadoNivel) {
      return enviarImagenXP(conn, m, jid, user, texto, nivelAntes)
    }
    return m.reply(texto, { mentions: [jid] })
  }

  const antes = user[tipo.campo]
  user[tipo.campo] = sumar ? antes + cantidad : Math.max(0, antes - cantidad)
  const cambio = Math.abs(user[tipo.campo] - antes)

  return m.reply(
    `- _Se ${sumar ? 'agregaron' : 'quitaron'} *${cambio}* ${tipo.nombre}._ ${tipo.emoji}\n- _${quien}: *${user[tipo.campo]}* ${tipo.nombre}._`,
    { mentions: [jid] }
  )
}

handler.command = [...Object.keys(operaciones), 'add', 'remove']
handler.owner = true
handler.allowPrivate = true
handler.exp = 0

handler.help = ["add","remove","addmonedas","adddiamantes","addxp","quitarmonedas","quitardiamantes","quitarxp"]
handler.tags = ["owner"]

export default handler
