function escapeVCard(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function getOwnerData(settings = {}) {
  const rawList = settings.owners ?? settings.owner ?? global.config?.owner ?? []
  const firstEntry = Array.isArray(rawList) ? rawList[0] : rawList

  let rawNumber = firstEntry
  let configuredName = ''

  if (Array.isArray(firstEntry)) {
    rawNumber = firstEntry[0]
    configuredName = firstEntry[1] || ''
  } else if (firstEntry && typeof firstEntry === 'object') {
    rawNumber = firstEntry.number ?? firstEntry.phone ?? firstEntry.jid ?? firstEntry.id ?? firstEntry.owner
    configuredName = firstEntry.name ?? firstEntry.displayName ?? ''
  }

  const ownerNumber = String(rawNumber || '').replace(/[^0-9]/g, '')
  const ownerName = String(
    configuredName || settings.dev || global.config?.dev || 'Owner'
  ).trim()
  const botName = String(
    settings.name || global.config?.bot?.name || global.wm || 'Marín Bot'
  ).trim()

  return { ownerNumber, ownerName, botName }
}

let handler = async (m, { conn, chat, settings }) => {
  const { ownerNumber, ownerName, botName } = getOwnerData(settings)

  if (!ownerNumber) {
    return m.reply('No se encontró ningún número de owner configurado.')
  }

  const vcard = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(ownerName)}`,
    `ORG:${escapeVCard(botName)};`,
    `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
    'END:VCARD'
  ].join('\\n')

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

handler.command = ['owner', 'creadora', 'creador', 'dueña', 'dev']
handler.help = ['owner']
handler.tags = ['main']

export default handler
