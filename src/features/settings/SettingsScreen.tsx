import { Fragment, lazy, Suspense, type ReactNode, type Ref } from 'react'
import { settingsTabs, type SettingsSection, type SettingsTab } from './sections'
import { AboutSection } from './AboutSection'
import type { AppearanceControls } from './AppearanceSection'
import { DataSection } from './DataSection'
import type { AppUpdateControls } from './AppUpdateStatus'
import { NO_OFFLINE, type OfflineControls } from './OfflineRows'
import { ReviewSection } from './ReviewSection'
import { orderedRows, type OrderedRow, type SettingsExtraRow } from './rows'
import { SettingRow } from './SettingRow'
import { settingsStrings } from './strings'
import './settings.css'

export interface SettingsScreenProps {
  section: SettingsSection
  sectionHref: (section: SettingsSection) => string
  appearance: AppearanceControls
  /** Offline use and updates; without it the settings say they are unavailable. */
  offline?: OfflineControls
  /** Sobre: the installed app's updates (on the computer); without them, the web's. */
  appUpdates?: AppUpdateControls | null
  /**
   * Acessibilidade: Leitura e visão's choices on this device and the guides' (the attention mode's
   * row is its module's, among `extraRows`).
   */
  accessibility?: { reading?: ReactNode; guides?: ReactNode }
  /**
   * The tabs, in order: the app's sections and the ones modules add (whose rows all come in
   * `extraRows`); without it, the app's own.
   */
  sections?: readonly SettingsTab[]
  /** The screen's h1, so the shell can move focus to it after navigating. */
  headingRef?: Ref<HTMLHeadingElement>
  /** Sobre: Diagnóstico do aparelho, which the app loads apart with its measures. */
  diagnostics?: ReactNode
  /** Dados: the address of Saúde dos dados (the vault's housekeeping screen). */
  healthHref?: string
  /**
   * Rows from outside this feature (the modules'), each placed by its order among the section's
   * own rows (at 10, 20, 30…); in Aparência, Dados and Sobre, after the section's own part.
   */
  extraRows?: readonly SettingsExtraRow[]
}

const NO_EXTRA_ROWS: readonly SettingsExtraRow[] = []

/**
 * Aparência is loaded when it is opened, not with the first screen (it is the biggest section and
 * no first screen shows it); the service worker stores it with the shell, so it opens offline.
 */
const AppearanceSection = lazy(() =>
  import('./AppearanceSection').then((module) => ({ default: module.AppearanceSection })),
)
const APP_TABS = settingsTabs()

/** One view per area, each with its own name as the h1; the tabs are links to the other areas. */
export function SettingsScreen({
  section,
  sectionHref,
  appearance,
  offline = NO_OFFLINE,
  appUpdates = null,
  sections = APP_TABS,
  accessibility,
  headingRef,
  healthHref,
  diagnostics,
  extraRows = NO_EXTRA_ROWS,
}: SettingsScreenProps) {
  const shown = sections.find((candidate) => candidate.id === section)
  const extra: OrderedRow[] = extraRows
    .filter((row) => row.section === section)
    .map((row) => ({
      key: row.key,
      order: row.order,
      node: (
        <SettingRow title={row.title} text={row.text}>
          {row.content}
        </SettingRow>
      ),
    }))

  /** The section's own rows, at 10, 20, 30…; absent pieces leave their row out. */
  const own: OrderedRow[] = []
  /** Sections drawn by one component of their own, before any extra row. */
  let whole: ReactNode = null
  switch (section) {
    case 'aparencia':
      whole = (
        <Suspense fallback={null}>
          <AppearanceSection controls={appearance} />
        </Suspense>
      )
      break
    case 'acessibilidade':
      if (accessibility === undefined) break
      if (accessibility.reading !== undefined) {
        own.push({
          key: 'reading',
          order: 20,
          node: (
            <SettingRow
              title={settingsStrings.accessibility.readingTitle}
              text={settingsStrings.accessibility.readingText}
            >
              {accessibility.reading}
            </SettingRow>
          ),
        })
      }
      if (accessibility.guides !== undefined) {
        own.push({
          key: 'guides',
          order: 30,
          node: (
            <SettingRow
              title={settingsStrings.accessibility.guidesTitle}
              text={settingsStrings.accessibility.guidesText}
            >
              {accessibility.guides}
            </SettingRow>
          ),
        })
      }
      break
    case 'revisao':
      own.push({ key: 'review', order: 10, node: <ReviewSection /> })
      break
    case 'dados':
      whole = (
        <DataSection offline={offline} {...(healthHref === undefined ? {} : { healthHref })} />
      )
      break
    case 'sobre':
      whole = (
        <AboutSection
          offline={offline}
          appUpdates={appUpdates}
          {...(diagnostics === undefined ? {} : { diagnostics })}
        />
      )
      break
  }

  return (
    <div className="settings">
      <nav
        className="settings-tabs"
        aria-label={settingsStrings.sectionsLabel}
        data-tour="settings-tabs"
      >
        {sections.map((candidate) => (
          <a
            key={candidate.id}
            href={sectionHref(candidate.id)}
            className="settings-tab"
            data-tour={`settings-tab-${candidate.id}`}
            aria-current={candidate.id === section ? 'page' : undefined}
          >
            {candidate.label}
          </a>
        ))}
      </nav>
      <header className="settings-title-row">
        <h1 ref={headingRef} tabIndex={-1} className="settings-title">
          {shown?.label}
        </h1>
        <p className="settings-lead">{shown?.lead}</p>
      </header>
      {whole}
      {orderedRows(own, extra).map((row) => (
        <Fragment key={row.key}>{row.node}</Fragment>
      ))}
    </div>
  )
}
