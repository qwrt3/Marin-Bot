let handler = async (m, { args }) => {
  const chats = global.db.data.chats || {}
  const modo = (args[0] || '').toLowerCase()
  const globalMode = modo === 'global'

  if (!globalMode && !m.isGroup)
    return m.reply('Utiliza .actividad global en privado.')

  const ahora = Date.now()
  const duracion = modo === 'hoy' ? 86400000
    : modo === 'semana' ? 604800000
      : modo === 'mes' ? 2592000000
        : Infinity
  const desde = duracion === Infinity ? 0 : ahora - duracion

  let mensajes = 0
  let comandos = 0
  const usuarios = new Set()
  const grupos = new Set()
  const porHora = Array(24).fill(0)
  const ranking = {}

  for (const [chatId, chat] of Object.entries(chats)) {
    if (!globalMode && chatId !== m.chat) continue

    for (const [jid, data] of Object.entries(chat.activityStats || {})) {
      for (const evento of data.events || []) {
        const time = Number(evento.time)
        if (!Number.isFinite(time) || time < desde || time > ahora) continue

        mensajes++
        usuarios.add(jid)
        grupos.add(chatId)

        const hora = new Date(time).getHours()
        porHora[hora]++
        ranking[jid] = (ranking[jid] || 0) + 1
      }
    }

    // Conserva el contador histórico de comandos que ya guardaba el bot.
    for (const data of Object.values(chat.commandStats || {})) {
      comandos += Number(data.total) || 0
    }
  }

  if (!mensajes) {
    return m.reply(
      '📊 Todavía no hay actividad registrada en este período.\\n' +
      'Los datos comenzarán a aparecer a medida que el grupo tenga mensajes.'
    )
  }

  const top = Object.entries(ranking)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)

  const horaMax = Math.max(...porHora)
  const horaPico = porHora.indexOf(horaMax)
  const formatoHora = hora => `${String(hora).padStart(2, '0')}:00`

  let texto = `╭━━〔 📊 ACTIVIDAD 〕━━╮\\n`
  texto += `┃ 🌎 ${globalMode ? 'Global' : 'Grupo'}\\n`
  texto += `┣━━━━━━━━━━━━━━━━━━\\n`
  texto += `┃ 💬 Mensajes: ${mensajes}\\n`
  texto += `┃ ⚡ Comandos: ${comandos}\\n`
  texto += `┃ 👥 Usuarios activos: ${usuarios.size}\\n`
  texto += `┃ 🏘️ Grupos: ${grupos.size}\\n`
  texto += `┃\\n┃ 🏆 TOP ACTIVIDAD\\n`

  top.forEach(([jid, total], i) => {
    const nombre = global.db.data.nombres?.[jid] || jid.split('@')[0]
    texto += `┃ ${i + 1}. ${nombre}\\n`
    texto += `┃    💬 ${total} mensajes\\n`
  })

  texto += `┃\\n┣━━━━━━━━━━━━━━━━━━\\n`
  texto += `┃ 🔥 Hora más activa: ${formatoHora(horaPico)}\\n`
  texto += `╰━━━━━━━━━━━━━━━━━━╯`

  await m.reply(texto)
}

handler.command = ['actividad']
handler.owner = true
handler.help = ["actividad [hoy|semana|mes]", "actividad global"]
handler.tags = ["main"]

export default handler