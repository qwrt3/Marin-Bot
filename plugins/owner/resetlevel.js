import { getTarget } from '../../lib/simple.js'
import { initUser } from '../../lib/database.js'
import { getNeedExp, getRole } from '../../lib/level.js'

let handler = async (m, { text, args }) => {
  const jid = m.pn(getTarget(m, text)) || m.sender
  const user = initUser(jid)
  const cantidad = Number((args || []).find(arg => /^\d+$/.test(arg)))

  if (!Number.isSafeInteger(cantidad) || cantidad < 1) {
    return m.reply('Indica cuántos niveles quieres bajar. Ejemplo: .resetlevel 3')
  }

  const nivelAnterior = user.level || 1
  const nivelesBajados = Math.min(cantidad, Math.max(0, nivelAnterior - 1))

  if (!nivelesBajados) {
    return m.reply('@' + jid.split('@')[0] + ' ya está en el nivel mínimo (1). No se puede bajar más.', { mentions: [jid] })
  }

  const rolAnterior = user.role || getRole(nivelAnterior)
  const nivelNuevo = nivelAnterior - nivelesBajados
  let xpEliminada = 0

  for (let nivel = nivelNuevo; nivel < nivelAnterior; nivel++) {
    xpEliminada += getNeedExp(nivel)
  }

  user.level = nivelNuevo
  user.role = getRole(nivelNuevo)

  const mensaje = [
    '- _Se bajaron *' + nivelesBajados + '* niveles a *@' + jid.split('@')[0] + '*._',
    '- _Nivel: *' + nivelAnterior + '* → *' + nivelNuevo + '*._',
    '- _XP histórica descontada: *' + xpEliminada + '*._',
    '- _XP actual conservada: *' + (user.exp || 0) + '*._',
    '- _Rango: *' + rolAnterior + '* → *' + user.role + '*._'
  ].join('\n')

  return m.reply(mensaje, { mentions: [jid] })
}

handler.command = ['resetlevel', 'resetnivel']
handler.owner = true
handler.help = ['resetlevel <niveles> [@usuario]']
handler.tags = ['owner']
handler.exp = 0

handler.desc = 'Restablece los niveles de experiencia indicados.'

export default handler