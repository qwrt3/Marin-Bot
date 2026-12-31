const handler = async (m, { conn }) => {
  const config = global.api
  if (!config?.url || !config?.key) {
    return m.reply('La configuración de Marin API no está disponible.')
  }

  await m.espera()
  try {
    const endpoint = new URL('/api/status', config.url)
    endpoint.searchParams.set('apiKey', config.key)

    const response = await fetch(endpoint, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(30000),
      cache: 'no-store'
    })
    const data = await response.json().catch(() => null)

    if (!response.ok || !data || data.status !== true) {
      throw new Error(data?.message || data?.error || `Marin API respondió HTTP ${response.status}`)
    }

    const uptime = data.server?.uptime?.human || {}
    const uptimeText = [
      uptime.days ? `${uptime.days}d` : null,
      uptime.hours ? `${uptime.hours}h` : null,
      uptime.minutes ? `${uptime.minutes}m` : null,
      `${uptime.seconds || 0}s`
    ].filter(Boolean).join(' ')

    const caption = [
      '*𝗠𝗔𝗥𝗜́𝗡 𝗔𝗣𝗜 — 𝗜𝗡𝗙𝗢𝗥𝗠𝗔𝗖𝗜𝗢́𝗡*',
      '',
      `Estado: ${data.health === 'online' ? 'Online' : data.health || 'Desconocido'}`,
      `Versión: ${data.version || 'No disponible'}`,
      `Servicio: ${data.service || 'Marín API'}`,
      `Uptime: ${uptimeText || 'No disponible'}`,
      '',
      `API: ${config.url.replace(/\/+$/, '')}`
    ].join('\n')

    return m.reply(caption)
  } catch (error) {
    console.error('Marin API status:', error)
    return m.reply(`No se pudo consultar el estado de Marin API: ${error.message || 'error desconocido'}`)
  }
}

handler.command = /^(api|apiinfo|statusapi)$/i
handler.help = ['api']
handler.tags = ['info']
handler.registered = true

handler.desc = 'Muestra información y estado de la API configurada.'

export default handler
