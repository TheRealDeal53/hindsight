export const THEMES = [
  {
    id: 'dusk',
    label: 'Dusk',
    description: 'Hindsight theme: warm paper, ink text, ember accent.',
  },
  {
    id: 'slate',
    label: 'Slate',
    description: 'Neutral dark placeholder default. Replace with your own theme.',
  },
  {
    id: 'paper',
    label: 'Paper',
    description: 'Light example theme showing the token contract. Replace or delete.',
  },
] as const

export type ThemeId = (typeof THEMES)[number]['id']

export function getActiveTheme(): ThemeId {
  if (typeof document === 'undefined') return 'slate'
  const id = document.documentElement.getAttribute('data-theme') as ThemeId | null
  return id ?? 'slate'
}

export function getTheme(id: string) {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}
