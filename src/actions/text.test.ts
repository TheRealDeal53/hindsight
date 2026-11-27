import { describe, expect, it } from 'vitest'
import { parseRepo, stripAliases } from './text'

describe('parseRepo', () => {
  it.each([
    ['vitejs/vite', 'vitejs', 'vite'],
    ['  vitejs/vite  ', 'vitejs', 'vite'],
    ['https://github.com/vitejs/vite', 'vitejs', 'vite'],
    ['https://github.com/vitejs/vite.git', 'vitejs', 'vite'],
    ['github.com/vitejs/vite/', 'vitejs', 'vite'],
    ['https://www.github.com/vitejs/vite/pull/24211', 'vitejs', 'vite'],
    ['https://github.com/vitejs/vite/tree/main/docs?x=1#y', 'vitejs', 'vite'],
    ['my-org/my.repo_name', 'my-org', 'my.repo_name'],
  ])('accepts %s', (input, owner, repo) => {
    expect(parseRepo(input)).toEqual({ owner, repo })
  })

  it.each(['', 'vite', 'not a repo', 'a/b/c', '-bad/repo', 'owner/re po', '../../etc/passwd', 'https://gitlab.com/a/b', 42, null])(
    'rejects %s',
    (input) => {
      expect(parseRepo(input)).toBeNull()
    },
  )
})

describe('stripAliases', () => {
  it('removes card ids and vote counts the model leaks', () => {
    expect(stripAliases('Standups run long (c3, c6) and drain focus.')).toBe('Standups run long and drain focus.')
    expect(stripAliases('Pairing helped c1 and c4 (3 votes).')).toBe('Pairing helped.')
  })
  it('keeps PR references and normal words', () => {
    expect(stripAliases('Revert #24211 before the cut')).toBe('Revert #24211 before the cut')
    expect(stripAliases('Use CI checks on cache c-level code')).toBe('Use CI checks on cache c-level code')
  })
})
