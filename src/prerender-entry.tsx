import type { ComponentType } from 'react'
import { renderToString } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import * as app from './pages/_app'
import Landing from './pages/index'

export { seo } from './seo'

export const PAGES: Record<string, ComponentType> = {
  '/': Landing,
}

export const PRERENDER_ROUTES = Object.keys(PAGES)

const App = app.default

function Layout() {
  return (
    <>
      <App />{' '}
      <></>
    </>
  )
}

export function render(route: string): string {
  const router = createMemoryRouter(
    [
      {
        Component: Layout,
        ErrorBoundary: app.Catch,
        children: PRERENDER_ROUTES.map((path) => ({ path, Component: PAGES[path] })),
      },
    ],
    { initialEntries: [route] },
  )
  return renderToString(<RouterProvider router={router} />)
}
