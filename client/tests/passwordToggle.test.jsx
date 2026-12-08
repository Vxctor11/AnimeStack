// El ojo de los campos de contraseña: muestra y oculta lo escrito sin perderlo.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FormField from '../src/components/FormField.jsx'

describe('FormField de contraseña', () => {
  it('el ojo alterna entre ocultar y mostrar la contraseña', async () => {
    const user = userEvent.setup()
    render(<FormField id="password" label="Contraseña" type="password" defaultValue="secreta123" />)

    const input = screen.getByLabelText('Contraseña')
    expect(input.type).toBe('password')

    await user.click(screen.getByRole('button', { name: 'Mostrar' }))
    expect(input.type).toBe('text')
    expect(input.value).toBe('secreta123')

    await user.click(screen.getByRole('button', { name: 'Ocultar' }))
    expect(input.type).toBe('password')
  })

  it('el botón no envía el formulario', async () => {
    const user = userEvent.setup()
    let sent = false
    render(
      <form onSubmit={(e) => { e.preventDefault(); sent = true }}>
        <FormField id="password" label="Contraseña" type="password" />
      </form>,
    )
    await user.click(screen.getByRole('button', { name: 'Mostrar' }))
    expect(sent).toBe(false)
  })

  it('los campos que no son de contraseña no tienen ojo', () => {
    render(<FormField id="email" label="Email" type="email" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
