import { homedir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import tsconfigPaths from 'vite-tsconfig-paths'

type RecordMode = 'video' | 'screenshot' | 'both'
const rawRecord = process.env.RECORD?.trim().toLowerCase()
const recordMode: RecordMode | undefined =
  rawRecord === 'video' || rawRecord === 'screenshot' || rawRecord === 'both'
    ? rawRecord
    : undefined
if (rawRecord && !recordMode) {
  throw new Error(`Invalid RECORD=${rawRecord}. Expected "video", "screenshot", or "both".`)
}

const recordVideo = recordMode === 'video' || recordMode === 'both'
const recordScreenshots = recordMode === 'screenshot' || recordMode === 'both'
const recordDir = process.env.RECORD_DIR || join(homedir(), 'Downloads', 'vitest-browser-recordings')
if (recordMode) {
  console.log(`[vitest-browser] Recording (${recordMode}) to ${recordDir}`)
}

/**
 * The browser suite, `src/**\/*.browser.test.tsx`: what only a real browser shows -- pointer and
 * keyboard input, focus -- in headless Chromium, which `playwright install chromium` fetches. The
 * rest of the tests run under `vite.config.ts`, which leaves these out.
 *
 * Set `RECORD=video`, `RECORD=screenshot`, or `RECORD=both` to capture PR demos into `RECORD_DIR`
 * (defaults to `~/Downloads/vitest-browser-recordings`) without modifying test files.
 */
export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  define: {
    __RECORD_MODE__: JSON.stringify(recordMode ?? null),
  },
  server: recordScreenshots ? { fs: { allow: ['.', recordDir] } } : undefined,
  test: {
    include: ['src/**/*.browser.test.tsx'],
    setupFiles: recordMode ? ['./vitest.browser.record.ts'] : [],
    ...(recordVideo ? { testTimeout: 120_000 } : {}),
    // Kept with vitest's other scratch, under node_modules/.vite, out of the source tree and the
    // test task's fingerprint: a failure's screenshot, and the copy of it attached to the report.
    attachmentsDir: 'node_modules/.vite/vitest-browser/attachments',
    browser: {
      enabled: true,
      // Headless Chromium hides scrollbars by default, but they take layout space in a desktop
      // browser with classic scrollbars, which the composer must measure around.
      provider: playwright({
        launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
        contextOptions: recordVideo
          ? {
              viewport: { width: 1280, height: 800 },
              recordVideo: {
                dir: recordDir,
                size: { width: 1280, height: 800 },
              },
            }
          : undefined,
      }),
      headless: true,
      instances: [{ browser: 'chromium' }],
      ...(recordMode ? { viewport: { width: 1280, height: 800 } } : {}),
      screenshotDirectory: recordScreenshots
        ? recordDir
        : 'node_modules/.vite/vitest-browser/screenshots',
    },
  },
})
