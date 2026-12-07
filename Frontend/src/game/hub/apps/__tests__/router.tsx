// Blueprint 11 §3: componentes con Link se prueban dentro de createRoutesStub de React Router.
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createRoutesStub } from 'react-router'

export function renderInRouter(ui: ReactNode) {
  const Stub = createRoutesStub([{ path: '*', Component: () => ui }])
  return render(<Stub initialEntries={['/es/cyber-ops/']} />)
}
