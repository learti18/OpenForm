import { readFileSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r', '').trim()
const deps = JSON.parse(read('package.json')).dependencies
const licenses = Object.keys(deps).map((name) => {
  const root = 'node_modules/' + name + '/'
  const { version } = JSON.parse(read(root + 'package.json'))
  return name + ' ' + version + '\n\n' + read(root + 'LICENSE')
})
writeFileSync(
  'THIRD_PARTY_NOTICES.txt',
  licenses.join('\n\n--------------------------------------------------\n\n') + '\n',
)
