import { ArrowLeft, FilePen, Pencil, Plus, Trash2 } from 'lucide-react'
import { useId, type MouseEvent, type Ref } from 'react'
import { Button, MenuItem, MenuSeparator, MoreMenu, Notice } from '@/ui'
import type { GuideFile } from '@/vault/sources'
import type { SourceLink, SourceSection } from '@/vault/sources-format'
import { sourcesStrings as text } from '@/features/sources/strings'
import { GuideIcon } from './icons'
import { LinkRow } from './LinkRow'

export interface GuideScreenProps {
  headingRef: Ref<HTMLHeadingElement>
  guide: GuideFile
  /** Whether another guide exists to move a link to. */
  canMove: boolean
  homeHref: string
  onHome: (event: MouseEvent<HTMLAnchorElement>) => void
  onAddLink: () => void
  onEditGuide: () => void
  onOpenFile: () => void
  onTrash: () => void
  onEditLink: (link: SourceLink, section: SourceSection) => void
  onMoveLink: (link: SourceLink, by: -1 | 1) => void
  onMoveToGuide: (link: SourceLink) => void
  onRemoveLink: (link: SourceLink, section: SourceSection) => void
}

/**
 * One guide: its name and what it is, "Por onde começar" when it says where, then its links section
 * by section, each with its "⋯" (edit, reorder, move to another guide, delete).
 */
export function GuideScreen({ headingRef, ...props }: GuideScreenProps) {
  const { guide } = props.guide
  const startId = useId()
  const sections = guide.sections
  const empty = sections.every((section) => section.links.length === 0)

  return (
    <div className="src src-guide">
      <nav className="src-back" aria-label={text.guide.backLabel}>
        <a href={props.homeHref} onClick={props.onHome}>
          <ArrowLeft aria-hidden="true" />
          {text.guide.back}
        </a>
      </nav>
      <header className="src-head">
        <div className="src-guide-heading">
          <span className="src-guide-icon" aria-hidden="true">
            <GuideIcon icon={guide.icon} />
          </span>
          <h1 ref={headingRef} tabIndex={-1}>
            {guide.title}
          </h1>
        </div>
        <div className="src-actions">
          <Button
            variant="primary"
            icon={<Plus aria-hidden="true" />}
            collapsible
            onClick={props.onAddLink}
            data-tour="sources-add"
          >
            {text.addLink}
          </Button>
          <MoreMenu label={text.guide.more(guide.title)}>
            <MenuItem icon={<Pencil aria-hidden="true" />} onSelect={props.onEditGuide}>
              {text.guide.edit}
            </MenuItem>
            <MenuItem icon={<FilePen aria-hidden="true" />} onSelect={props.onOpenFile}>
              {text.guide.openFile}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 aria-hidden="true" />} tone="danger" onSelect={props.onTrash}>
              {text.guide.trash}
            </MenuItem>
          </MoreMenu>
        </div>
      </header>
      {guide.about === '' ? null : <p className="src-lead">{guide.about}</p>}

      {guide.start === null || guide.start.text === '' ? null : (
        <section className="src-start" aria-labelledby={startId}>
          <h2 id={startId} className="src-start-title">
            {guide.start.title}
          </h2>
          {guide.start.text.split('\n').map((paragraph, index) => (
            <p key={`${String(index)}:${paragraph}`}>{paragraph}</p>
          ))}
        </section>
      )}

      {guide.problems.length === 0 ? null : (
        <Notice tone="warning">{text.guide.problems(guide.problems.length)}</Notice>
      )}

      {empty ? (
        <p className="src-state">{text.guide.emptyGuide}</p>
      ) : (
        sections.map((section) =>
          section.links.length === 0 ? null : (
            <section key={`${section.title ?? ''}:${String(section.line)}`} className="src-section">
              <h2 className="src-section-title">
                {section.title ?? text.guide.untitled}
                <span className="src-section-count">{text.links(section.links.length)}</span>
              </h2>
              <ul className="src-links">
                {section.links.map((link, index) => (
                  <LinkRow
                    key={`${String(link.line)}:${link.url}`}
                    link={link}
                    actions={{
                      onEdit: () => {
                        props.onEditLink(link, section)
                      },
                      onUp:
                        index === 0
                          ? null
                          : () => {
                              props.onMoveLink(link, -1)
                            },
                      onDown:
                        index === section.links.length - 1
                          ? null
                          : () => {
                              props.onMoveLink(link, 1)
                            },
                      onMove: props.canMove
                        ? () => {
                            props.onMoveToGuide(link)
                          }
                        : null,
                      onRemove: () => {
                        props.onRemoveLink(link, section)
                      },
                    }}
                  />
                ))}
              </ul>
            </section>
          ),
        )
      )}
    </div>
  )
}
