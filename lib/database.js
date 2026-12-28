import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import mysql from 'mysql2/promise'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbDir = path.join(__dirname, 'database')
const dbPath = path.join(dbDir, 'database.json')
const SAVE_EVERY_MS = 30_000

const freshDb = () => ({ users: {}, chats: {}, settings: {}, nombres: {} })

global.db = { data: freshDb() }

let pool
let mysqlConfig
let started = false
let loaded = false
let lastSaved = ''
let saveInProgress = null
let saveTimer

async function getPool() {
  if (pool) return pool

  if (!mysqlConfig) {
    try {
      mysqlConfig = (await import('./mysql.config.js')).default
    } catch {
      throw new Error('Falta lib/mysql.config.js. Crea ese archivo privado en BoxMine usando lib/mysql.config.example.js como plantilla.')
    }
  }

  if (!mysqlConfig.password || mysqlConfig.password === 'CAMBIA_ESTA_CONTRASENA') {
    throw new Error('Configura la contraseña de MariaDB en lib/mysql.config.js.')
  }

  pool = mysql.createPool({
    ...mysqlConfig,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    charset: 'utf8mb4',
  })

  return pool
}

function readJsonBackup() {
  if (!fs.existsSync(dbPath)) return freshDb()

  const raw = fs.readFileSync(dbPath, 'utf-8')
  return { ...freshDb(), ...JSON.parse(raw) }
}

