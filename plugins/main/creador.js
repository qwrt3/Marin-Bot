const OWNER_NUMBER = '50764866337'
const OWNER_NAME = 'Owner'
const BOT_NAME = 'Bot'

function escapeVCard(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function resolveJid(chat, m) {
  for (const candidate of [chat, m?.chat, m?.key?.remoteJid]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim()
    }
    if (candidate && typeof candidate === 'object') {
      const nested = candidate.jid || candidate.chat || candidate.remoteJid
      if (typeof nested === 'string' && nested.trim()) {
        return nested.trim()
      }
    }
  }
  return null
}

let handler = async (m, { conn, chat, settings }) => {
  const targetJid = resolveJid(chat, m)
  if (!targetJid) {
    return m.reply('No se pudo determinar el chat de destino.')
  }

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
    targetJid,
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
