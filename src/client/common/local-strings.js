/**
 * Strings the electerm-locales package does not ship yet. window.translate
 * reads them after the package, so a key added there later wins.
 */

const en = {
  quickOpen: 'Quick open',
  quickOpenPlaceholder: 'Name, IP, user or folder',
  quickOpenEmpty: 'No server matches',
  production: 'Production',
  markProduction: 'Mark as production',
  unmarkProduction: 'Remove production mark',
  productionConfirmTitle: 'This includes production servers',
  productionConfirmCommand: 'This command will run in all of these terminals:',
  productionConfirmBroadcast: 'Everything you type will also go to all of these terminals:',
  productionConfirmRun: 'Run in all',
  productionConfirmEnable: 'Type in all',
  showAddressInTab: 'Show the address in the tab title',
  sideServers: 'Servers',
  sideConnect: 'Connect',
  sideNew: 'New',
  sideThemes: 'Themes',
  sideSync: 'Sync',
  sideTransfers: 'Transfers',
  sideHide: 'Hide',
  paneFiles: 'Files',
  splitShort: 'Split',
  broadcastShort: 'Type in all',
  batchInputTrigger: 'Send a command to several terminals',
  basedOnElecterm: 'Based on electerm',
  electermAuthor: 'Author of electerm',
  unofficialNotice: 'Unofficial modified version of electerm. Not affiliated with its author.'
}

const es = {
  quickOpen: 'Buscador rápido',
  quickOpenPlaceholder: 'Nombre, IP, usuario o carpeta',
  quickOpenEmpty: 'Ningún servidor coincide',
  production: 'Producción',
  markProduction: 'Marcar como producción',
  unmarkProduction: 'Quitar marca de producción',
  productionConfirmTitle: 'Incluye servidores de producción',
  productionConfirmCommand: 'Este comando se ejecutará en todas estas terminales:',
  productionConfirmBroadcast: 'Todo lo que escribas llegará también a todas estas terminales:',
  productionConfirmRun: 'Ejecutar en todas',
  productionConfirmEnable: 'Escribir en todas',
  showAddressInTab: 'Mostrar la dirección en el título de la pestaña',
  sideServers: 'Equipos',
  sideConnect: 'Conectar',
  sideNew: 'Nuevo',
  sideThemes: 'Temas',
  sideSync: 'Sincro',
  sideTransfers: 'Archivos',
  sideHide: 'Ocultar',
  paneFiles: 'Archivos',
  splitShort: 'Dividir',
  broadcastShort: 'Escribir en todas',
  batchInputTrigger: 'Enviar comando a varias terminales',
  basedOnElecterm: 'Basado en electerm',
  electermAuthor: 'Autor de electerm',
  unofficialNotice: 'Versión modificada no oficial de electerm. No está afiliada a su autor.'
}

export function getLocalString (key, language = '') {
  return (language.startsWith('es') && es[key]) || en[key]
}
