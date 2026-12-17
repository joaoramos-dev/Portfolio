import { expect, test } from '@playwright/test'

const TAB_TITLE = 'joaoramos@dev:~$'

// Noise from software rendering (SwiftShader) and GPU drivers, not from the app.
const IGNORED_CONSOLE_ERRORS = [/GL Driver Message/i, /GPU stall due to ReadPixels/i, /Automatic fallback to software WebGL/i]

/** Collects console errors, uncaught exceptions and third-party font requests for a page. */
function watchPage(page) {
  const problems = []
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (!IGNORED_CONSOLE_ERRORS.some((pattern) => pattern.test(text))) problems.push(`console.error: ${text}`)
  })
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('request', (request) => {
    const { hostname } = new URL(request.url())
    if (hostname === 'fonts.googleapis.com' || hostname === 'fonts.gstatic.com') problems.push(`third-party font request: ${request.url()}`)
  })
  return problems
}

const loadingOverlay = (page) => page.locator('.loading-overlay')

/**
 * The chromium project renders WebGL in software (SwiftShader): the app runs the scene in lite
 * mode with a dismissible notice instead of blocking it.
 */
async function expectLiteNotice(page) {
  const notice = page.locator('.lite-notice')
  await expect(notice).toContainText(/hardware acceleration|aceleração de hardware/)
  await notice.getByRole('button').click()
  await expect(notice).toHaveCount(0)
}

for (const locale of ['pt-BR', 'en-US']) {
  test.describe(`${locale} visitor`, () => {
    test.use({ locale })

    test('loads the scene without errors', async ({ page }) => {
      const problems = watchPage(page)
      await page.goto('/')
      await expect(page).toHaveTitle(TAB_TITLE)
      await expect(page.locator('html')).toHaveAttribute('lang', locale === 'en-US' ? 'en' : 'pt-BR')
      await expect(page.locator('.experience canvas')).toBeVisible()
      // The overlay unmounts once every scene part reports ready (models, textures, lightmaps).
      await expect(loadingOverlay(page)).toHaveCount(0, { timeout: 150_000 })
      await expect(page.locator('.static-fallback')).toHaveCount(0)
      await expectLiteNotice(page)
      // Self-hosted fonts resolve under the family names the CSS and the terminal canvas use.
      for (const font of ['9px "DM Mono"', '12px "DM Sans"', '600 20px "Playfair Display"']) {
        expect(await page.evaluate(async (spec) => (await document.fonts.load(spec)).length, font), font).toBeGreaterThan(0)
      }
      expect(problems).toEqual([])
    })
  })
}

