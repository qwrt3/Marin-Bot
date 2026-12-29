import { executeGacha } from '../../lib/gacha.js'

const handler = (m, ctx) => executeGacha(m, ctx, ctx.command)

handler.command = ["serielist","slist","animelist","gseries","gserieslist","series","seriesinfo"]
handler.help = ["serielist"]
handler.tags = ['gacha']
handler.registered = true
handler.exp = 0

export default handler
