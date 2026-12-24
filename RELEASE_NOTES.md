Corrige el aviso de versión nueva: fallaba con «Can not get version info» cuando la red había agotado las consultas que GitHub permite por hora. Ahora no depende de ese límite, tampoco al descargar.

## Novedades de la 6.12

- **Seleccionar varios equipos** con Ctrl, Mayús o Ctrl + A, para conectarlos, moverlos, arrastrarlos o borrarlos juntos. Funciona en las dos interfaces.
- **Copias de configuración** de switches, routers y firewalls, con fecha, y comparación de los cambios entre dos copias. Está en la barra de abajo de la interfaz Simple, en el clic derecho de cada equipo y en el de cada pestaña.
  - Trae 20 tipos de equipo conocidos: Cisco, Huawei, Extreme, Aruba, HPE, Juniper, MikroTik, Fortinet y más. Puedes **añadir tus propias marcas**.
  - Siempre muestra los comandos antes de escribirlos. Si el equipo los rechaza o se corta a medias, no guarda nada.
  - Se guardan cifradas en este PC. Incluirlas en la copia de GitHub es opcional.
- **Nueva sesión** más sencilla en la interfaz Simple: lo habitual a la vista y el resto en «Más opciones».
- Ya no se puede guardar un equipo SSH sin IP ni nombre.

| Sistema | Archivo |
|---|---|
| Windows | `win-x64-installer.exe` |
| Mac con chip Apple | `mac-arm64.dmg` |
| Mac con Intel | `mac-x64.dmg` |
| Debian, Ubuntu | `linux-amd64.deb` |
| Fedora, RHEL, openSUSE | `linux-x86_64.rpm` |
| Otros Linux | `linux-x86_64.AppImage` |

Los instaladores no están firmados. En Windows: **Más información → Ejecutar de todas formas**. En Mac: abre la app una vez y luego autorízala en **Ajustes → Privacidad y seguridad → Abrir igualmente**.