test.describe('keyboard access to the terminal', () => {
  // Reduced motion: camera cuts and an instant boot, so nothing waits on animations.
  test.use({ locale: 'en-US', reducedMotion: 'reduce' })

  test('Tab to Computer, run help, Esc back', async ({ page }) => {
    const problems = watchPage(page)
    await page.goto('/')
    await expect(loadingOverlay(page)).toHaveCount(0, { timeout: 150_000 })

    const computerButton = page.getByRole('button', { name: 'Computer: project terminal' })
    await expect(computerButton).toBeEnabled()
    for (let presses = 0; presses < 20; presses += 1) {
      if (await computerButton.evaluate((element) => element === document.activeElement)) break
      await page.keyboard.press('Tab')
    }
    await expect(computerButton).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Project terminal' })).toBeVisible()
    const input = page.getByRole('textbox', { name: 'Terminal command' })
    await expect(input).toBeEnabled()
    await expect(input).toBeFocused()

    await page.keyboard.type('help', { delay: 60 })
    await page.keyboard.press('Enter')
    // Screen-reader mirror of the canvas transcript (TerminalInput.jsx).
    const transcript = page.locator('[aria-live="polite"][aria-label="Terminal output"]')
    for (const command of ['whoami', 'whatido', 'roles', 'stats --user', 'contact', 'projects', 'help']) {
      await expect(transcript).toContainText(command)
    }

    // The hidden game takes the keys: Esc closes it first, and only then leaves the computer.
    await page.keyboard.type('snake', { delay: 60 })
    await page.keyboard.press('Enter')
    await expect(transcript).toContainText('arrows or WASD move')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Escape')
    await expect(transcript).toContainText('Stacks: ')
    await expect(page.getByRole('heading', { name: 'Project terminal' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Project terminal' })).toHaveCount(0)
    await expect(input).toBeDisabled()
    await expect(computerButton).toBeFocused()
    expect(problems).toEqual([])
  })
})

test.describe('mural scroll-through', () => {
  test.use({ locale: 'en-US', reducedMotion: 'reduce' })

  test('scroll and keys move paper by paper, then loop through the board', async ({ page }) => {
    const problems = watchPage(page)
    await page.goto('/')
    await expect(loadingOverlay(page)).toHaveCount(0, { timeout: 150_000 })
    await expectLiteNotice(page)

    // The scene menu: one icon button per hotspot, named for screen readers.
    const muralButton = page.getByRole('button', { name: 'Board: about me' })
    await expect(muralButton).toBeEnabled()
    await muralButton.focus()
    await page.keyboard.press('Enter')
    const panel = page.locator('.focus-panel')
    // The mural HUD keeps only the title and the way back; the papers carry the content.
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('About me & skills')
    await expect(panel).not.toContainText('Software Engineer')
    const cue = page.locator('.mural-scroll')
    const count = cue.locator('.mural-scroll-count')
    // On the whole board the cue shows a word instead of the counter.
    const boardCue = cue.locator('.mural-scroll-wheel-word')
    const live = page.locator('.mural-announce')
    await expect(boardCue).toHaveText('SCROLL')
    await expect(live).toContainText('Scroll to investigate')

    await page.mouse.move(640, 360)
    await page.mouse.wheel(0, 120)
    await expect(live).toHaveText('Paper 1 of 10: Case file')
    await expect(count).toHaveText('01 / 10')

    await page.keyboard.press('ArrowDown')
    await expect(live).toHaveText('Paper 2 of 10: Origin: Teresópolis')
    await page.keyboard.press('End')
    await expect(live).toHaveText('Paper 10 of 10: Modus operandi')
    await expect(count).toHaveText('10 / 10')
    // After the last paper comes the whole board, then the first paper again.
    await page.keyboard.press('ArrowDown')
    await expect(boardCue).toHaveText('SCROLL')
    await page.keyboard.press('ArrowDown')
    await expect(count).toHaveText('01 / 10')
    await page.keyboard.press('ArrowUp')
    await expect(boardCue).toHaveText('SCROLL')

    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(cue).toHaveCount(0)
    // The papers' text is also in the DOM, for screen readers and crawlers.
    await expect(page.locator('.sr-summary')).toContainText('Evidence #1')
    await expect(page.locator('.sr-summary')).toContainText('MCP · A2A · LangChain · LangGraph')
    expect(problems).toEqual([])
  })
})

test.describe('without WebGL @no-webgl', () => {
  test.use({ locale: 'en-US' })

  test('shows the static fallback with working links', async ({ page }) => {
    const problems = watchPage(page)
    await page.goto('/')
    await expect(page).toHaveTitle(TAB_TITLE)
    const fallback = page.locator('.static-fallback')
    await expect(fallback).toBeVisible()
    await expect(fallback.getByRole('status')).toContainText('does not support WebGL')
    await expect(fallback.getByRole('heading', { level: 1, name: 'João Ramos' })).toBeVisible()
    const github = fallback.getByRole('link', { name: 'github.com/joaoramos-dev' })
    await expect(github).toHaveAttribute('href', 'https://github.com/joaoramos-dev')
    await expect(github).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(page.locator('.experience canvas')).toHaveCount(0)
    expect(problems).toEqual([])
  })
})
