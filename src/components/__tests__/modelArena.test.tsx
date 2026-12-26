// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AI_MODELS } from 'src/lib/ai-providers/models'

vi.mock('src/hooks/useAvailableModels', () => ({ useAvailableModels: () => AI_MODELS }))
vi.mock('src/lib/analytics', () => ({ track: vi.fn() }))
vi.mock('next/head', () => ({ default: () => null }))
import ModelArena from 'src/pages/tools/model-arena'

let answers: (() => Response)[]
beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) })
  vi.stubGlobal('fetch', vi.fn(async () => (answers.shift() as () => Response)()))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ok = () => new Response('hello there', { status: 200 })
/** What the host sends when it ends a function: plain text, not our JSON. */
const timedOut = () => new Response('An error occurred\n\nFUNCTION_INVOCATION_TIMEOUT', { status: 504 })

function battle() {
  render(<ModelArena />)
  fireEvent.click(screen.getByRole('button', { name: 'Battle' }))
  fireEvent.change(screen.getByPlaceholderText(/Enter a prompt/), { target: { value: 'hi' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
}

describe('Model Arena', () => {
  it('a run nobody answered is free, explains itself, and has no vote', async () => {
    answers = [timedOut, timedOut]
    battle()
    await waitFor(() => expect(screen.getAllByText(/didn't answer\. Try another/)).toHaveLength(2))
    expect(await screen.findByText(/nothing to judge/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'A wins' })).toBeNull()
    expect(screen.getByText(/10 free runs left/)).toBeTruthy()
  })

  it('two answers count as one run and can be judged', async () => {
    answers = [ok, ok]
    battle()
    expect(await screen.findByRole('button', { name: 'A wins' })).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/9 free runs left/)).toBeTruthy())
  })

  it.each(['model-arena', 'chat'])('%s tells the truth about where a key goes', (page) => {
    const src = readFileSync(`src/pages/tools/${page}.tsx`, 'utf8')
    expect(src).toContain('X-Provider-Key')
    expect(src).not.toMatch(/sent\s+directly/)
  })

  it('every field shows focus', () => {
    const src = readFileSync('src/pages/tools/model-arena.tsx', 'utf8')
    expect(src.match(/focus:outline-none(?! focus-visible:ring)/g)).toBeNull()
  })
})
