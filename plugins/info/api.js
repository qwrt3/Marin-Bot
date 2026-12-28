const handler = async (m, { conn }) => {
  const config = global.api?.marin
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

    const server = data.server || {}
    const uptime = server.uptime?.human || {}
    const memory = data.resources?.memory || {}
    const database = data.database || {}
    const api = data.api || {}
    const responseTime = Number(data.response?.timeMs)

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
      '*𝗦𝗘𝗥𝗩𝗜𝗗𝗢𝗥*',
      `Plataforma: ${server.platform || 'No disponible'} (${server.architecture || 'N/A'})`,
      `Node.js: ${server.node || 'No disponible'}`,
      `Entorno: ${server.environment || 'No disponible'}`,
      `CPU: ${data.resources?.cpu?.cores ?? 'N/A'} núcleos`,
      `Memoria RAM: ${memory.rss?.formatted || 'No disponible'}`,
      `Heap usado: ${memory.heapUsed?.formatted || 'No disponible'}`,
      `Uso del sistema: ${memory.systemUsedPercent != null ? memory.systemUsedPercent + '%' : 'No disponible'}`,
      '',
      '*𝗕𝗔𝗦𝗘 𝗗𝗘 𝗗𝗔𝗧𝗢𝗦*',
      `Tipo: ${database.type || 'No disponible'}`,
      `Conexión: ${database.connected === true ? 'Conectada' : database.status || 'Desconocida'}`,
      '',
      '*𝗔𝗣𝗜*',
      `Rutas registradas: ${api.registeredRoutes ?? 'N/A'}`,
      `Autenticación: ${api.authentication || 'No disponible'}`,
      `Respuesta: ${Number.isFinite(responseTime) ? responseTime.toFixed(2) + ' ms' : 'No disponible'}`,
      '',
      `Mensaje: ${data.message || 'API funcionando'}`,
      `Actualizado: ${data.timestamp ? new Date(data.timestamp).toLocaleString('es-PA', { timeZone: 'America/Panama' }) : 'No disponible'}`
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

export default handler
