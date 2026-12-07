import { fileURLToPath } from 'node:url'

// Salida del back durante el E2E (ver back-with-log.js). Ignorada por git.
export const BACK_LOG = fileURLToPath(new URL('../.logs/back.log', import.meta.url))
