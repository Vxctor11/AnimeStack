// Lanza el back del E2E (node src/index.js, con el cwd que da playwright.config.js) y copia su
// salida a e2e/.logs/back.log además de a la consola. QA-25 lee ahí el enlace que escribe el
// transporte `log` del correo (C-9): no hay otra forma de que la prueba reciba el token.
import { spawn } from 'node:child_process'
import { mkdirSync, createWriteStream } from 'node:fs'
import { dirname } from 'node:path'
import { BACK_LOG } from './paths.js'

mkdirSync(dirname(BACK_LOG), { recursive: true })
const log = createWriteStream(BACK_LOG, { flags: 'w' })

const child = spawn(process.execPath, ['src/index.js'], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
for (const [from, to] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
  from.on('data', (chunk) => {
    to.write(chunk)
    log.write(chunk)
  })
}
child.on('exit', (code, signal) => {
  log.end(() => process.exit(code ?? (signal ? 1 : 0)))
})

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => child.kill(sig))
}
// Si Playwright mata este proceso sin señal (Windows), que no quede el hijo escuchando.
process.on('exit', () => child.kill())
