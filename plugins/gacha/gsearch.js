import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["serieinfo","ainfo","animeinfo","gsearch","gserieinfo"]
handler.help = ["serieinfo"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
