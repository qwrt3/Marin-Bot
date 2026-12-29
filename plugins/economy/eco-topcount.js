import { caja } from '../../lib/helpers/caja.js'
import { normalizeJid } from '../../lib/helpers/jid.js'

let handler = async (m, { conn, args, command, usedPrefix, participants = [] }) => {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const cutoffDay = cutoff.toISOString().slice(0, 10)

  // Los grupos pueden entregar JID LID y JID telefónico; se aceptan ambos.
  const groupJids = m.isGroup
    ? new Set(participants.flatMap(p =>
        [p.phoneNumber, p.id, p.jid].map(normalizeJid).filter(Boolean)
      ))
    : null

  const ranking = Object.entries(global.db.data.users || {})
    .filter(([jid]) => !groupJids || groupJids.has(normalizeJid(jid)))
    .map(([jid, user]) => {
      const stats = user.stats || {}
      const days = Object.entries(stats).filter(([date]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= cutoffDay
      )

      const totalMsgs = days.reduce((sum, [, day]) => sum + (Number(day.msgs) || 0), 0)
      const totalCmds = days.reduce((sum, [, day]) => sum + (Number(day.cmds) || 0), 0)

      return {
        jid: normalizeJid(jid) || jid,
        name: user.name || jid.split('@')[0],
        totalMsgs,
        totalCmds
      }
    })
    .filter(user => user.totalMsgs > 0)
    .sort((a, b) => b.totalMsgs - a.totalMsgs || b.totalCmds - a.totalCmds)

  if (!ranking.length) {
    return m.reply('_Todavía no hay actividad registrada en los últimos 7 días. Las estadísticas empiezan a contar desde esta actualización._')
  }

  const page = Math.max(1, Number.parseInt(args[0], 10) || 1)
  const perPage = 10
  const totalPages = Math.ceil(ranking.length / perPage)

  if (page > totalPages) {
    return m.reply(`_Página inválida. Solo hay *${totalPages}* páginas disponibles._`)
  }

  const start = (page - 1) * perPage
  const pageRanking = ranking.slice(start, start + perPage)
  const lineas = pageRanking.flatMap((user, index) => {
    const position = start + index + 1
    const medal = position === 1 ? '🥇' : position === 2 ? '🥈' : position === 3 ? '🥉' : `*${position}.*`
    return [
      `${medal} *${user.name}* (@${user.jid.split('@')[0]})`,
      `   » Mensajes: \`${user.totalMsgs}\` | Comandos: \`${user.totalCmds}\``
    ]
  })

  const body = caja(' 🏆 *「 TOP MENSAJES (7 DÍAS) 」* 🏆 ', lineas)
  const footer = page < totalPages
    ? `\n- _Página *${page}* de *${totalPages}* • Usa *${usedPrefix}${command} ${page + 1}* para ver más._`
    : `\n- _Página *${page}* de *${totalPages}*_`

  return conn.sendMessage(
    m.chat,
    {
      text: `${body}${footer}`,
      mentions: pageRanking.map(user => user.jid)
    },
    { quoted: m }
  )
}

handler.command = /^(topcount|topmensajes|topmsgcount|topmessages)$/i
handler.help = ['topcount [página]']
handler.tags = ['eco']

export default handler