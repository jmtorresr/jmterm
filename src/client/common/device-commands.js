/**
 * Everyday questions to ask each kind of device. They only read.
 */

const ask = (key, command) => ({ key, command })

const cisco = [
  ask('ports', 'show interfaces status'),
  ask('addresses', 'show ip interface brief'),
  ask('vlans', 'show vlan brief'),
  ask('macs', 'show mac address-table'),
  ask('neighbors', 'show cdp neighbors'),
  ask('log', 'show logging'),
  ask('version', 'show version')
]
const comware = [
  ask('ports', 'display interface brief'),
  ask('addresses', 'display ip interface brief'),
  ask('vlans', 'display vlan'),
  ask('macs', 'display mac-address'),
  ask('neighbors', 'display lldp neighbor brief'),
  ask('log', 'display logbuffer'),
  ask('version', 'display version')
]

export const deviceCommands = {
  cisco,
  arista: cisco.map(c => c.key === 'neighbors' ? ask('neighbors', 'show lldp neighbors') : c),
  huawei: comware,
  comware: comware.map(c => c.key === 'neighbors' ? ask('neighbors', 'display lldp neighbor-information list') : c),
  'extreme-exos': [
    ask('ports', 'show ports no-refresh'),
    ask('addresses', 'show ipconfig'),
    ask('vlans', 'show vlan'),
    ask('macs', 'show fdb'),
    ask('neighbors', 'show lldp neighbors'),
    ask('log', 'show log'),
    ask('version', 'show version')
  ],
  'aruba-switch': [
    ask('ports', 'show interface brief'),
    ask('vlans', 'show vlan'),
    ask('macs', 'show mac-address'),
    ask('version', 'show version')
  ],
  juniper: [
    ask('ports', 'show interfaces terse'),
    ask('vlans', 'show vlans'),
    ask('macs', 'show ethernet-switching table'),
    ask('neighbors', 'show lldp neighbors'),
    ask('version', 'show version')
  ],
  mikrotik: [
    ask('ports', '/interface print'),
    ask('addresses', '/ip address print'),
    ask('neighbors', '/ip neighbor print'),
    ask('log', '/log print'),
    ask('version', '/system resource print')
  ],
  fortinet: [
    ask('addresses', 'get system interface physical'),
    ask('routes', 'get router info routing-table all'),
    ask('version', 'get system status')
  ],
  linux: [
    ask('disk', 'df -h'),
    ask('memory', 'free -h'),
    ask('failed', 'systemctl --failed --no-pager'),
    ask('listening', 'ss -tuln'),
    ask('addresses', 'ip -br address'),
    ask('version', 'uname -a')
  ]
}
