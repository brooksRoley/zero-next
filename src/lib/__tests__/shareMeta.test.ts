import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { INTERNAL_ROUTE_KEYS, route } from 'src/lib/routes'

// A page without its own Open Graph tags is shared under the home page's title
// and description (_app.tsx sets them as defaults).
const fileFor = (href: string) =>
  ['tsx', 'jsx', 'js'].flatMap((x) => [`src/pages${href}.${x}`, `src/pages${href}/index.${x}`]).find((f) => existsSync(f))

const pages = INTERNAL_ROUTE_KEYS.map((k) => route(k).href).filter((href) => href !== '/')

describe('shared links', () => {
  it.each(pages)('%s has a title and description of its own', (href) => {
    const file = fileFor(href)
    expect(file, `no page file for ${href}`).toBeTruthy()
    const src = readFileSync(file as string, 'utf8')
    expect(src).toMatch(/key="og:title"/)
    expect(src).toMatch(/key="og:description"/)
  })

  it('/nba does not open on a view that depends on stats.nba.com', () => {
    expect(readFileSync('src/pages/nba.tsx', 'utf8')).toMatch(/\? qNode : "league_lens"/)
  })

  it('the accuracy page does not promise nightly results while nothing runs', () => {
    expect(readFileSync('src/pages/tools/nba-accuracy.tsx', 'utf8')).not.toMatch(/settle nightly/)
  })
})
