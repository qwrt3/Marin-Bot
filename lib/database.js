import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import mongoose from 'mongoose'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbDir = path.join(__dirname, 'database')
const dbPath = path.join(dbDir, 'database.json')
const SAVE_EVERY_MS = 30_000
const COLLECTION = 'data'
const DOCUMENT_ID = 'marin_bot_shared'

const freshDb = () => ({ users: {}, chats: {}, settings: {}, nombres: {} })
global.db = { data: freshDb() }

let connectionPromise
let stateModel
let loaded = false
let started = false
let lastSaved = ''
let saveInProgress = null
let saveTimer

async function getModel() {
  if (stateModel) return stateModel
  if (!connectionPromise) {
    connectionPromise = (async () => {
      let config
      try {
        config = (await import('./mongo.config.js')).default
      } catch {
        throw new Error('Falta lib/mongo.config.js. Añade la URI privada de MongoDB en el servidor; no la publiques en GitHub.')
      }
      const uri = config?.uri
      if (typeof uri !== 'string' || !uri.startsWith('mongodb')) {
        throw new Error('Configura una URI válida en lib/mongo.config.js.')
      }
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 })
      const schema = new mongoose.Schema({
        _id: { type: String, required: true },
        data: { type: mongoose.Schema.Types.Mixed, default: {} },
        updatedAt: { type: Date, default: Date.now }
      }, { versionKey: false, collection: COLLECTION })
      stateModel = mongoose.models.MarinBotState || mongoose.model('MarinBotState', schema)
      console.log('[Database] Conectado a MongoDB (marin_bot).')
      return stateModel
    })()
  }
  return connectionPromise
}

function readJsonBackup() {
  if (!fs.existsSync(dbPath)) return freshDb()
  return { ...freshDb(), ...JSON.parse(fs.readFileSync(dbPath, 'utf8')) }
}

export async function loadDatabase() {
  if (loaded) return global.db.data
  const Model = await getModel()
  let document = await Model.findById(DOCUMENT_ID).lean()
  if (document?.data && typeof document.data === 'object') {
    global.db.data = { ...freshDb(), ...document.data }
    console.log('[Database] Datos compartidos cargados desde MongoDB.')
  } else {
    const imported = readJsonBackup()
    await Model.findOneAndUpdate(
      { _id: DOCUMENT_ID },
      { $set: { data: imported, updatedAt: new Date() } },
      { upsert: true, new: true }
    )
    global.db.data = imported
    console.log('[Database] Datos iniciales importados a MongoDB.')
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
        await mongoose.disconnect()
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

export async function migrateJsonToMongoDB() {
  if (!loaded) throw new Error('La base de datos todavía no está cargada.')
  if (!fs.existsSync(dbPath)) throw new Error('No se encontró lib/database/database.json en el servidor.')
  const imported = readJsonBackup()
  const Model = await getModel()
  await Model.findOneAndUpdate(
    { _id: DOCUMENT_ID },
    { $set: { data: imported, updatedAt: new Date() } },
    { upsert: true, new: true }
  )
  global.db.data = imported
  lastSaved = JSON.stringify(imported)
  return {
    users: Object.keys(imported.users || {}).length,
    chats: Object.keys(imported.chats || {}).length,
    settings: Object.keys(imported.settings || {}).length,
    nombres: Object.keys(imported.nombres || {}).length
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
    const Model = await getModel()
    await Model.updateOne(
      { _id: DOCUMENT_ID },
      { $set: { data: global.db.data, updatedAt: new Date() } },
      { upsert: true }
    )
    lastSaved = payload
  })()
  try { await saveInProgress } finally { saveInProgress = null }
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
