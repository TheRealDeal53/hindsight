export const integrations: Record<
  string,
  { billing: 'developer' | 'user'; anonymous?: boolean }
> = {
  google: { billing: 'user' },
  composio: { billing: 'user' },
  anthropic: { billing: 'developer' },
  github: { billing: 'developer' },
  email: { billing: 'developer' },
}
