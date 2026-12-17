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
    await expect(p.locator('.assignment')).toContainText('Текущая задача')
    await expect(p.getByRole('tab')).toHaveCount(10)
    await p.getByRole('tab', { name: 'Навыки' }).click()
    await expect(p.locator('.skill')).toHaveCount(24)
    await p.getByRole('tab', { name: 'Инвентарь' }).click()
    await expect(p.locator('.cargo')).toContainText('/ 8')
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
    await expect(p.locator('.assignment')).toContainText('Строительная площадка')
    await expect(p.locator('.assignment')).toContainText('0 / 12')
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
  test('saving an active resource reservation and restoring its cargo and route', async ({
    page: p,
  }) => {
    await button(p, '×5').click()
    await p.waitForFunction(
      () => document.querySelector('.date')?.textContent?.includes('День 2'),
      null,
      { timeout: 15000 },
    )
    await button(p, 'Пауза').click()
    await button(p, 'Сохранить').click()
    await expect(p.getByRole('status')).toContainText('Мир сохранён')
    const data = await p.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res) => {
        const open = indexedDB.open('living-nations')
        open.onsuccess = () => res(open.result)
      })
      const request = db.transaction('worlds').objectStore('worlds').get('manual')
      return await new Promise<number[]>((resolve) => {
        request.onsuccess = () => {
          const w = request.result
          resolve([
            w.version,
            w.sources.size,
            w.locks.size,
            w.people.filter((a: { route: number[] }) => a.route.length > 0).length,
          ])
          db.close()
        }
      })
    })
    expect(data[0]).toBe(4)
    expect(data[1]).toBeGreaterThan(100)
    expect(data[2]).toBeGreaterThan(0)
    expect(data[3]).toBeGreaterThan(0)
    await button(p, 'Настройки').click()
    await button(p, 'Загрузить мир').click()
    await button(p, 'Загрузить').click()
    await expect(p.getByRole('status')).toHaveText('Мир загружен')
    await expect(p.locator('.date')).toContainText('День 2')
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
  test('resident tabs, name, bookmark, camera tracking and saved preferences', async ({
    page: p,
  }) => {
    const tap = (name: string) => button(p, name).tap()
    await tap('Пауза')
    await p.locator('#tag0').tap()
    await p.locator('.side .link').last().tap()
    await tap('Переименовать')
    await p.getByLabel('Новое имя').fill('Лина Роща')
    await tap('Применить имя')
    await tap('В избранное')
    for (const name of [
      'Обзор',
      'Характер',
      'Потребности',
      'Здоровье',
      'Навыки',
      'Семья',
      'Отношения',
      'Воспоминания',
      'Биография',
      'Инвентарь',
    ]) {
      await p.getByRole('tab', { name, exact: true }).tap()
      await expect(p.getByRole('tabpanel', { name, exact: true })).toBeVisible()
      expect(await p.locator('.side').evaluate((s) => s.scrollWidth <= s.clientWidth)).toBe(true)
    }
    await tap('Следовать')
    await expect(p.locator('.following')).toContainText('Лина Роща')
    await tap('×50')
    await expect(p.locator('.date')).not.toContainText('День 1', { timeout: 10000 })
    await tap('Перестать следовать')
    await tap('Пауза')
    await tap('Сохранить')
    await expect(p.getByRole('status')).toContainText('Мир сохранён')
    await tap('Настройки')
    await tap('Загрузить мир')
    await tap('Загрузить')
    await expect(p.getByRole('status')).toContainText('Мир загружен')
    await tap('Нации')
    await p.locator('.relative').first().tap()
    await expect(p.locator('.person-title')).toContainText('Лина Роща')
    await p.getByRole('tab', { name: 'Биография' }).tap()
    await expect(p.getByRole('tabpanel')).toContainText('Смена имени')
  })
  test('tap, drag, pinch, landscape and narrow viewports', async ({ page: p, context }) => {
    await button(p, 'Пауза').tap()
    await p.locator('#tag0').tap()
    await expect(p.locator('.side')).toContainText('Запасы')
    await button(p, 'Закрыть').tap()
    await button(p, 'Постройки').tap()
    await p.touchscreen.tap(195, 348)
    await button(p, 'Осмотр').tap()
    await p.touchscreen.tap(195, 348)
    await expect(p.locator('.assignment')).toContainText('Строительная площадка')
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
test.describe('mobile economy', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('prices, rates, budget, trade map and manual policy persistence', async ({ page: p }) => {
    const tap = (name: string) => button(p, name).tap()
    const tab = (name: string) => p.getByRole('tab', { name, exact: true }).tap()
    await tap('Пауза')
    await tap('Экономика')
    await expect(p.getByRole('tab')).toHaveCount(11)
    await expect(p.locator('.economy table tbody tr')).toHaveCount(27)
    await tab('Цены')
    await p.getByLabel('Товар', { exact: true }).selectOption('bread')
    await tab('Налоги')
    const rate = p.getByRole('slider', { name: 'Подоходный' })
    await rate.fill('38')
    await expect(p.getByRole('checkbox')).not.toBeChecked()
    await tab('Государственный бюджет')
    await p.getByRole('slider', { name: 'Резерв' }).fill('32')
    await tap('Сохранить')
    await expect(p.getByRole('status')).toContainText('Мир сохранён')
    await tab('Торговля')
    await tap('Показать маршруты на карте')
    await tap('Экономика')
    await tab('Торговля')
    await tap('Скрыть маршруты')
    await tap('Настройки')
    await tap('Загрузить мир')
    await tap('Загрузить')
    await tap('Экономика')
    await tab('Налоги')
    await expect(rate).toHaveValue('38')
    await tab('Государственный бюджет')
    await expect(p.getByRole('slider', { name: 'Резерв' })).toHaveValue('32')
    await p.setViewportSize({ width: 320, height: 568 })
    for (const t of await p.getByRole('tab').all()) {
      await t.tap()
      expect(await p.locator('.economy').evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
    }
  })
})
