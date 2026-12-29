import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["gtop","gachatop","topwaifus","wtop","votetop","gvt","topvotos"]
handler.help = ["gtop"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
