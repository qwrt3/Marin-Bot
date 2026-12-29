import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["trade","intercambiar"]
handler.help = ["trade"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
