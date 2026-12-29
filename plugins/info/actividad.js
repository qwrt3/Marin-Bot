import { normalizeJid } from '../../lib/helpers/jid.js'

let handler = async (m, { args, participants = [] }) => {
  const modo = (args[0] || '').toLowerCase()
  const globalMode = modo === 'global'

  if (!globalMode && !m.isGroup)
    return m.reply('Utiliza .actividad global en privado.')

  const ahora = Date.now()
  const duracion = modo === 'hoy' ? 86400000
    : modo === 'semana' ? 604800000
      : modo === 'mes' ? 2592000000
        : 604800000
  const desde = ahora - duracion
  const cutoffDay = new Date(desde).toLocaleDateString('en-CA', {
    timeZone: 'America/Bogota'
  })

  const groupJids = !globalMode
    ? new Set(participants.flatMap(p =>
        [p.phoneNumber, p.id, p.jid].map(normalizeJid).filter(Boolean)
      ))
    : null

  let mensajes = 0
  let comandos = 0
  const usuarios = new Set()
  const ranking = []

  for (const [jid, user] of Object.entries(global.db.data.users || {})) {
    const normalized = normalizeJid(jid) || jid
    if (groupJids && !groupJids.has(normalized)) continue

    let userMsgs = 0
    let userCmds = 0
    for (const [date, day] of Object.entries(user.stats || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < cutoffDay) continue
      userMsgs += Number(day.msgs) || 0
      userCmds += Number(day.cmds) || 0
    }

    if (!userMsgs && !userCmds) continue
    mensajes += userMsgs
    comandos += userCmds
    usuarios.add(normalized)
    ranking.push({
      jid: normalized,
      name: user.name || global.db.data.nombres?.[jid] || jid.split('@')[0],
      msgs: userMsgs
    })
  }

  const chats = global.db.data.chats || {}
  const grupos = globalMode
    ? Object.keys(chats).filter(id => id.endsWith('@g.us')).length
    : 1

  // La hora pico se calcula con los eventos horarios disponibles.
  // Los totales y el ranking usan la misma fuente que .count y .topcount.
  const porHora = Array(24).fill(0)
  const chatsARevisar = globalMode
    ? Object.entries(chats).filter(([id]) => id.endsWith('@g.us'))
    : [[m.chat, chats[m.chat] || {}]]

  for (const [, chat] of chatsARevisar) {
    for (const data of Object.values(chat.activityStats || {})) {
      for (const evento of data.events || []) {
        const time = Number(evento.time)
        if (Number.isFinite(time) && time >= desde && time <= ahora)
          porHora[new Date(time).getHours()]++
      }
    }
  }

  if (!mensajes && !comandos)
    return m.reply('📊 Todavía no hay actividad registrada en este período.\\nLos datos se cuentan desde las estadísticas de .count y .topcount.')

  ranking.sort((a, b) => b.msgs - a.msgs || a.name.localeCompare(b.name))
  const top = ranking.filter(user => user.msgs > 0).slice(0, 5)
  const horaMax = Math.max(...porHora)
  const horaPico = porHora.indexOf(horaMax)
  const formatoHora = hora => `${String(hora).padStart(2, '0')}:00`

  let texto = `╭━━〔 📊 ACTIVIDAD 〕━━╮\\n`
  texto += `┃ 🌎 ${globalMode ? 'Global' : 'Grupo'}\\n`
  texto += `┣━━━━━━━━━━━━━━━━━━\\n`
  texto += `┃ 💬 Mensajes: ${mensajes}\\n`
  texto += `┃ ⚡ Comandos: ${comandos}\\n`
  texto += `┃ 👥 Usuarios activos: ${usuarios.size}\\n`
  texto += `┃ 🏘️ Grupos: ${grupos}\\n`
  texto += `┃\\n┃ 🏆 TOP ACTIVIDAD\\n`

  top.forEach((user, i) => {
    texto += `┃ ${i + 1}. ${user.name}\\n`
    texto += `┃    💬 ${user.msgs} mensajes\\n`
  })

  texto += `┃\\n┣━━━━━━━━━━━━━━━━━━\\n`
  texto += `┃ 🔥 Hora más activa: ${horaMax ? formatoHora(horaPico) : 'Sin datos'}\\n`
  texto += `╰━━━━━━━━━━━━━━━━━━╯`

  await m.reply(texto)
}

handler.command = ['actividad']
handler.owner = true
handler.help = ['actividad [hoy|semana|mes]', 'actividad global']
handler.tags = ['main']

export default handler