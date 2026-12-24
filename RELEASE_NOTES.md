Corrige errores de la 6.11.0:

- **Ajustes** no se abría con la interfaz Simple activada.
- Al cambiar de interfaz con un equipo conectado, sus archivos dejaban de abrirse.
- «Seguir la carpeta de la terminal» podía escribir un script en la consola de equipos que no son Linux, como los switches. Ahora, si el equipo no dice qué shell usa, no se le escribe nada.
- Con un equipo de solo archivos, el panel decía que no tenía archivos.

## Novedades de la 6.11

Nueva interfaz **Simple**, opcional. La de siempre sigue igual y es la que verás al actualizar.

Para probarla: **Ajustes → Interfaz → Simple**. Para volver: **⚙ → Volver a la interfaz Clásica**. Las dos usan los mismos equipos, temas y copias.

- Una barra arriba: nueva sesión, buscar equipo o IP, dividir la pantalla y escribir en todas las terminales.
- Un panel a la izquierda con dos pestañas: **Equipos** y **Archivos**.
- Doble clic para conectar y clic derecho para todo lo demás.
- Al conectar se abre solo la terminal. Los archivos se conectan cuando entras en **Archivos**, porque hay equipos que no admiten las dos cosas a la vez. Si las quieres juntas, activa **Abrir los archivos al conectar**.
- «Escribir en todas» pide confirmación si hay equipos de producción, y se apaga sola si abres otro.

| Sistema | Archivo |
|---|---|
| Windows | `win-x64-installer.exe` |
| Mac con chip Apple | `mac-arm64.dmg` |
| Mac con Intel | `mac-x64.dmg` |
| Debian, Ubuntu | `linux-amd64.deb` |
| Fedora, RHEL, openSUSE | `linux-x86_64.rpm` |
| Otros Linux | `linux-x86_64.AppImage` |

Los instaladores no están firmados. En Windows: **Más información → Ejecutar de todas formas**. En Mac: abre la app una vez y luego autorízala en **Ajustes → Privacidad y seguridad → Abrir igualmente**.
