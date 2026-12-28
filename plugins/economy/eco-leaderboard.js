import { tag, isBotJid } from '../../lib/simple.js'

const maximo = 10
const medallas = ['🥇', '🥈', '🥉']
const TOP_API = 'https://marin-api.cc.cd/api/generate/canvafy/top?apiKey=marin-api'

let handler = async (m, { conn }) => {
  if (!m.isGroup) return m.reply(global.messages.group)

  const users = global.db.data.users
  const miembros = new Set((m.participants || [])
    .flatMap(p => [p.id, p.jid, p.phoneNumber])
    .filter(Boolean)
    .map(j => m.pn(j)))

  const ranking = [...miembros]
    .filter(jid => !isBotJid(conn, jid) && users[jid]?.registered)
    .map(jid => [jid, (users[jid].coins || 0) + (users[jid].bank || 0)])
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maximo)

  if (!ranking.length) return m.reply('_Nadie en este grupo tiene monedas todavía._')

  const lineas = ranking.map(([jid, total], i) =>
    `- _${i + 1}. *${tag(jid)}* 💰 *${total}* monedas_ ${medallas[i]}`
  )
  const caption = `_TOP 10 más ricos del grupo 💰:_\n\n${lineas.join('\n')}`

  try {
    const topData = await Promise.all(ranking.slice(0, 3).map(async ([jid, total], i) => {
      let avatar = 'https://marin-api.cc.cd/templates/icone.jpg'
      try {
        avatar = await conn.profilePictureUrl(jid, 'image') || avatar
      } catch {}
      return {
        top: i + 1,
        avatar,
        tag: users[jid]?.name || tag(jid),
        score: total
      }
    }))

    const imageUrl = new URL(TOP_API)
    imageUrl.searchParams.set('topData', JSON.stringify(topData))
    imageUrl.searchParams.set('scoreMessage', 'Monedas:')
    imageUrl.searchParams.set('abbreviateNumber', 'false')

    const response = await fetch(imageUrl, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) {
      const detail = response.headers.get('content-type')?.includes('json')
        ? (await response.json()).error
        : `HTTP ${response.status}`
      throw new Error(detail || `HTTP ${response.status}`)
    }

    const image = Buffer.from(await response.arrayBuffer())
    if (!image.length || !String(response.headers.get('content-type')).includes('image')) {
      throw new Error('La API no devolvió una imagen válida')
    }

    await conn.sendMessage(m.chat, {
      text: caption,
      mentions: ranking.map(([jid]) => jid)
    }, { quoted: m })

    return conn.sendMessage(m.chat, {
      image,
      caption: '_TOP 3 del grupo_ 🏆',
      mentions: ranking.slice(0, 3).map(([jid]) => jid)
    }, { quoted: m })
  } catch (e) {
    console.error('❌ ricos canvafy:', e.message)
    return conn.sendMessage(m.chat, {
      text: caption,
      mentions: ranking.map(([jid]) => jid)
    }, { quoted: m })
  }
}

handler.command = ['leaderboard', 'lb', 'ricos', 'ranking']
handler.help = ['ricos']
handler.tags = ['eco']
handler.group = true

export default handler
