import { test, expect, Page } from '@playwright/test'

const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
]

async function unlockAudioControls(page: Page) {
  for (const key of KONAMI_SEQUENCE) {
    await page.keyboard.press(key)
  }
}

test.describe('Audio Controls on Landing Page', () => {
  let page: Page

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage()
    await page.setViewportSize({ width: 1200, height: 800 })
    // Navigate to landing page with landing=true parameter to force landing page display
    await page.goto('/?landing=true')

    // Wait for landing page to load
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })
    await expect(page.locator('.tron-audio-controls')).toHaveCount(0)
    await unlockAudioControls(page)
  })

  test.afterEach(async () => {
    await page.close()
  })

  test('audio controls are visible on landing page', async () => {
    // Check that audio controls container exists
    const audioControls = page.locator('.tron-audio-controls')
    await expect(audioControls).toBeVisible()

    // Check for play/pause button
    const playButton = audioControls.locator('button[aria-label="Play"]')
    await expect(playButton).toBeVisible()

    // Check for mute/unmute button
    const muteButton = audioControls.locator('button').nth(1)
    await expect(muteButton).toBeVisible()
  })

  test('audio controls are positioned near bottom-center', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    await expect(audioControls).toBeVisible()

    const position = await audioControls.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        position: styles.position,
        zIndex: styles.zIndex,
      }
    })

    const viewport = page.viewportSize()
    expect(viewport).toBeTruthy()

    const bounds = await audioControls.boundingBox()
    expect(bounds).toBeTruthy()

    const centerX = bounds!.x + bounds!.width / 2
    const viewportCenterX = viewport!.width / 2
    const bottomGap = viewport!.height - (bounds!.y + bounds!.height)

    expect(position.position).toBe('fixed')
    expect(position.zIndex).toBe('1000')
    expect(Math.abs(centerX - viewportCenterX)).toBeLessThan(6)
    expect(bottomGap).toBeGreaterThanOrEqual(20)
    expect(bottomGap).toBeLessThanOrEqual(40)
  })

  test('play button toggles between play and pause states', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const playButton = audioControls.locator('button').first()

    // Initial state should be play (▶)
    const initialText = await playButton.textContent()
    expect(initialText).toBe('▶')
    await expect(playButton).toHaveAttribute('aria-label', 'Play')

    // Click to play (will attempt to play even if audio file is missing)
    await playButton.click()
    await page.waitForTimeout(100)

    // After clicking, should show pause (⏸)
    const pauseText = await playButton.textContent()
    expect(pauseText).toBe('⏸')
    await expect(playButton).toHaveAttribute('aria-label', 'Pause')

    // Click again to pause
    await playButton.click()
    await page.waitForTimeout(100)

    // Should be back to play
    const playText = await playButton.textContent()
    expect(playText).toBe('▶')
    await expect(playButton).toHaveAttribute('aria-label', 'Play')
  })

  test('mute button toggles between mute and unmute states', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const muteButton = audioControls.locator('button').nth(1)

    // Get initial state (depends on localStorage)
    const initialText = await muteButton.textContent()

    // Click to toggle
    await muteButton.click()
    await page.waitForTimeout(100)

    // State should have changed
    const toggledText = await muteButton.textContent()
    expect(toggledText).not.toBe(initialText)

    // Click again to toggle back
    await muteButton.click()
    await page.waitForTimeout(100)

    // Should be back to initial state
    const finalText = await muteButton.textContent()
    expect(finalText).toBe(initialText)
  })

  test('mute preference persists across page reloads', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const muteButton = audioControls.locator('button').nth(1)

    // Set to muted state
    const initialText = await muteButton.textContent()
    await muteButton.click()
    await page.waitForTimeout(100)

    const mutedText = await muteButton.textContent()
    const mutedLabel = await muteButton.getAttribute('aria-label')
    if (!mutedLabel) throw new Error('Mute button has no accessible label')

    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('tron-audio-muted')))
      .toBe(mutedLabel === 'Unmute' ? 'true' : 'false')

    // Reload the page (with landing=true parameter to ensure landing page shows)
    await page.goto('/?landing=true')
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })
    await expect(audioControls).toHaveCount(0)
    await unlockAudioControls(page)
    await expect(audioControls).toBeVisible()

    // Check that mute state persisted
    await expect(muteButton).toHaveAttribute('aria-label', mutedLabel)
    await expect(muteButton).toHaveText(mutedText ?? '')
    const afterReloadText = await muteButton.textContent()

    // Clean up - set back to original state
    if (afterReloadText !== initialText) {
      await muteButton.click()
    }
  })

  test('audio controls have hover effects', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const playButton = audioControls.locator('button').first()

    const initialState = await audioControls.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        opacity: styles.opacity,
        boxShadow: styles.boxShadow,
        transform: styles.transform,
      }
    })

    expect(parseFloat(initialState.opacity)).toBe(1)

    // Hover over controls
    await audioControls.hover()
    await page.waitForTimeout(350)

    const hoverState = await audioControls.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        opacity: styles.opacity,
        boxShadow: styles.boxShadow,
        transform: styles.transform,
      }
    })

    expect(parseFloat(hoverState.opacity)).toBe(1)
    expect(hoverState.boxShadow).not.toBe(initialState.boxShadow)
    expect(hoverState.transform).not.toBe(initialState.transform)

    // Check button hover effect
    const buttonInitial = await playButton.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        backgroundColor: styles.backgroundColor,
        transform: styles.transform,
      }
    })

    await playButton.hover()
    await page.waitForTimeout(200)

    const buttonHover = await playButton.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        backgroundColor: styles.backgroundColor,
        transform: styles.transform,
      }
    })

    expect(buttonHover.backgroundColor).not.toBe(buttonInitial.backgroundColor)
    expect(buttonHover.transform).not.toBe(buttonInitial.transform)
  })

  test('audio controls work on mobile viewport', async () => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/?landing=true')
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })
    await unlockAudioControls(page)

    const audioControls = page.locator('.tron-audio-controls')
    await expect(audioControls).toBeVisible()

    const viewport = page.viewportSize()
    expect(viewport).toBeTruthy()

    const bounds = await audioControls.boundingBox()
    expect(bounds).toBeTruthy()

    const centerX = bounds!.x + bounds!.width / 2
    const viewportCenterX = viewport!.width / 2
    const bottomGap = viewport!.height - (bounds!.y + bounds!.height)

    // Mobile layout remains centered, lifted to avoid bottom control bar overlap.
    expect(Math.abs(centerX - viewportCenterX)).toBeLessThan(6)
    expect(bottomGap).toBeGreaterThanOrEqual(70)
    expect(bottomGap).toBeLessThanOrEqual(120)

    // Check button sizes are touch-friendly
    const playButton = audioControls.locator('button').first()
    const buttonSize = await playButton.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return { width: rect.width, height: rect.height }
    })

    // Buttons should remain comfortably touchable.
    expect(buttonSize.width).toBeGreaterThanOrEqual(28)
    expect(buttonSize.height).toBeGreaterThanOrEqual(28)

    // Test that buttons are still clickable
    await playButton.click()
    await page.waitForTimeout(100)
    const pauseText = await playButton.textContent()
    expect(pauseText).toBe('⏸')

    // Volume slider is inline and always visible in current control design.
    const volumeSlider = audioControls.locator('.tron-volume-slider')
    await expect(volumeSlider).toBeVisible()
  })

  test('audio controls respect prefers-reduced-motion', async () => {
    // Set prefers-reduced-motion
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/?landing=true')
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })
    await unlockAudioControls(page)

    const audioControls = page.locator('.tron-audio-controls')
    const playButton = audioControls.locator('button').first()

    // Click play
    await playButton.click()
    await page.waitForTimeout(1000)

    // With reduced motion, audio should pause automatically
    const buttonText = await playButton.textContent()
    expect(buttonText).toBe('▶') // Should be back to play state
  })

  test('audio controls have proper ARIA labels', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const playButton = audioControls.locator('button').first()
    const muteButton = audioControls.locator('button').nth(1)

    // Check play button ARIA
    await expect(playButton).toHaveAttribute('aria-label', 'Play')
    await expect(playButton).toHaveAttribute('title', 'Play music')

    // Check mute button ARIA (will be either Mute or Unmute)
    const muteLabel = await muteButton.getAttribute('aria-label')
    expect(muteLabel === 'Mute' || muteLabel === 'Unmute').toBe(true)
  })

  test('TronScene receives frequency data when audio plays', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const playButton = audioControls.locator('button').first()

    // Click play
    await playButton.click()
    await page.waitForTimeout(500)

    // Check that TronScene component exists and is rendering
    const canvas = page.locator('canvas')
    await expect(canvas).toBeVisible()

    // Verify that the frequency data flow is set up
    // (We can't test actual audio without the MP3 file, but we can verify the component structure)
    const tronScene = page.locator('.landing-page')
    await expect(tronScene).toBeVisible()
  })

  test('audio controls do not interfere with page interaction', async () => {
    const audioControls = page.locator('.tron-audio-controls')

    // Check that controls have pointer-events enabled
    const pointerEvents = await audioControls.evaluate((el) => {
      return getComputedStyle(el).pointerEvents
    })
    expect(pointerEvents).not.toBe('none')

    // But the container below should not be affected
    const landingPage = page.locator('.landing-page')
    const canInteract = await landingPage.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    })
    expect(canInteract).toBe(true)

    // Verify buttons are interactive
    const playButton = audioControls.locator('button').first()
    await expect(playButton).toBeEnabled()
  })
})

test.describe('Tron music theme unlock', () => {
  test('reveals the editor theme without starting audio', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 })
    await page.goto('/')

    await page.getByRole('button', { name: 'View', exact: true }).hover()
    const themeSelect = page.getByLabel('Theme')
    const musicOption = themeSelect.locator('option[value="tron-music"]')

    await expect(musicOption).toHaveCount(0)
    await expect(page.locator('.tron-audio-controls')).toHaveCount(0)

    await unlockAudioControls(page)
    await expect(musicOption).toHaveCount(1)

    await themeSelect.selectOption('tron-music')
    const audioControls = page.locator('.tron-audio-controls')
    await expect(audioControls).toBeVisible()
    await expect(audioControls.getByRole('button', { name: 'Play' })).toBeVisible()
    await expect(audioControls.getByRole('button', { name: 'Pause' })).toHaveCount(0)
  })
})
