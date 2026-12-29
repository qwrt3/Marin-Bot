const OWNER = '50764866337'
const NAME = 'Owner'

let handler = async (m, { conn, chat }) => {
  const jid = [chat, m?.chat, m?.key?.remoteJid].find(v => typeof v === 'string' && v)
  if (!jid) return m.reply('Chat inválido')

  const vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:${NAME}\nTEL;type=CELL;waid=${OWNER}:+${OWNER}\nEND:VCARD`

  await conn.sendMessage(
    jid,
    { contacts: { displayName: NAME, contacts: [{ vcard }] } },
    { quoted: m }
  )
}

handler.command = ['creador', 'owner', 'dev']
handler.help = ['owner']
handler.tags = ['main']

export default handler
