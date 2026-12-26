import Link from 'next/link'
import { useMemo } from 'react'
import Minimap, { hotspot, overview, visiblePlatforms } from 'src/components/world/Minimap'
import { route, type RouteKey } from 'src/lib/routes'
import { useWorld } from 'src/lib/world/store'

// The level select's picture: the whole world, with each platform clickable.
// Decoration for the list below it, so it is hidden from assistive technology
// and from the Tab order, and left out on phones, where platforms are too small to press.

const WIDTH = 960
const HEIGHT = 380

export default function LevelPicture({ onHover }: { onHover: (key: RouteKey | null) => void }) {
  const found = useWorld((s) => s.found)
  const platforms = useMemo(() => visiblePlatforms(found), [found])
  const view = useMemo(() => overview(platforms, WIDTH, HEIGHT), [platforms])

  return (
    <div aria-hidden="true" className="relative hidden border-b border-ink-700 md:block">
      <Minimap width={WIDTH} height={HEIGHT} view={view} className="block h-auto w-full" />
      {platforms.map((p) => (
        <Link
          key={p.key}
          href={route(p.key).href}
          prefetch={false}
          tabIndex={-1}
          title={route(p.key).label}
          style={hotspot(p, view, WIDTH, HEIGHT)}
          className="absolute hover:bg-brass-400/40"
          onMouseEnter={() => onHover(p.key)}
          onMouseLeave={() => onHover(null)}
        />
      ))}
    </div>
  )
}
