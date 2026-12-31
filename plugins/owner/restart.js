import { spawn } from 'child_process'

let handler = async (m) => {
  await m.reply('「❀」 Reiniciando El Bot....')

  setTimeout(() => {
    if (process.env.pm_id === undefined) {
      spawn(process.argv[0], process.argv.slice(1), { cwd: process.cwd(), stdio: 'inherit' })
    }
    process.exit(0)
  }, 3000)
}

handler.command = ['rei', 'restart']
handler.owner = true

handler.help = ["rei","restart"]
handler.tags = ["owner"]

handler.desc = 'Reinicia el proceso del bot.'

export default handler
