let handler = async (m, { conn }) => {
  const start = Date.now()
  const sent = await m.reply('\`\`\`🏓 Calculando ping...\`\`\`')
  const latency = Date.now() - start
  await conn.sendMessage(m.chat, {
    text: ` 🌿  \`Ping :\` \`\`\`${latency}ms\`\`\`\ `,
    edit: sent.key
  }, { quoted: m })
}

handler.command = ['ping', 'p']
handler.help = ['ping']
handler.tags = ['main']

handler.desc = 'Comprueba que el bot esté activo y muestra su tiempo de respuesta.'

export default handler
