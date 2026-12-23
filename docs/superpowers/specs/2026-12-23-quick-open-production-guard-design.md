# Buscador rápido y protección de producción

**Para qué:** dejar MobaXterm. Uso solo de terminal, con varios servidores:
llegar antes a cada uno y no ejecutar por error un comando en producción.

## Enfoques

- **Mejoras pequeñas y separadas dentro de electerm (elegido).** Se notan a
  diario y se pueden ofrecer al proyecto original.
- X11 integrado en Windows: aplazado, no se usan programas gráficos remotos.
- Aplicación nueva desde cero: descartada, electerm ya cubre casi todo.

## Buscador rápido

- `Ctrl+Shift+K` (`Cmd+Shift+K` en Mac), modificable en los ajustes de atajos.
  No se usa `Ctrl+K` porque en la terminal borra hasta el final de la línea.
- Busca por nombre, IP o host, usuario, descripción y carpeta. Todas las
  palabras deben coincidir; ignora mayúsculas y acentos.
- Flechas para moverse, `Enter` conecta, `Esc` cierra.
- Muestra la carpeta y si el servidor es de producción.

## Protección de producción

- Una carpeta se marca desde su menú en la barra lateral. Las subcarpetas lo
  heredan.
- Sus pestañas y sus filas del árbol llevan una franja roja.
- Enviar un comando a dos o más terminales, si alguna es de producción, pide
  confirmar mostrando el comando y los servidores. El foco está en Cancelar.
- Vías cubiertas: entrada múltiple, "ejecutar en terminales" (historial y
  comandos rápidos) y escritura simultánea.
- Escritura simultánea: se confirma al activarla. Una terminal de producción
  no confirmada no recibe nada hasta que se vuelva a activar.

## Decisiones propias

- Una sesión sin marcador de origen (historial, conexión rápida) cuenta como
  producción si su host, puerto y tipo coinciden con un servidor de producción.
- Si la sesión viene de un marcador, manda la carpeta de ese marcador.

## Fuera de alcance

Comandos a una sola terminal, el agente de IA y MCP (tienen sus propios
permisos), los disparadores automáticos y X11.
