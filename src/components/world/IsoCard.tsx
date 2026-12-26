import type { ElementType, ReactNode } from 'react'

/**
 * A text panel with a level front face, because slanted body text can't be read,
 * and a lit top and shaded side at 30° (`.iso-card` in globals.css). The faces
 * sit outside the box and take no layout, so don't clip it with overflow-hidden.
 * It brings its own ground, border and hover; the caller sets padding.
 */
export default function IsoCard({ as: Tag = 'div', className = '', children, ...rest }: { as?: ElementType; className?: string; children: ReactNode; [prop: string]: unknown }) {
  return (
    <Tag className={`iso-card ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  )
}
