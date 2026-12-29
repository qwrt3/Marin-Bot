import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["charinfo","winfo","cinfo","waifuinfo","gsearchchar","personajebuscar","buscarchar"]
handler.help = ["charinfo"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
