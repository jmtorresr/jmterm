Copias de seguridad cifradas en GitHub, desde **Sincro**.

- Cada copia incluye equipos, carpetas, contraseñas, comandos y ajustes. Se cifra en tu equipo antes de subirla.
- Solo acepta repositorios privados.
- Copia automática una vez al día si hay cambios. Se guardan las 30 últimas.
- Al restaurar ves qué va a cambiar, y antes se guarda una copia de lo que tienes.
- Para pasar todo a otro equipo: instala jmterm, conecta el repositorio y restaura.

Si olvidas la contraseña de cifrado, las copias no se pueden abrir. Los archivos de claves SSH que tengas en el disco no se incluyen, solo su ruta.

| Sistema | Archivo |
|---|---|
| Windows | `win-x64-installer.exe` |
| Mac con chip Apple | `mac-arm64.dmg` |
| Mac con Intel | `mac-x64.dmg` |
| Debian, Ubuntu | `linux-amd64.deb` |
| Fedora, RHEL, openSUSE | `linux-x86_64.rpm` |
| Otros Linux | `linux-x86_64.AppImage` |

Los instaladores no están firmados. En Windows: **Más información → Ejecutar de todas formas**. En Mac: abre la app una vez y luego autorízala en **Ajustes → Privacidad y seguridad → Abrir igualmente**.
