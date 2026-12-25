<img src="src/brand/linux/128x128.png" width="96" alt="">

# jmterm

Cliente de terminal, SSH y SFTP para Windows, Linux y Mac.

> **Versión modificada no oficial de [electerm](https://github.com/electerm/electerm)**, creado por [ZHAO Xudong](https://github.com/zxdong262). Este proyecto no está afiliado a su autor ni cuenta con su respaldo. Los fallos de jmterm se comunican [aquí](https://github.com/jmtorresr/jmterm/issues), no en electerm.
>
> *Unofficial modified version of electerm, not affiliated with or endorsed by its author.*

## Descargar

[Última versión](https://github.com/jmtorresr/jmterm/releases/latest)

| Sistema | Archivo |
|---|---|
| Windows | `win-x64-installer.exe` |
| Mac con chip Apple | `mac-arm64.dmg` |
| Mac con Intel | `mac-x64.dmg` |
| Debian, Ubuntu | `linux-amd64.deb` |
| Fedora, RHEL, openSUSE | `linux-x86_64.rpm` |
| Otros Linux | `linux-x86_64.AppImage` |

Los instaladores no están firmados, así que el sistema avisa la primera vez:

- **Windows:** Más información → Ejecutar de todas formas.
- **Mac:** abre la app una vez y autorízala en Ajustes → Privacidad y seguridad → Abrir igualmente.

## Qué añade a electerm

- **Buscador rápido** (`Ctrl+Shift+K`): encuentra un equipo por nombre, IP, usuario o carpeta.
- **Equipos de producción:** se marcan en rojo y piden confirmación antes de enviar un comando a varias terminales.
- **Interfaz Simple, opcional:** una barra, un panel con equipos y archivos, y la terminal. Se elige en Ajustes. Con pantalla de inicio, iconos por tipo de equipo, comandos por marca y colores en la terminal.
- **Copias de configuración** de switches, routers y firewalls, con fecha y comparación. Trae las marcas más conocidas y puedes añadir las tuyas.
- **Contraseñas con nombre**, compartidas por muchos servidores y cambiadas en un solo sitio.
- **Copias de configuración de una carpeta entera**, con lo que cambió en cada equipo.
- **Herramientas de red:** ping, puertos, ruta y Wake on LAN.
- **Envío de archivos a los equipos** por TFTP o FTP, con el comando de cada marca.
- **Selección de varios equipos** con Ctrl y Mayús.
- **Copias cifradas en GitHub:** una al día en tu repositorio privado, con historial y restauración.
- **Interfaz más clara:** barra lateral con textos, y nombre y dirección separados en la lista de equipos.

## Tus datos

En Windows, jmterm usa la misma carpeta que electerm (`%APPDATA%\electerm`) y conserva sus sesiones, así que no conviene tener los dos instalados. En Linux y Mac usa una carpeta propia.

## Desarrollo

Requiere Node.js 24.

```bash
npm ci --legacy-peer-deps
npm run lint
npm run test-unit-ci
npm run b
node src/build/bin/build-release.js win-x64-installer.exe
```

Para publicar una versión: cambia `version` en `package.json`, actualiza `RELEASE_NOTES.md` y sube una etiqueta `vX.Y.Z` con el mismo número. GitHub compila los instaladores y la app avisa de la actualización.

## Licencia

[MIT](LICENSE). Copyright del proyecto original: ZHAO Xudong.
