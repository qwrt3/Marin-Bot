import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { addExif } from '../sticker.js'
import { generateWAMessage } from '@whiskeysockets/baileys'
import pino from 'pino'
import { randomBytes } from 'crypto'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const gifsDir = fileURLToPath(new URL('../../src/gifs/', import.meta.url))
const stickersDir = fileURLToPath(new URL('../../src/stickers/', import.meta.url))
const stickerCache = new Map()


const albumLogger = pino({ level: 'silent' })

export async function sendAlbumMessage(sock, chat, medias, options = {}) {
  if (!Array.isArray(medias) || !medias.length) return false

  const images = medias.filter(media =>
    media?.type === 'image' && media?.data && (media.data.url || Buffer.isBuffer(media.data))
  )
  const videos = medias.filter(media =>
    media?.type === 'video' && media?.data && (media.data.url || Buffer.isBuffer(media.data))
  )

  if (!images.length && !videos.length) return false
  if (images.length + videos.length !== medias.length) {
    throw new Error('El álbum contiene archivos multimedia no válidos')
  }

  const albumId = randomBytes(11).toString('hex').toUpperCase()
  await sock.relayMessage(chat, {
    albumMessage: {
      expectedImageCount: images.length,
      expectedVideoCount: videos.length
    }
  }, { messageId: albumId })

  const parent = { remoteJid: chat, fromMe: true, id: albumId }
  let index = 0

  for (const media of medias) {
    const content = {
      [media.type]: media.data,
      ...(media.caption ? { caption: media.caption } : {})
    }
    const generated = await generateWAMessage(chat, content, {
      logger: albumLogger,
      userJid: sock.user?.id,
      upload: sock.waUploadToServer,
      mediaCache: sock.config?.mediaCache,
      quoted: options.quoted
    })

    generated.message.messageContextInfo = {
      ...(generated.message.messageContextInfo || {}),
      messageAssociation: {
        associationType: 1,
        parentMessageKey: parent,
        messageIndex: index++
      }
    }

    await sock.relayMessage(chat, generated.message, {
      messageId: generated.key.id
    })
  }

  return true
}

export const gifsActivos = chat => global.db?.data?.chats?.[chat]?.gifs !== false

export async function enEspera(m, user) {
  const falta = 5000 - (Date.now() - (user.ultimaApuesta || 0))
  if (falta > 0) {
    await m.reply(`_Espera *${Math.ceil(falta / 1000)}s* para volver a jugar._ ⏳`)
    return true
  }
  user.ultimaApuesta = Date.now()
  return false
}

export async function sendMedias(sock, chat, medias, quoted) {
  for (const [i, media] of medias.entries()) {
    await sock.sendMessage(
      chat,
      { [media.type]: { url: media.url }, ...(media.caption ? { caption: media.caption } : {}) },
      { quoted }
    )
    if (i < medias.length - 1) await sleep(700)
  }
}

export async function sendGif(sock, chat, name, caption, quoted, extra = {}) {
  if (!gifsActivos(chat)) return false
  const file = path.join(gifsDir, `${name}.mp4`)
  if (!fs.existsSync(file)) return false

  try {
    await sock.sendMessage(
      chat,
      { video: { url: file }, gifPlayback: true, ...(caption ? { caption } : {}), ...extra },
      { quoted }
    )
    return true
  } catch (e) {
    console.error(`❌ No se pudo enviar el gif ${name}:`, e.message)
    return false
  }
}

export async function sendSticker(sock, chat, name, quoted) {
  if (!gifsActivos(chat)) return false
  const file = path.join(stickersDir, `${name}.webp`)
  if (!fs.existsSync(file)) return false

  try {
    if (!stickerCache.has(name)) stickerCache.set(name, addExif(fs.readFileSync(file)))
    await sock.sendMessage(chat, { sticker: stickerCache.get(name) }, { quoted })
    return true
  } catch (e) {
    console.error(`❌ No se pudo enviar el sticker ${name}:`, e.message)
    return false
  }
}

export async function sendResult(sock, m, name, texto, { sticker = false, wait = 2500, mentions, fallback } = {}) {
  const enviado = (sticker && await sendSticker(sock, m.chat, name, m)) ||
                  await sendGif(sock, m.chat, name, '', m)

  if (enviado) await sleep(wait)
  return m.reply(enviado ? texto : (fallback ?? texto), mentions ? { mentions } : {})
}