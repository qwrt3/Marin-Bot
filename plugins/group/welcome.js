let handler = async (m, { text, command, chat }) => {
  if (!text) {
    return m.reply('_Escribe el mensaje que quieres guardar._\n_Puedes usar @user para mencionar al usuario y @group para mencionar el nombre del grupo._')
  }

  if (command === 'setwelcome') {
    chat.welcomeMessage = text
    return m.reply('_El mensaje de bienvenida se ha guardado correctamente._')
  }

  chat.byeMessage = text
  return m.reply('_El mensaje de despedida se ha guardado correctamente._')
}

handler.command = ['setwelcome', 'setbye']
handler.registered = false
handler.group = true
handler.admin = true

handler.help = ["setwelcome <mensaje>","setbye <mensaje>"]
handler.tags = ["group"]

handler.desc = 'Configura los mensajes de bienvenida y despedida del grupo.'

export default handler
