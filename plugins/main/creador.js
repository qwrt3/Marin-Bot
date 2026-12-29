const OWNER_NUMBER = '50765836410'
const OWNER_NAME = 'Owner'
const BOT_NAME = 'Bot'

function escapeVCard(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

let handler = async (m, { conn, chat, settings }) => {
  const rawNumber = settings?.ownerNumber || settings?.numero || OWNER_NUMBER
  const ownerNumber = String(rawNumber).replace(/\D/g, '')

  if (!ownerNumber) {
    return m.reply('No se encontró ningún número de owner')
  }

  const ownerName = settings?.ownerName || OWNER_NAME
  const botName = settings?.botName || BOT_NAME

  const vcard = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(ownerName)}`,
    `ORG:${escapeVCard(botName)};`,
    `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
    'END:VCARD'
  ].join('\n')

  await conn.sendMessage(
    chat || m.chat,
    {
      contacts: {
        displayName: ownerName,
        contacts: [{ vcard }]
      }
    },
    { quoted: m }
  )
}

handler.command = ['creador', 'owner', 'dev']
handler.help = ['owner']
handler.tags = ['main']

export default handler
