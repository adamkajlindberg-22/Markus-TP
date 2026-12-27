import type { Koppling } from './hem-sql.ts'

/**
 * Arbetar inloggad som en viss användare. Databasens behörighetsregler gäller då fullt ut, så en
 * miss i koden kan inte visa eller ändra någon annans uppgifter.
 */
export async function som<T>(db: Koppling, id: string, arbete: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role authenticated')
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: 'authenticated' })])
    const svar = await arbete()
    await db.query('commit')
    return svar
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}
