import AxeBuilder from '@axe-core/playwright'
import { expect, ga, laddaUpp, omDagar, telefonfoto, test } from './stod.ts'

test('alla sidor klarar WCAG 2.2 AA i ljust och mörkt läge och ryms på skärmen', async ({ page, v }) => {
  test.slow()
  const h = await v.nyttHem({ pris: '3 100 000', rubrik: 'Tvåa' })
  await v.db.query('update listings set kall_id = $2, saknas_sedan = now() where id = $1', [h.id, `test-${h.id}`])
  await v.api({ gor: 'visning', id: h.id, dag: omDagar(4), fran: '12:00', till: '12:30', platser: '3' })
  await v.db.query(
    `insert into leads (id, typ, listing_id, namn, epost, telefon, meddelande, samtycke, status)
     values (gen_random_uuid(), 'intresse', $1, 'Anna-Karin Långtefternamnsson-Österåkersgren', 'anna-karin.langtefternamnsson-osterakersgren@example.test', '070-000 00 00', 'Hej', now(), 'ny')`,
    [h.id],
  )
  await ga(page, `/admin/hem/${h.id}/bilder`)
  await laddaUpp(page, [await telefonfoto('1.jpg', '#bfd4e6', 600, 400), await telefonfoto('2.jpg', '#5b1a2e', 600, 400)])
  await page.getByLabel('Rum på bild 1').selectOption('Kök')
  const bas = `/admin/hem/${h.id}`
  for (const adress of ['/admin', '/admin/hem/ny', bas, `${bas}/bilder`, `${bas}/visningar`, `${bas}/forhandsgranska`, '/admin/ej-annonserade', '/admin/anmalningar']) {
    await ga(page, adress)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze()
      expect([adress, colorScheme, ...violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(' | ')}`)]).toEqual([adress, colorScheme])
    }
    const { sida, skarm } = await page.evaluate(() => ({ sida: document.documentElement.scrollWidth, skarm: innerWidth }))
    expect([adress, sida]).toEqual([adress, Math.min(sida, skarm)])
  }
})