export async function loadDatabase() {
  if (loaded) return global.db.data

  const connection = await getPool()

  await connection.execute(`
    CREATE TABLE IF NOT EXISTS marin_bot_state (
      id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
      payload LONGTEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)

  const [rows] = await connection.execute(
    'SELECT payload FROM marin_bot_state WHERE id = 1 LIMIT 1'
  )

  if (rows.length) {
    const parsed = JSON.parse(rows[0].payload)
    global.db.data = { ...freshDb(), ...parsed }
    console.log('[Database] Datos cargados desde MariaDB.')
  } else {
    // Primera ejecución: importar el JSON local sin eliminarlo.
    const imported = readJsonBackup()
    const payload = JSON.stringify(imported)

    await connection.execute(
      'INSERT INTO marin_bot_state (id, payload) VALUES (1, ?)',
      [payload]
    )

    global.db.data = imported
    console.log('[Database] Migración inicial de database.json a MariaDB completada.')
  }

  lastSaved = JSON.stringify(global.db.data)
  loaded = true

  if (!started) {
    started = true
    saveTimer = setInterval(() => {
      saveDatabase().catch(err => console.error('[Database] Error guardando:', err.message))
    }, SAVE_EVERY_MS)
    saveTimer.unref?.()

    const shutdown = async () => {
      clearInterval(saveTimer)
      try {
        await saveDatabase()
        if (pool) await pool.end()
      } catch (err) {
        console.error('[Database] Error al cerrar:', err.message)
      }
      process.exit(0)
    }

    process.once('SIGINT', shutdown)
    process.once('SIGTERM', shutdown)
  }

  return global.db.data
}

export async function migrateJsonToMariaDB() {
  if (!loaded) throw new Error('La base de datos todavía no está cargada.')
  if (!fs.existsSync(dbPath)) throw new Error('No se encontró lib/database/database.json en el servidor.')

  const imported = readJsonBackup()
  const payload = JSON.stringify(imported)
  const connection = await getPool()
  const conn = await connection.getConnection()

  try {
    await conn.beginTransaction()

    await conn.execute(`
      CREATE TABLE IF NOT EXISTS marin_bot_state_backup (
        backup_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        payload LONGTEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `)

    const [current] = await conn.execute(
      'SELECT payload FROM marin_bot_state WHERE id = 1 FOR UPDATE'
    )

    if (current.length) {
      await conn.execute(
        'INSERT INTO marin_bot_state_backup (payload) VALUES (?)',
        [current[0].payload]
      )
      await conn.execute(
        'UPDATE marin_bot_state SET payload = ? WHERE id = 1',
        [payload]
      )
    } else {
      await conn.execute(
        'INSERT INTO marin_bot_state (id, payload) VALUES (1, ?)',
        [payload]
      )
    }

    await conn.commit()
    global.db.data = imported
    lastSaved = payload

    return {
      users: Object.keys(imported.users || {}).length,
      chats: Object.keys(imported.chats || {}).length,
      settings: Object.keys(imported.settings || {}).length,
      nombres: Object.keys(imported.nombres || {}).length
    }
  } catch (error) {
    await conn.rollback()
    throw error
  } finally {
    conn.release()
  }
}

export async function saveDatabase() {
  if (!loaded || !global.db?.data) return

  const payload = JSON.stringify(global.db.data)
  if (payload === lastSaved) return

  if (saveInProgress) {
    await saveInProgress
    return saveDatabase()
  }

  saveInProgress = (async () => {
    await (await getPool()).execute(
      `INSERT INTO marin_bot_state (id, payload)
       VALUES (1, ?)
       ON DUPLICATE KEY UPDATE payload = VALUES(payload)`,
      [payload]
    )
    lastSaved = payload
  })()

  try {
    await saveInProgress
  } finally {
    saveInProgress = null
  }
}

export function resetDatabase() {
  global.db.data = freshDb()
  saveDatabase().catch(err => console.error('[Database] Error al reiniciar:', err.message))
}

function applyDefaults(target, defaults) {
  for (const [key, def] of Object.entries(defaults)) {
    const value = target[key]
    const invalid = value === undefined || (def !== null && typeof value !== typeof def)
    if (invalid) target[key] = def !== null && typeof def === 'object' ? structuredClone(def) : def
  }
  return target
}

export const cuentaVacia = () => ({
  registered: false,
  hasRegisteredBefore: false,
  name: null,
  age: null,
  id: null,
  banned: false,
  marry: null,

  coins: 0,
  diamonds: 0,
  bank: 0,

  exp: 0,
  level: 1,
  role: 'Novato',

  lastHourly: 0,
  lastDaily: 0,
  lastWeekly: 0,
  lastMine: 0,
  lastMineXP: 0,
  lastMine3: 0,
  lastWork: 0,
  lastRob: 0
})

export function initUser(jid) {
  const users = global.db.data.users
  users[jid] ||= {}
  return applyDefaults(users[jid], cuentaVacia())
}

export const cuentaDe = jid => global.db.data.users[jid]

export function parejasDe(m) {
  const chat = initChat(m.chat)
  if (chat.parejas && typeof chat.parejas === 'object') return chat.parejas
  chat.parejas = {}
  if (!m.isGroup) return chat.parejas
  const miembros = new Set((m.participants || []).flatMap(p => [p.id, p.jid, p.phoneNumber]).filter(Boolean).map(j => m.pn(j)))
  const users = global.db.data.users
  for (const [jid, u] of Object.entries(users)) {
    if (u.marry && miembros.has(jid) && miembros.has(u.marry) && users[u.marry]?.marry === jid) chat.parejas[jid] = u.marry
  }
  return chat.parejas
}

export function guardarNombre(jid, nombre) {
  global.db.data.nombres ||= {}
  global.db.data.nombres[jid] = nombre
}

export function initChat(jid) {
  const defaults = {
    bot: true,
    nsfw: false,
    welcome: false,
    detect: false,
    antidelete: false,
    antilink: false,
    antispam: false,
    autolevelup: false,
    gifs: false,
    modoadmin: false,
    reaction: false,
    welcomeMessage: null,
    byeMessage: null,
    muted: {},
    warns: {},
    primaryBot: null
  }

  const chats = global.db.data.chats
  chats[jid] ||= {}
  delete chats[jid].reg
  delete chats[jid].cuentas
  return applyDefaults(chats[jid], defaults)
}

export function initSettings(botJid) {
  const defaults = {
    self: false,
    autoread: false,
    antiprivate: false,
    anticall: true
  }

  const settings = global.db.data.settings
  settings[botJid] ||= {}
  return applyDefaults(settings[botJid], defaults)
}
