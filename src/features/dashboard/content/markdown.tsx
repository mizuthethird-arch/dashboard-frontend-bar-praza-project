import type { ReactNode } from 'react'

const INLINE = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/

/** Bold and links inside one line. Only https and site-relative links become links. */
function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    const link = LINK.exec(part)
    if (link && /^(https:\/\/|\/(?!\/))/.test(link[2])) {
      return (
        <a key={index} href={link[2]} className="underline" rel="noopener noreferrer">
          {link[1]}
        </a>
      )
    }
    return part
  })
}

/**
 * Draws the small Markdown the pages use: # and ## headings, - lists, paragraphs, **bold** and links.
 * Raw HTML is shown as text, never run.
 */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  let paragraph: string[] = []

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push(<p key={blocks.length}>{inline(paragraph.join(' '))}</p>)
      paragraph = []
    }
    if (list.length > 0) {
      blocks.push(
        <ul key={blocks.length} className="list-disc pl-6">
          {list.map((item, index) => (
            <li key={index}>{inline(item)}</li>
          ))}
        </ul>,
      )
      list = []
    }
  }

  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line === '') {
      flush()
    } else if (line.startsWith('## ')) {
      flush()
      blocks.push(
        <h3 key={blocks.length} className="[font:var(--text-subheading)]">
          {inline(line.slice(3))}
        </h3>,
      )
    } else if (line.startsWith('# ')) {
      flush()
      blocks.push(
        <h2 key={blocks.length} className="[font:var(--text-display-m)] uppercase">
          {inline(line.slice(2))}
        </h2>,
      )
    } else if (line.startsWith('- ')) {
      if (paragraph.length > 0) flush()
      list.push(line.slice(2))
    } else {
      if (list.length > 0) flush()
      paragraph.push(line)
    }
  }
  flush()
  return <div className="flex flex-col gap-3">{blocks}</div>
}
