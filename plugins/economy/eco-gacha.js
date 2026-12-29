import fs from 'node:fs'
const catalog = JSON.parse(fs.readFileSync(new URL('../../lib/data/gacha-characters.json', import.meta.url), 'utf8'))
import { getTarget } from '../../lib/simple.js'
import { cuentaDe } from '../../lib/database.js'

const fmt = n => Math.max(0, Number(n) || 0).toLocaleString('es-PA')
const GROUP_ONLY = new Set(['rw','roll','rollwaifu','tirar','claim','reclamar','c','harem','coleccion','colección','miswaifus','claims','robwaifu','robarwaifu','vote','votar','gtop','gachatop','topwaifus','wtop','gseries','gserieslist','gsearch','gserieinfo','gsearchchar','personajebuscar','buscarchar','gacha'])
const aliases = ['givewaifu','regalar','delwaifu','favoritetop','resetclaimmsg','removerventa','gvt','topvotos','waifustop','setclaim','gacha','gachainfo','ginfo','infogacha','rw','roll','rollwaifu','tirar','claim','reclamar','c','harem','coleccion','colección','miswaifus','claims','charinfo','winfo','cinfo','waifuinfo','charimage','waifuimage','cimage','wimage','wshop','haremshop','tiendawaifus','buyc','buycharacter','buychar','robwaifu','robarwaifu','sell','vender','removesale','delclaimmsg','setclaimmsg','deletefav','delfav','deletewaifu','delchar','favboard','favtop','setfav','setfavourite','giveallharem','givechar','trade','intercambiar','vote','votar','gtop','gachatop','topwaifus','wtop','gseries','gserieslist','gsearch','gserieinfo','serieinfo','ainfo','animeinfo','serielist','slist','animelist','gsearchchar','personajebuscar','buscarchar','series','seriesinfo','waifusboard','top','votetop']
const find = q => {
  const s = String(q || '').trim().toLocaleLowerCase()
  if (!s) return null
  return catalog.find(c => String(c.id).toLowerCase() === s || c.name.toLowerCase() === s) ||
    catalog.find(c => c.name.toLowerCase().includes(s) || c.series.toLowerCase() === s)
}
const getState = chat => {
  chat.gacha ||= { characters: {}, rolls: {}, cooldowns: {}, favorites: {}, sales: {}, votes: {}, claimMessages: {}, trades: {} }
  const g = chat.gacha
  for (const k of ['characters','rolls','cooldowns','favorites','sales','votes','claimMessages','trades']) g[k] ||= {}
  return g
}
const display = jid => global.db?.data?.nombres?.[jid] || cuentaDe(jid)?.name || jid?.split('@')[0] || 'Usuario'
const imageFor = async character => {
  const tag = String(character.imageTag || '').trim().replace(/\s+/g, '_').replace(/[^\w-]/g, '')
  if (!tag) return null
  for (const url of [
    `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=80&tags=${encodeURIComponent(tag + ' rating:safe')}`,
    `https://danbooru.donmai.us/posts.json?limit=80&tags=${encodeURIComponent(tag + ' rating:g')}`
  ]) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } })
      if (!r.ok) continue
      const rows = await r.json()
      const safe = (Array.isArray(rows) ? rows : []).filter(x => ['s','g'].includes(String(x.rating).toLowerCase()) && /^https:\/\//.test(x.file_url || '') && /\.(jpg|jpeg|png|webp)(\?|$)/i.test(x.file_url || ''))
      if (!safe.length) continue
      const picked = safe[Math.floor(Math.random() * safe.length)].file_url
      const img = await fetch(picked, { signal: AbortSignal.timeout(7000) })
      if (!img.ok) continue
      const type = (img.headers.get('content-type') || '').split(';')[0]
      if (!['image/jpeg','image/png','image/webp'].includes(type)) continue
      const buffer = Buffer.from(await img.arrayBuffer())
      if (buffer.length <= 8 * 1024 * 1024) return buffer
    } catch {}
  }
  return null
}
const quotedId = m => m.quoted?.id || m.msg?.message?.extendedTextMessage?.contextInfo?.stanzaId || m.message?.extendedTextMessage?.contextInfo?.stanzaId
const mentionOf = m => m.mentionedJid?.[0] || m.msg?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || m.quoted?.sender

