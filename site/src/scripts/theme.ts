const root = document.documentElement
const switcher = document.querySelector<HTMLButtonElement>('#site-theme')!
const system = matchMedia('(prefers-color-scheme: dark)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const storageKey = 'iztu.site.theme'
const demo = document.querySelector('.themes__choice')
let demoEdited = false
demo?.addEventListener('change', () => { demoEdited = true })

function renderTheme() {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : system.matches
  switcher.setAttribute('aria-pressed', String(dark))
  switcher.title = dark ? 'Ativar modo claro' : 'Ativar modo escuro'
  switcher.hidden = false

  // Keep native picture selection for viewport changes, including the phone capture.
  for (const source of document.querySelectorAll<HTMLSourceElement>('source[data-dark]')) {
    const media = dark ? source.dataset.dark || 'all' : 'not all'
    if (source.media !== media) source.media = media
  }
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.media = (meta.content === '#10151c') === dark ? 'all' : 'not all'
  }
  if (!demoEdited) {
    const preview = document.querySelector<HTMLInputElement>(dark ? '#tema-dobra-noturna' : '#tema-dobra')
    if (preview) preview.checked = true
  }
}

function restore() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'dark' || saved === 'light') root.dataset.theme = saved
    else delete root.dataset.theme
  } catch {
    // An in-memory choice still works in private or restricted browsing.
  }
  renderTheme()
}

switcher.addEventListener('click', () => {
  const next = switcher.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark'
  root.dataset.theme = next
  renderTheme()

  try {
    localStorage.setItem(storageKey, next)
  } catch {
    // The choice lasts for this page.
  }

  const preview = document.querySelector<HTMLImageElement>('.window img')
  if (!preview || reduced.matches) return
  // Let the new image decode independently. A slow image never stalls the control or the scroll.
  void preview.decode().then(() => {
    if (root.dataset.theme !== next || reduced.matches) return
    preview.getAnimations().forEach(animation => animation.cancel())
    preview.animate([{ opacity: .82 }, { opacity: 1 }], {
      duration: 300,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    })
  }).catch(() => {})
})
system.addEventListener('change', () => {
  if (!root.dataset.theme) renderTheme()
})
window.addEventListener('storage', (event) => {
  if (!event.key || event.key === storageKey) restore()
})
window.addEventListener('pageshow', (event) => {
  if (event.persisted) restore()
})
renderTheme()
