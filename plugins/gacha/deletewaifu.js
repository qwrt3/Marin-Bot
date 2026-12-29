import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["deletewaifu","delchar","delwaifu"]
handler.help = ["deletewaifu"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