let handler = async (m, { conn, args, user, chat, usedPrefix }) => {
  const raw = String(m.text || '').trim()
  const command = (raw.startsWith(usedPrefix) ? raw.slice(usedPrefix.length).trim().split(/\s+/)[0] : '').toLowerCase()
  const a = args || []
  const query = a.join(' ').trim()
  const group = Boolean(m.isGroup)
  if (GROUP_ONLY.has(command) && !group) return m.reply('_Este comando solo funciona en grupos._')
  const g = getState(chat)
  const now = Date.now()
  const ensureChar = c => {
    const id = String(c.id)
    g.characters[id] ||= { owner: null, name: c.name, gender: c.gender, series: c.series, value: Number(c.value) || 100, claimedAt: 0 }
    return g.characters[id]
  }
  const owned = (jid, limit = 500) => Object.entries(g.characters).filter(([,v]) => v.owner === jid).sort((x,y) => y[1].value-x[1].value).slice(0,limit)
  const setOwner = (id, jid) => { const c = catalog.find(x => String(x.id) === String(id)); if (!c) return false; const s = ensureChar(c); s.owner = jid; s.claimedAt = now; return true }
  const help = () => m.reply(`🎴 *GACHA MARÍN*\n\n> ${usedPrefix}rw — tirar personaje (cada 5 min)\n> Responde a la tirada con ${usedPrefix}claim (90 s)\n> ${usedPrefix}harem [página] — colección\n> ${usedPrefix}charinfo <nombre> — ficha\n> ${usedPrefix}charimage <nombre> — imagen segura\n> ${usedPrefix}gsearch <serie> / ${usedPrefix}gseries — series\n> ${usedPrefix}sell <precio> <personaje> — vender\n> ${usedPrefix}wshop / ${usedPrefix}buychar <personaje>\n> ${usedPrefix}trade <tuyo> / <otro> @usuario\n> ${usedPrefix}robwaifu @usuario — intentar robar\n> ${usedPrefix}vote <personaje> — aumentar valor\n> ${usedPrefix}setfav <personaje> — proteger favorito\n> ${usedPrefix}gtop / ${usedPrefix}favboard — rankings\n> ${usedPrefix}givechar @usuario <personaje> — transferir\n> ${usedPrefix}gacha — estado y comandos`)
  if (['gacha','gachainfo','ginfo','infogacha'].includes(command)) {
    const total = Object.keys(g.characters).length
    return m.reply(`🎴 *GACHA MARÍN*\n\nCatálogo: *${catalog.length.toLocaleString()}* personajes\nPersonajes reclamados en este grupo: *${total}*\nTu colección: *${owned(m.sender).length}*\nTus monedas: *${fmt(user.coins)}*\n\nTirada: cada 5 min · Reclamo: 90 s\nUsa *${usedPrefix}rw* para comenzar.`)
  }
  if (['rw','roll','rollwaifu','tirar'].includes(command)) {
    const ready = Number(g.cooldowns['roll:'+m.sender] || 0)
    if (ready > now) return m.reply(`_Espera ${Math.ceil((ready-now)/1000)} segundos para volver a tirar._`)
    const available = catalog.filter(c => !g.characters[String(c.id)]?.owner)
    if (!available.length) return m.reply('_Ya no quedan personajes libres en este grupo._')
    const c = available[Math.floor(Math.random()*available.length)]
    ensureChar(c)
    g.cooldowns['roll:'+m.sender] = now + 5*60_000
    const caption = `🎴 *TIRADA GACHA*\n\n* ${c.name}*\nGénero: ${c.gender}\nSerie: ${c.series}\nValor: *${fmt(c.value)}*\n\nResponde a este mensaje con *${usedPrefix}claim* en 90 segundos. Protección del tirador: 15 segundos.`
    const img = await imageFor(c)
    const sent = img ? await conn.sendMessage(m.chat,{image:img,caption},{quoted:m}) : await conn.sendMessage(m.chat,{text:caption+'\n\n_No se encontró imagen segura; puedes reclamarla igualmente._'},{quoted:m})
    g.rolls[sent.key.id] = { characterId:String(c.id), user:m.sender, expires:now+90_000, protectedUntil:now+15_000 }
    return
  }
  if (['claim','reclamar','c'].includes(command)) {
    const id = quotedId(m), roll = g.rolls[id]
    if (!roll) return m.reply(`_Responde al mensaje de una tirada con ${usedPrefix}claim._`)
    if (roll.expires < now) { delete g.rolls[id]; return m.reply('_El tiempo para reclamar terminó._') }
    const state = g.characters[roll.characterId]
    const c = catalog.find(x=>String(x.id)===roll.characterId)
    if (!c || !state || state.owner) return m.reply('_Este personaje ya fue reclamado._')
    if (roll.user !== m.sender && roll.protectedUntil > now) return m.reply(`_El personaje está protegido durante ${Math.ceil((roll.protectedUntil-now)/1000)} segundos._`)
    state.owner = m.sender; state.claimedAt = now; delete g.rolls[id]
    const custom = g.claimMessages[m.sender]
    return m.reply(custom ? custom.replaceAll('€user',display(m.sender)).replaceAll('€character',c.name) : `🎀 *${c.name}* ahora forma parte de tu colección, ${display(m.sender)}.`)
  }
  if (['harem','coleccion','colección','miswaifus','claims'].includes(command)) {
    const target = mentionOf(m) || m.sender, page = Math.max(1,parseInt(a[0])||1), list = owned(target)
    if (!list.length) return m.reply(`_${display(target)} todavía no tiene personajes. Usa ${usedPrefix}rw._`)
    const size=12, pages=Math.ceil(list.length/size), rows=list.slice((page-1)*size,page*size)
    if (page>pages) return m.reply(`_Esa página no existe. Total: ${pages}._`)
    return m.reply(`🎴 *COLECCIÓN DE ${display(target)}* · ${list.length}\n\n`+rows.map(([id,c],i)=>`> ${(page-1)*size+i+1}. *${c.name}* · ${fmt(c.value)}${g.favorites[target]===id?' ★':''}`).join('\n')+`\n\nPágina ${page}/${pages} · ${usedPrefix}harem ${page+1}`)
  }
  if (['charinfo','winfo','cinfo','waifuinfo','gsearchchar','personajebuscar','buscarchar'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_No encontré ese personaje en el catálogo._')
    const s=ensureChar(c)
    return m.reply(`🎴 *${c.name}*\nSerie: *${c.series}*\nGénero: *${c.gender}*\nValor: *${fmt(s.value)}*\nEstado: *${s.owner?display(s.owner):'Libre'}*`)
  }
  if (['charimage','waifuimage','cimage','wimage'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_Indica un personaje válido._')
    const img=await imageFor(c); if(!img) return m.reply('_No encontré una imagen segura para ese personaje._')
    return conn.sendMessage(m.chat,{image:img,caption:`* ${c.name}*\nSerie: ${c.series}`},{quoted:m})
  }
  if (['sell','vender'].includes(command)) {
    const price=Number(a[0]), c=find(a.slice(1).join(' '))
    if(!Number.isSafeInteger(price)||price<1||price>100_000_000||!c) return m.reply(`_Usa: ${usedPrefix}sell <precio> <personaje>._`)
    const s=ensureChar(c); if(s.owner!==m.sender) return m.reply('_Solo puedes vender personajes de tu colección._')
    if(g.favorites[m.sender]===String(c.id)) return m.reply('_Quita el favorito antes de venderlo._')
    g.sales[String(c.id)]={seller:m.sender,price,expires:now+3*86400_000}
    return m.reply(`_Pusiste a *${c.name}* en venta por *${fmt(price)} monedas*._`)
  }
  if (['wshop','haremshop','tiendawaifus'].includes(command)) {
    const sales=Object.entries(g.sales).filter(([,s])=>s.expires>now)
    if(!sales.length) return m.reply('_No hay personajes en venta en este grupo._')
    return m.reply('🛍️ *TIENDA GACHA*\n\n'+sales.map(([id,s])=>{const c=catalog.find(x=>String(x.id)===id);return c?`> *${c.name}* · ${fmt(s.price)} monedas · ${display(s.seller)}`:''}).filter(Boolean).join('\n')+`\n\nCompra con ${usedPrefix}buychar <personaje>`)
  }
  if (['buyc','buycharacter','buychar'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_Indica el personaje que quieres comprar._')
    const id=String(c.id), sale=g.sales[id], s=ensureChar(c)
    if(!sale||sale.expires<now||s.owner!==sale.seller) return m.reply('_Ese personaje no está en venta._')
    if(sale.seller===m.sender) return m.reply('_No puedes comprar tu propio personaje._')
    if((Number(user.coins)||0)<sale.price) return m.reply(`_Cuesta ${fmt(sale.price)} monedas y tienes ${fmt(user.coins)}._`)
    const seller=cuentaDe(sale.seller); if(!seller) return m.reply('_No se pudo localizar la cuenta del vendedor._')
    user.coins-=sale.price; seller.coins=(Number(seller.coins)||0)+sale.price
    s.owner=m.sender; s.claimedAt=now; delete g.sales[id]
    return m.reply(`_Compraste *${c.name}* por *${fmt(sale.price)} monedas*. El pago fue transferido a ${display(sale.seller)}._`)
  }
  if (['removesale','removerventa'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_Indica el personaje que quieres retirar de la venta._')
    const sale=g.sales[String(c.id)]; if(!sale||sale.seller!==m.sender) return m.reply('_No tienes esa venta._')
    delete g.sales[String(c.id)]; return m.reply(`_Retiraste a *${c.name}* de la tienda._`)
  }
  if (['setfav','setfavourite'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_Indica un personaje válido._')
    if(g.characters[String(c.id)]?.owner!==m.sender) return m.reply('_Solo puedes elegir un personaje de tu colección._')
    g.favorites[m.sender]=String(c.id); return m.reply(`_★ *${c.name}* ahora es tu favorito y queda protegido contra robos._`)
  }
  if (['deletefav','delfav'].includes(command)) {
    if(!g.favorites[m.sender]) return m.reply('_No tienes un favorito seleccionado._')
    delete g.favorites[m.sender]; return m.reply('_Tu favorito fue eliminado._')
  }
  if (['robwaifu','robarwaifu'].includes(command)) {
    const target=getTarget(m,''); if(!target||target===m.sender) return m.reply('_Menciona a la persona a quien quieres robar._')
    const ready=Number(g.cooldowns['rob:'+m.sender]||0); if(ready>now) return m.reply(`_Espera ${Math.ceil((ready-now)/60000)} minutos._`)
    g.cooldowns['rob:'+m.sender]=now+3*3600_000
    const candidates=owned(target).filter(([id])=>g.favorites[target]!==id)
    if(!candidates.length) return m.reply('_Esa persona no tiene personajes disponibles para robar._')
    if(Math.random()>=0.4) return m.reply(`_${display(target)} defendió su colección. El robo falló._`)
    const [id,c]=candidates[Math.floor(Math.random()*candidates.length)]; g.characters[id].owner=m.sender
    return m.reply(`_Robaste a *${c.name}* de la colección de ${display(target)}._`)
  }
  if (['vote','votar'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_Indica un personaje válido._')
    const id=String(c.id), s=ensureChar(c); if(s.owner!==m.sender) return m.reply('_Solo el dueño puede votar por ese personaje._')
    const key=m.sender+':'+id, ready=Number(g.votes[key]||0); if(ready>now) return m.reply(`_Ya votaste. Vuelve en ${Math.ceil((ready-now)/3600000)} horas._`)
    g.votes[key]=now+24*3600_000; s.value+=100
    return m.reply(`_Tu voto aumentó el valor de *${c.name}* a *${fmt(s.value)}*._`)
  }
  if (['gtop','gachatop','topwaifus','wtop','top','votetop','gvt','topvotos'].includes(command)) {
    const top=Object.entries(g.characters).filter(([,c])=>c.owner).sort((a,b)=>b[1].value-a[1].value).slice(0,10)
    if(!top.length) return m.reply('_Todavía no hay personajes reclamados en este grupo._')
    return m.reply('🏆 *TOP GACHA DEL GRUPO*\n\n'+top.map(([id,c],i)=>`> ${i+1}. *${c.name}* · ${fmt(c.value)} · ${display(c.owner)}`).join('\n'))
  }
  if (['favboard','favtop','favoritetop'].includes(command)) {
    const rows=Object.entries(g.favorites).map(([jid,id])=>({jid,id,c:g.characters[id]})).filter(x=>x.c).sort((a,b)=>b.c.value-a.c.value).slice(0,10)
    if(!rows.length) return m.reply('_Todavía no hay favoritos seleccionados._')
    return m.reply('★ *TOP FAVORITOS*\n\n'+rows.map((x,i)=>`> ${i+1}. *${x.c.name}* · ${display(x.jid)}`).join('\n'))
  }
  if (['givechar','givewaifu','regalar','giveallharem'].includes(command)) {
    const target=getTarget(m,''); if(!target||target===m.sender) return m.reply('_Menciona a quien recibirá los personajes._')
    if(command==='giveallharem') {
      if(String(a[0]).toLowerCase()==='confirmar') {
        if(g.giveAllPending?.[m.sender]?.target!==target || g.giveAllPending[m.sender].expires<now) return m.reply('_No hay una transferencia masiva pendiente para confirmar._')
        const list=owned(m.sender); for(const [id] of list) g.characters[id].owner=target
        delete g.giveAllPending[m.sender]
        return m.reply(`_Transferiste ${list.length} personajes a ${display(target)}._`)
      }
      const list=owned(m.sender); if(!list.length) return m.reply('_No tienes personajes para transferir._')
      g.giveAllPending ||= {}; g.giveAllPending[m.sender]={target,expires:now+60_000}
      return m.reply(`_¿Seguro que quieres transferir tus ${list.length} personajes a ${display(target)}? Vuelve a mencionarlo con *${usedPrefix}giveallharem confirmar* en 60 segundos._`)
    }
    const c=find(a.filter(x=>!x.startsWith('@')).join(' ')); if(!c) return m.reply('_Indica el personaje después de mencionar al destinatario._')
    const s=ensureChar(c); if(s.owner!==m.sender) return m.reply('_Ese personaje no está en tu colección._')
    s.owner=target; delete g.sales[String(c.id)]
    return m.reply(`_Transferiste *${c.name}* a ${display(target)}._`)
  }
  if (['trade','intercambiar'].includes(command)) {
    if(String(a[0]).toLowerCase()==='aceptar') {
      const offer=g.trades[m.chat]; if(!offer||offer.expires<now) return m.reply('_No hay intercambio pendiente._')
      if(offer.to!==m.sender) return m.reply('_Solo la persona invitada puede aceptar._')
      if(g.characters[offer.give]?.owner!==offer.from||g.characters[offer.want]?.owner!==offer.to) return m.reply('_El intercambio ya no es válido._')
      g.characters[offer.give].owner=offer.to; g.characters[offer.want].owner=offer.from; delete g.trades[m.chat]
      return m.reply('_Intercambio completado._')
    }
    const target=getTarget(m,''); const parts=query.replace(/@\S+/g,'').split('/').map(x=>x.trim())
    const give=find(parts[0]), want=find(parts[1])
    if(!target||!give||!want||String(give.id)===String(want.id)) return m.reply(`_Usa: ${usedPrefix}trade <tu personaje> / <personaje del otro> y menciona al dueño._`)
    if(g.characters[String(give.id)]?.owner!==m.sender||g.characters[String(want.id)]?.owner!==target) return m.reply('_Cada persona debe ser dueña del personaje que ofrece._')
    g.trades[m.chat]={from:m.sender,to:target,give:String(give.id),want:String(want.id),expires:now+60_000}
    return m.reply(`_${display(m.sender)} propone intercambiar *${give.name}* por *${want.name}*. ${display(target)} debe responder ${usedPrefix}trade aceptar en 60 segundos._`)
  }
  if (['serieinfo','ainfo','animeinfo','gsearch','gserieinfo'].includes(command)) {
    const rows=catalog.filter(c=>c.series.toLowerCase().includes(query.toLowerCase()))
    if(!query||!rows.length) return m.reply('_Indica una serie válida._')
    return m.reply(`🎴 *SERIE: ${rows[0].series}* · ${rows.length} personajes\n\n`+rows.slice(0,20).map((c,i)=>`> ${i+1}. *${c.name}* · ${fmt(g.characters[String(c.id)]?.value ?? c.value)}`).join('\n'))
  }
  if (['waifusboard','waifustop'].includes(command)) {
    const page=Math.max(1,parseInt(a[0])||1), size=10
    const rows=[...catalog].sort((x,y)=>Number(y.value||0)-Number(x.value||0)).slice((page-1)*size,page*size)
    if(!rows.length) return m.reply('_No hay personajes en el catálogo._')
    return m.reply('🏆 *TOP DE VALOR DEL CATÁLOGO*\\n\\n'+rows.map((x,i)=>\`> ${(page-1)*size+i+1}. *${x.name}* · ${fmt(x.value)}\`).join('\\n')+\`\\n\\nPágina ${page}\`)
  }
  if (['serielist','slist','animelist','gseries','gserieslist','series','seriesinfo'].includes(command)) {
    const map=new Map(); for(const c of catalog) map.set(c.series,(map.get(c.series)||0)+1)
    const rows=[...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice((Math.max(1,parseInt(a[0])||1)-1)*20,Math.max(1,parseInt(a[0])||1)*20)
    return m.reply('📚 *SERIES DEL CATÁLOGO*\n\n'+rows.map(([name,total])=>`> *${name}* · ${total} personajes`).join('\n')+`\n\nBusca una serie con ${usedPrefix}gsearch <serie>`)
  }
  if (['setclaimmsg','setclaim'].includes(command)) {
    if(!query) return m.reply(`_Usa: ${usedPrefix}setclaimmsg <mensaje>. Variables: €user y €character._`)
    g.claimMessages[m.sender]=query; return m.reply('_Mensaje de reclamo personalizado guardado._')
  }
  if (['delclaimmsg','resetclaimmsg'].includes(command)) {
    delete g.claimMessages[m.sender]; return m.reply('_Mensaje de reclamo personalizado eliminado._')
  }
  if (['deletewaifu','delchar','delwaifu'].includes(command)) {
    const c=find(query); if(!c) return m.reply('_Indica un personaje válido._')
    const s=ensureChar(c); if(s.owner!==m.sender) return m.reply('_Ese personaje no está en tu colección._')
    s.owner=null; s.claimedAt=0; delete g.sales[String(c.id)]; return m.reply(`_Liberaste a *${c.name}* en este grupo._`)
  }
    return help()
}

handler.command = new RegExp('^(?:' + aliases.join('|') + ')$', 'i')
handler.help = ['gacha','rw','claim','harem','charinfo','sell','wshop','buychar','robwaifu','vote','gtop']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0

export default handler
