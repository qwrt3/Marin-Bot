> [!NOTE]
> **Actualizando el bot para la version V2.**
> 
<div align='center'> 
  
### MARIN BOT `V2` 

<p align="center">
<img src="./src/img/marin.gif" />
<p/>
  
</div>

<div align="center">
  
![Author](https://img.shields.io/badge/Marin-Bot-black?style=for-the-badge&logo=whatsApp)
![Version](https://img.shields.io/badge/Version-2.0-ff69b4?style=for-the-badge&labelColor=black)
[![WhatsApp](https://img.shields.io/badge/CHANNEL-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb8luQW7tkjDFECAgn07)
[![WhatsApp](https://img.shields.io/badge/Support-2CA5E0?style=for-the-badge&logo=whatsapp&logoColor=white)](https://wa.me/50764866337)
[![WhatsApp](https://img.shields.io/badge/GROUP-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://chat.whatsapp.com/KImDEkKixQRCGy4S6QBYxE?s=cl&p=i&iam=2)

</div>

### Descripción

Marin Bot es un bot multifuncional para WhatsApp impulsado por la librería `Baileys`. Está diseñado para automatizar tareas, entretener y llevar la gestión de tus chats y grupos al siguiente nivel con herramientas rápidas y versátiles.

---

### Marin API
<div align="center">
  <img src="https://marin-api.cc.cd/templates/Logo.jpg" height="100" width="100">
  <p>Enlace <a href="https://marin-api.cc.cd">Marin API </a></p>
</div>

---

### Despliegue en BoxMineWorld

<div align="center">
  <img src="https://boxmineworld.com/images/Logo.png" height="150" width="150">
</div>
<details>
  <summary><b>:paperclip: Enlaces Importantes</b></summary>


- **Sitio Web:** [https://boxmineworld.com](https://boxmineworld.com)  
- **Área de Clientes:** [https://dash.boxmineworld.com](https://dash.boxmineworld.com)  
- **Panel de Control:** [https://panel.boxmineworld.com](https://panel.boxmineworld.com)  
- **Documentación:** [https://docs.boxmineworld.com](https://docs.boxmineworld.com)  
- **Comunidad de Discord:** [¡Únete aquí!](https://discord.gg/84qsr4v)

</details>


---

### Creador

<div align="center">
  <a href="https://github.com/qwrt3">
    <img src="https://github.com/qwrt3.png" width="110" height="110" alt="lzzin.xyz" />
  </a>
</div>


---


## Vinculación web y sesiones de sub-bots

La vinculación desde Marin-Sockets ahora reutiliza el mismo flujo de `lib/subbot.js` que usan los sub-bots del bot:

- Baileys crea la sesión con `useMultiFileAuthState` dentro de `sessions/subs/<numero>`.
- El código se solicita dentro del evento `connection.update` cuando Baileys entrega el QR, igual que en el flujo de sub-bots.
- Las sesiones se restauran con `restoreAllSubs()` al iniciar el bot principal.
- El endpoint web no mantiene un segundo sistema de autenticación independiente.

Si el número ya tiene credenciales de sub-bot guardadas, el servidor no crea otra sesión duplicada. Debes reutilizar esa sesión o eliminarla de forma intencional antes de volver a vincular.

La vinculación web continúa expuesta a través del proxy HTTPS de Marín API. Los límites de frecuencia de WhatsApp siguen aplicando; no solicites códigos repetidamente si WhatsApp devuelve un error de límite.
