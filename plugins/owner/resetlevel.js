import { getTarget, tag } from '../../lib/simple.js'
import { initUser } from '../../lib/database.js'
import { getRole } from '../../lib/level.js'

let handler = async (m, { text }) => {
  const jid = m.pn(getTarget(m, text)) || m.sender
  const user = initUser(jid)

  user.exp = 0
  user.level = 1
  user.role = getRole(1)

  return m.reply(
    `- _Se reinició el progreso de nivel de *${tag(jid)}*._\n- _Nivel: *1*._\n- _XP: *0*._\n- _Rol: *${user.role}*._\n- _Sus monedas, diamantes y registro se conservaron._`,
    { mentions: [jid] }
  )
}

handler.command = ['resetlevel', 'resetnivel']
handler.owner = true
handler.help = ['resetlevel [@usuario]']
handler.tags = ['owner']
handler.exp = 0

export default handler
