import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// `globals` está desactivado: Testing Library no limpia sola entre pruebas.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
