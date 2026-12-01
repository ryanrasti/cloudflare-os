import { afterEach, beforeEach } from 'vitest'
import { page, userEvent } from 'vitest/browser'

// Loaded only when RECORD=video|screenshot|both is set in vitest.browser.config.ts.
// - video / both: paces clicks with a cursor dot and pre-click ripple so PR videos are readable.
// - screenshot / both: captures numbered PNGs around each click and hover into RECORD_DIR.

declare const __RECORD_MODE__: 'video' | 'screenshot' | 'both' | null

const recordVideo = __RECORD_MODE__ === 'video' || __RECORD_MODE__ === 'both'
const recordScreenshots = __RECORD_MODE__ === 'screenshot' || __RECORD_MODE__ === 'both'

const BEFORE_FIRST_CLICK_MS = 2200
const HOVER_MS = 500
const RIPPLE_LEAD_MS = 400
const AFTER_CLICK_MS = 2200

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const originalClick = userEvent.click.bind(userEvent)
const originalHover = userEvent.hover.bind(userEvent)

let cursorPos = { x: -40, y: -40 }
let hasInteracted = false
let showRipple: ((x: number, y: number) => void) | undefined
let cleanup: (() => void) | undefined

async function capture() {
  if (!recordScreenshots) return
  await page.screenshot()
}

userEvent.click = async (element, options) => {
  if (!hasInteracted) {
    hasInteracted = true
    await capture()
    if (recordVideo) await sleep(BEFORE_FIRST_CLICK_MS)
  }
  await originalHover(element)
  if (recordVideo) {
    await sleep(HOVER_MS)
    showRipple?.(cursorPos.x, cursorPos.y)
    await sleep(RIPPLE_LEAD_MS)
  }
  await originalClick(element, options)
  await capture()
  // Pause *inside* click rather than in afterEach: the test's own afterEach unmounts the UI
  // before setupFiles' afterEach runs, so sleeping there would record a blank screen.
  if (recordVideo) await sleep(AFTER_CLICK_MS)
}

userEvent.hover = async (element, options) => {
  if (!hasInteracted) {
    hasInteracted = true
    await capture()
  }
  await originalHover(element, options)
  await capture()
}

beforeEach(() => {
  cursorPos = { x: -40, y: -40 }
  hasInteracted = false
  if (!recordVideo) return

  const cursor = document.createElement('div')
  Object.assign(cursor.style, {
    position: 'fixed',
    zIndex: '99999',
    width: '14px',
    height: '14px',
    borderRadius: '9999px',
    background: 'rgba(255, 72, 1, 0.85)',
    border: '2px solid white',
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.35)',
    pointerEvents: 'none',
    transform: 'translate(-50%, -50%)',
    transition: 'left 180ms ease-out, top 180ms ease-out',
    left: '-40px',
    top: '-40px',
  })
  document.body.append(cursor)

  const onMove = (e: PointerEvent) => {
    cursorPos = { x: e.clientX, y: e.clientY }
    cursor.style.left = `${e.clientX}px`
    cursor.style.top = `${e.clientY}px`
  }

  showRipple = (x: number, y: number) => {
    const ripple = document.createElement('div')
    Object.assign(ripple.style, {
      position: 'fixed',
      zIndex: '99998',
      left: `${x}px`,
      top: `${y}px`,
      width: '18px',
      height: '18px',
      borderRadius: '9999px',
      border: '3px solid rgba(255, 72, 1, 0.9)',
      pointerEvents: 'none',
      transform: 'translate(-50%, -50%) scale(1)',
      opacity: '1',
      transition: 'transform 400ms ease-out, opacity 400ms ease-out',
    })
    document.body.append(ripple)
    requestAnimationFrame(() => {
      ripple.style.transform = 'translate(-50%, -50%) scale(3)'
      ripple.style.opacity = '0'
    })
    setTimeout(() => ripple.remove(), 420)
  }

  window.addEventListener('pointermove', onMove, true)
  cleanup = () => {
    window.removeEventListener('pointermove', onMove, true)
    showRipple = undefined
    cursor.remove()
  }
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})
