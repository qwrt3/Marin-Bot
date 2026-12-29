import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["givechar","givewaifu","giveallharem"]
handler.help = ["givechar"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
