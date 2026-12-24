/**
 * What the Simple interface colours in the output of switches, routers and
 * servers: green what works, red what does not, yellow what somebody turned
 * off or should look at, and addresses and ports apart.
 *
 * Same shape as the user's own keywords. The highlighter ignores case, and the
 * match that starts first wins, or the shortest one of two that start together.
 */

const octet = '(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)'
const counters = 'errors?|drops?|discards?|crc|collisions?|runts|giants|failed|failures?'
// "0 input errors" and "errors: 0" are good news
const notZero = '(?<!\\b0 (?:\\w{1,20} )?)'
const notZeroAfter = '(?!\\s{0,4}[:=]\\s{0,4}0\\b)'
const long = '(?:(?:Ten|TwentyFive|Forty|Hundred|X)?Gig(?:abit)?(?:Ethernet|E)|FastEthernet|Ethernet|MEth|Port-channel|Bridge-Aggregation|Eth-Trunk|Loopback|Tunnel|Vlanif|Vlan|Vlan-interface)'
// short names need a slash: "fa12" alone is also a piece of a hash
const short = '(?:Gi|Te|Twe|Fo|Hu|Fa|Et|Eth|GE|XGE|\\d{2,3}GE)'

const rules = [
  // syslog of network devices: %FACILITY-SEVERITY-NAME
  { keyword: '%[A-Z0-9_]+-[0-3]-[A-Z0-9_]+', color: 'red' },
  { keyword: '%[A-Z0-9_]+-4-[A-Z0-9_]+', color: 'yellow' },
  { keyword: '%[A-Z0-9_]+-[5-7]-[A-Z0-9_]+', color: 'cyan' },
  { keyword: `(?<![\\d.])(?:${octet}\\.){3}${octet}(?:/\\d{1,2})?(?![\\d.]*\\d)`, color: 'magenta' },
  { keyword: '\\b[0-9a-f]{4}([.-])[0-9a-f]{4}\\1[0-9a-f]{4}\\b|\\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\\b', color: 'cyan' },
  { keyword: `\\b${long} ?\\d+(?:/\\d+)*(?:\\.\\d+)?\\b|\\b${short}\\d+(?:/\\d+)+(?:\\.\\d+)?\\b|\\bPo\\d+\\b|\\b(?:ge|xe|et)-\\d+/\\d+/\\d+(?:\\.\\d+)?\\b`, color: 'blue' },
  { keyword: `(?<![\\d:.,])\\b[1-9]\\d* (?:\\w{1,20} )?(?:${counters})\\b`, color: 'red' },
  { keyword: '\\badministratively down\\b|\\*down\\b|(?<!\\bno )\\bshutdown\\b|\\b(?:disabled|warn(?:ing)?|deprecated|inactive|standby|blocking|retrying|degraded|suspended)\\b', color: 'yellow' },
  { keyword: `${notZero}\\b(?:${counters}|fail)\\b${notZeroAfter}|\\b(?:down|notconnect|not connected|err-?disabled|denied|refused|timed out|timeout|unreachable|critical|fatal|invalid|unauthorized)\\b`, color: 'red' },
  { keyword: '(?<!\\b(?:set|back|look|sign|start|clean)[ -])\\bup\\b(?! to\\b)|\\b(?:connected|established|running|enabled|success(?:ful(?:ly)?)?|succeeded|accepted|forwarding|reachable)\\b|\\b(?:active|ok)\\b(?![:?])', color: 'green' }
]

export const outputColorRules = rules.map(rule => ({ ...rule, plainOnly: true }))

export const usesOutputColors = config => config.uiMode === 'simple' && config.simpleOutputColors !== false

/** The user's own words, and the colours of the Simple interface. */
export function terminalKeywords (config) {
  const own = config.keywords || []
  return usesOutputColors(config) ? [...own, ...outputColorRules] : own
}
