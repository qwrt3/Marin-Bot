import { tag, isBotJid } from '../../lib/simple.js'

const maximo = 10
const medallas = ['🥇', '🥈', '🥉']

let handler = async (m, { conn }) => {
  if (!m.isGroup) return m.reply(global.messages.group)

  const users = global.db.data.users
  const miembros = new Set((m.participants || []).flatMap(p => [p.id, p.jid, p.phoneNumber]).filter(Boolean).map(j => m.pn(j)))

  const ranking = [...miembros]
    .filter(jid => !isBotJid(conn, jid) && users[jid]?.registered)
    .map(jid => [jid, (users[jid].coins || 0) + (users[jid].bank || 0)])
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maximo)

  if (!ranking.length) return m.reply('_Nadie en este grupo tiene monedas todavía._')

  const [primerJid, primerDinero] = ranking[0]
  const primerNombre = users[primerJid]?.name || tag(primerJid)
  const base = global.api.marin.url.replace(/\\/+$/, '')
  const imageUrl = new URL(`${base}/api/generate/rank`)
  imageUrl.searchParams.set('apiKey', global.api.marin.key)
  imageUrl.searchParams.set('name', primerNombre)
  imageUrl.searchParams.set('money', String(primerDinero))
  imageUrl.searchParams.set('rank', '1')

  try {
    const response = await fetch(imageUrl, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    let image

    if (contentType.includes('json')) {
      const result = await response.json()
      const url = result?.data?.url || result?.data?.image || result?.url || result?.image
      if (!url) throw new Error('La API no devolvió la imagen del ranking')
      const imageResponse = await fetch(new URL(url, base), { signal: AbortSignal.timeout(60000) })
      if (!imageResponse.ok) throw new Error(`HTTP ${imageResponse.status}`)
      image = Buffer.from(await imageResponse.arrayBuffer())
    } else {
      image = Buffer.from(await response.arrayBuffer())
    }

    if (!image.length) throw new Error('La imagen llegó vacía')

    await conn.sendMessage(m.chat, {
      image,
      caption: `🏆 *TOP RICOS — PRIMER LUGAR*\\n\\n👑 *${primerNombre}*\\n💰 *${primerDinero.toLocaleString('en-US')}* monedas`
    }, { quoted: m })
  } catch (e) {
    console.error('❌ ricos rank:', e.message)
    return m.reply('_No se pudo generar la imagen del primer lugar._')
  }

  const lineas = ranking.map(([jid, total], i) => `- _${i + 1}. *${tag(jid)}* 💰 *${total}* monedas_ ${medallas[i] || ''}`.trimEnd())
  return m.reply(`_Los más ricos del grupo 💰 :_\\n\\n${lineas.join('\\n')}`, { mentions: ranking.map(([jid]) => jid) })
}

handler.command = ['leaderboard', 'lb', 'ricos', 'ranking']
handler.help = ['ricos']
handler.tags = ['eco']

export default handler
