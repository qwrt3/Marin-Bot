import { migrateJsonToMongoDB } from '../../lib/database.js'

let handler = async (m, { args, usedPrefix, command }) => {
  if ((args[0] || '').toLowerCase() !== 'confirmar') {
    return m.reply([
      '*Migración de database.json a MongoDB*',
      '',
      'Este comando importará el contenido del archivo JSON y reemplazará los datos actuales de MongoDB.',
      'Esta operación reemplazará los datos actuales de MongoDB. Haz una copia de seguridad antes de continuar.',
      '',
      `Para ejecutar la migración usa: *${usedPrefix + command} confirmar*`
    ].join('\n'))
  }

  try {
    const counts = await migrateJsonToMongoDB()
    return m.reply([
      '*Migración completada correctamente*',
      '',
      `- Usuarios: *${counts.users}*`,
      `- Chats: *${counts.chats}*`,
      `- Configuraciones: *${counts.settings}*`,
      `- Nombres: *${counts.nombres}*`,
      '',
      '_El archivo database.json se conservó como respaldo._'
    ].join('\n'))
  } catch (error) {
    console.error('[migratedb]', error)
    return m.reply(`No se pudo completar la migración: ${error.message}`)
  }
}

handler.command = ['migratedb', 'migrarjson']
handler.owner = true
handler.allowPrivate = true
handler.exp = 0

export default handler
