import { test, expect, type Page } from '@playwright/test'
const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await expect(page.locator('.dock')).toBeVisible()
})
test.afterEach(() => expect(errors).toEqual([]))
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 } })
  test('inspection, player actions and an IndexedDB round trip', async ({ page: p }) => {
    const click = (label: string) => button(p, label).click()
    const at = (x: number, y: number) => p.mouse.click(640 + (x - 76) * 15, 360 + (y - 52) * 15)
    await click('Пауза')
    await p.locator('#tag0').click()
    await expect(p.locator('.side')).toContainText('Наука')
    await p.locator('.side .link').last().click()
    await expect(p.locator('.side')).toContainText('Голод')
    await click('Закрыть')
    await click('Жители')
    await at(55, 46)
    await expect(p.locator('.stats span').first()).toHaveText('43')
    await click('Постройки')
    await at(55, 42)
    await expect(p.locator('.stats span').last()).toHaveText('28')
    await click('Осмотр')
    await at(55, 41.2)
    await expect(p.locator('.side h2')).toContainText('Дом')
    await click('Поселение')
    await at(78, 39)
    await expect(p.locator('.side h2')).toContainText('Солейн')
    await click('Ландшафт')
    await click('Вода')
    await at(80, 46)
    await click('Осмотр')
    await at(80, 46)
    await expect(p.locator('.side h2')).toContainText('Океан')
    await click('Сохранить')
    await expect(p.getByRole('status')).toHaveText('Мир сохранён')
    await click('Настройки')
    await click('Новый мир')
    await p.locator('#seed').fill('151')
    await click('Создать мир')
    await expect(p.locator('.stats span').first()).toHaveText('42')
    await click('Настройки')
    await click('Загрузить мир')
    await click('Загрузить')
    await expect(p.locator('.stats span').first()).toHaveText('49')
    await click('×2')
    await click('×5')
    await expect(p.locator('.date')).not.toContainText('День 1', { timeout: 15000 })
    await click('Пауза')
    await click('Журнал мира')
    await expect(p.locator('.event').first()).toBeVisible()
  })
  test('offline restart with all app assets cached', async ({ page, context }) => {
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('#tag0')).toBeVisible()
    await button(page, 'Настройки').click()
    await expect(page.locator('.side')).toContainText('Код мира')
  })
})
test.describe('touch', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  })
  test('tap, drag, pinch, landscape and narrow viewports', async ({ page: p, context }) => {
    await button(p, 'Пауза').tap()
    await p.locator('#tag0').tap()
    await expect(p.locator('.side')).toContainText('Запасы')
    await button(p, 'Закрыть').tap()
    await button(p, 'Жители').tap()
    await p.touchscreen.tap(195, 422)
    await expect(p.locator('.stats span').first()).toHaveText('43')
    await button(p, 'Осмотр').tap()
    const client = await context.newCDPSession(p)
    const gesture = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...coords: number[]) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: coords.map((x, id) => ({ x, id, y: 410 })),
      })
    const start = await p.locator('#tag0').boundingBox()
    await gesture('touchStart', 180)
    await gesture('touchMove', 240)
    await gesture('touchEnd')
    await expect
      .poll(async () => (await p.locator('#tag0').boundingBox())!.x)
      .toBeGreaterThan(start!.x + 40)
    await gesture('touchStart', 145, 245)
    await gesture('touchMove', 100, 290)
    await gesture('touchEnd')
    await expect(p.locator('.zoom span')).not.toHaveText('155%')
    await button(p, 'Общий вид').tap()
    await expect(p.locator('.zoom span')).toHaveText('155%')
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [768, 1024],
    ]) {
      await p.setViewportSize({ width, height })
      await button(p, 'Ландшафт').tap()
      await button(p, 'Равнина').tap()
      const cut = await p.locator('.editor,.dock button,.top>*').evaluateAll((nodes) =>
        nodes.some((n) => {
          const r = n.getBoundingClientRect()
          return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight
        }),
      )
      expect(cut).toBe(false)
      await button(p, 'Отменить').tap()
    }
  })
})
