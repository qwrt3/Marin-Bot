import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["removesale","removerventa"]
handler.help = ["removesale"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
