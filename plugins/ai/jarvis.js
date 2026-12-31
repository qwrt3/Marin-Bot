import { validatePlugin } from '../../lib/pluginValidator.js'

const API_URL = 'https://marin-api.cc.cd/api/ai/gemini'
const API_KEY = 'marin-bot'

function extraerTexto(data) {
  if (typeof data === 'string') return data
  if (!data || typeof data !== 'object') return ''
  const candidatos = [
    data.text, data.response, data.answer, data.message,
    data.result?.text, data.result?.response, data.result?.answer,
    data.result?.message, data.data?.text, data.data?.response,
    data.data?.answer, data.data?.message,
    data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('')
  ]
  return candidatos.find(v => typeof v === 'string' && v.trim()) || ''
}

function interpretar(raw) {
  const limpio = String(raw || '').trim().replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\s*\`\`\`$/, '')
  try {
    const parsed = JSON.parse(limpio)
    if (parsed && typeof parsed === 'object') return parsed
  } catch {}
  const inicio = limpio.indexOf('{')
  const fin = limpio.lastIndexOf('}')
  if (inicio >= 0 && fin > inicio) {
    try { return JSON.parse(limpio.slice(inicio, fin + 1)) } catch {}
  }
  return { intent: 'reply', reply: limpio }
}

const promptSystem = `Eres Jarvis, el asistente integrado de Marín Bot para WhatsApp.
Interpreta la petición en español natural. Devuelve SOLAMENTE un JSON válido, sin markdown.
Esquema: {"intent":"reply"|"command","reply":"respuesta breve","command":"play"|"play2"|"s"|null,"args":"texto para el comando"|""}
Si el usuario pide música, canción, artista o audio, usa intent command y command play.
Si pide un video de YouTube, usa command play2.
Si pide crear, convertir o hacer un sticker a partir de una imagen, video o sticker que haya enviado o citado, usa intent command y command s. El comando existente sabe tomar el archivo del mensaje o del mensaje citado; no digas que no puedes crear stickers.
Para cualquier otra petición responde con intent reply y un texto útil.
No inventes que ejecutaste acciones. Nunca solicites ni propongas ejecutar comandos de propietario, administrar grupos, cambiar ajustes o borrar datos. No devuelvas otros nombres de comandos.
El usuario puede pedir una canción diciendo por ejemplo "pon el teléfono Héctor el Father"; interpreta errores ortográficos por contexto.`

let handler = async () => {}

handler.before = async function (m, { conn, user, chat, settings }) {
  if (!settings?.jarvis || !m.text || m.fromMe) return false
  const match = String(m.text).trim().match(/^jarvis\b[,:;.!?\s-]*(.*)$/is)
  if (!match) return false

  const solicitud = (match[1] || '').trim()
  if (!solicitud) {
    await m.reply('Aquí estoy. ¿Qué necesitas?')
    return true
  }

  try {
    const url = new URL(API_URL)
    url.searchParams.set('apiKey', API_KEY)
    url.searchParams.set('text', solicitud)
    url.searchParams.set('promptSystem', promptSystem)

    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(45000)
    })
    if (!response.ok) throw new Error(`Gemini API HTTP ${response.status}`)

    const payload = await response.json()
    const raw = extraerTexto(payload)
    if (!raw) throw new Error('La API no devolvió texto')
    const action = interpretar(raw)

    if (action.intent === 'command' && ['play', 'play2', 's'].includes(action.command)) {
      const pluginPath = action.command === 's' ? 'stickers/s.js' : 'downloader/yt.js'
      const plugin = global.plugins?.[pluginPath]
      if (!plugin) throw new Error(`No está cargado el plugin ${pluginPath}`)
      const text = action.command === 's' ? '' : String(action.args || solicitud).trim()
      if (action.command !== 's' && !text) return m.reply('Dime qué canción o video quieres buscar.'), true
      const error = validatePlugin({ plugin, m, user, chat, settings })
      if (error) {
        await m.reply(error)
        return true
      }
      const command = action.command
      await plugin.call(conn, m, {
        conn,
        text,
        args: text.split(/\s+/),
        usedPrefix: global.config?.prefixes?.[0] || '.',
        command,
        user,
        chat,
        settings,
        isAdmin: m.isAdmin,
        isBotAdmin: m.isBotAdmin,
        isOwner: m.isOwner,
        groupMetadata: m.groupMetadata,
        participants: m.participants
      })
      return true
    }

    await m.reply(String(action.reply || 'No pude interpretar esa petición. Inténtalo de otra forma.'))
    return true
  } catch (error) {
    console.error('❌ Jarvis:', error?.stack || error)
    await m.reply('No pude conectar con mi sistema de IA en este momento. Inténtalo de nuevo.')
    return true
  }
}

handler.command = /^jarvis-disabled$/i
handler.desc = 'Asistente de IA Jarvis activado al comenzar un mensaje con Jarvis.'
export default handler
