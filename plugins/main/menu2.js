function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

function countVisibleCommands() {
  return Object.values(global.plugins || {}).filter(plugin => {
    if (!plugin || plugin.disabled || plugin.owner) return false
    const tags = Array.isArray(plugin.tags) ? plugin.tags : [plugin.tags]
    return !tags.includes('nsfw') && !tags.includes('owner')
  }).length
}

let handler = async (m, { conn, usedPrefix, user }) => {
  const bot = global.config?.bot || {}
  const botName = bot.name || global.wm || 'Marín Bot'
  const devName = [].concat(global.config?.owner || [])[0]?.name || 'Owner'
  const version = bot.version || '2.0'
  const coinName = global.config?.coin || 'Monedas'
  const userName = user?.name || m.pushName || 'Usuario'
  const now = new Date()
  const fecha = now.toLocaleDateString('es-PA')
  const totalUsers = Object.keys(global.db?.data?.users || {}).length
  const totalCommands = countVisibleCommands()
  const bannerUrl = bot.banner || global.config?.banner || ''

  const body = [
    `¡Hola, ${getGreeting()} *${userName}*!`,
    `Soy *${botName}*. Aquí tienes un acceso rápido:`,
    '',
    `✦ Owner: *${devName}*`,
    `✦ Prefijo activo: *${usedPrefix}*`,
    `✦ Comandos: *${totalCommands}*`,
    `✦ Usuarios: *${totalUsers.toLocaleString('es-PA')}*`,
    `✦ Moneda: *${coinName}*`,
    `✦ Versión: *${version}*`,
    `✦ Fecha: *${fecha}*`
  ].join('\n')

  let headerImage
  if (bannerUrl) {
    try {
      const response = await fetch(bannerUrl, { signal: AbortSignal.timeout(10000) })
      if (response.ok) headerImage = Buffer.from(await response.arrayBuffer())
    } catch (error) {
      console.error('[MENU2] No se pudo cargar el banner:', error.message)
    }
  }

  const message = {
    replyButtons: {
      ...(headerImage ? { header: { image: headerImage } } : {}),
      body,
      footer: botName,
      buttons: [
        { id: `${usedPrefix}menu`, text: 'Ver menú' },
        { id: `${usedPrefix}owner`, text: 'Owner' },
        { id: `${usedPrefix}ping`, text: 'Ping' }
      ]
    }
  }

  try {
    await conn.sendMessage(m.chat, message, { quoted: m })
  } catch (error) {
    console.error('[MENU2] Error enviando botones:', error)
    await conn.sendMessage(
      m.chat,
      { ...(headerImage ? { image: headerImage, caption: body } : { text: body }) },
      { quoted: m }
    )
  }
}

handler.command = ['menu2']
handler.help = ['menu2']
handler.tags = ['main']

export default handler
