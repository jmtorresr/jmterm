// The files of every session are drawn here. The node outlives the panel, so
// hiding the panel or changing its tab never reconnects a file session.
const host = document.createElement('div')
host.className = 'simple-files-host'
export default host
