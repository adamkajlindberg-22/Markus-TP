import { expect, test } from './stod.ts'

test('startbilden är ett foto från en annons, och inget påstår att den är AI-bearbetad', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByAltText('Grön innergård med pergola mellan husen i Täby Park')).toBeVisible()
  await expect(page.locator('.hero .credit')).toHaveText('Innergården vid Boulevarden 21 i Täby Park')
  await expect(page.getByText(/AI-bearbetad|Wikimedia/)).toHaveCount(0)
})
