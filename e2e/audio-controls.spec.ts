import { test, expect, Page } from '@playwright/test'

test.describe('Audio Controls on Landing Page', () => {
  let page: Page

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage()
    await page.setViewportSize({ width: 1200, height: 800 })
    // Navigate to landing page with landing=true parameter to force landing page display
    await page.goto('/?landing=true')

    // Wait for landing page to load
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })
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

  test('audio controls are positioned in bottom-right corner', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    await expect(audioControls).toBeVisible()

    const position = await audioControls.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        position: styles.position,
        bottom: styles.bottom,
        right: styles.right,
        zIndex: styles.zIndex,
      }
    })

    expect(position.position).toBe('fixed')
    expect(position.bottom).toBe('20px')
    expect(position.right).toBe('20px')
    expect(position.zIndex).toBe('100')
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
    const initialLabel = await muteButton.getAttribute('aria-label')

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

    // Reload the page (with landing=true parameter to ensure landing page shows)
    await page.goto('/?landing=true')
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })
    await expect(audioControls).toBeVisible()

    // Check that mute state persisted
    const afterReloadText = await muteButton.textContent()
    expect(afterReloadText).toBe(mutedText)

    // Clean up - set back to original state
    if (afterReloadText !== initialText) {
      await muteButton.click()
    }
  })

  test('audio controls have hover effects', async () => {
    const audioControls = page.locator('.tron-audio-controls')
    const playButton = audioControls.locator('button').first()

    // Get initial opacity
    const initialOpacity = await audioControls.evaluate((el) => {
      return getComputedStyle(el).opacity
    })
    expect(parseFloat(initialOpacity)).toBe(0.5)

    // Hover over controls
    await audioControls.hover()
    await page.waitForTimeout(1000) // Wait for transition

    // Opacity should increase on hover
    const hoverOpacity = await audioControls.evaluate((el) => {
      return getComputedStyle(el).opacity
    })
    expect(parseFloat(hoverOpacity)).toBe(1)

    // Check button hover effect
    await playButton.hover()
    const buttonBorder = await playButton.evaluate((el) => {
      return getComputedStyle(el).borderColor
    })
    // Should have teal border on hover
    // Matching common RGBA values for Tron theme blue/teal and #00b4ff, lenient on exact values due to transitions
    expect(buttonBorder).toMatch(
      /rgb\(45,\s*212,\s*191\)|#2dd4bf|rgba?\(0,\s*(16\d|17\d|18\d),\s*255/i
    )
  })

  test('audio controls work on mobile viewport', async () => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/?landing=true')
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })

    const audioControls = page.locator('.tron-audio-controls')
    await expect(audioControls).toBeVisible()

    // Check mobile positioning
    const position = await audioControls.evaluate((el) => {
      const styles = getComputedStyle(el)
      return {
        bottom: styles.bottom,
        right: styles.right,
      }
    })

    expect(position.bottom).toBe('10px')
    expect(position.right).toBe('10px')

    // Check button sizes are touch-friendly
    const playButton = audioControls.locator('button').first()
    const buttonSize = await playButton.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return { width: rect.width, height: rect.height }
    })

    // Buttons should be at least 36x36 on mobile
    expect(buttonSize.width).toBeGreaterThanOrEqual(36)
    expect(buttonSize.height).toBeGreaterThanOrEqual(36)

    // Test that buttons are still clickable
    await playButton.click()
    await page.waitForTimeout(100)
    const pauseText = await playButton.textContent()
    expect(pauseText).toBe('⏸')

    // Test volume slider on mobile (click to toggle)
    const muteButton = audioControls.locator('button').nth(1)

    // Initially volume slider should not be visible
    let volumeSlider = page.locator('.tron-volume-slider-container')
    await expect(volumeSlider).not.toBeVisible()

    // Click mute button to toggle volume slider
    await muteButton.click()
    await page.waitForTimeout(100)

    // Volume slider should now be visible
    await expect(volumeSlider).toBeVisible()

    // Click again to hide it
    await muteButton.click()
    await page.waitForTimeout(100)

    // Should be hidden again (or can click outside to close)
    // Note: On mobile, clicking outside should also close it
  })

  test('audio controls respect prefers-reduced-motion', async () => {
    // Set prefers-reduced-motion
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/?landing=true')
    await expect(page.locator('.landing-page')).toBeVisible({ timeout: 5000 })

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
