import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOMT } from '../../lib/filter.ts'
import { andringar, koa, lasAndringar, lasKontominne, medKonto, slaIhop, tillampa, type Andring } from '../../lib/konto.ts'
import { TOMT_MINNE, angra, borjaOm, las, satSparat, sparaSokning, svep, type Minne } from '../../lib/minne.ts'

const m = (d: Partial<Minne>): Minne => ({ ...TOMT_MINNE, ...d })
const TABY = { ...TOMT, a: 'Täby Park' }
const TREOR = { ...TOMT, r: '3' }

test('inget försvinner när webbläsaren flyttas till kontot', () => {
  const { minne } = slaIhop(
    m({ saved: ['a', 'b'], notes: { a: 'Kontots' }, liked: ['a'], nope: ['x'], searches: [TABY] }),
    m({ saved: ['c', 'a'], notes: { c: 'Ny' }, liked: ['c'], nope: ['y'], searches: [TREOR, TABY] }),
  )
  assert.deepEqual(minne.saved, ['c', 'a', 'b'])
  assert.deepEqual(minne.notes, { a: 'Kontots', c: 'Ny' })
  assert.deepEqual([minne.liked, minne.nope], [['a', 'c'], ['x', 'y']])
  assert.deepEqual(minne.searches, [TREOR, TABY])
})

test('två olika anteckningar om samma hem behålls båda, men aldrig dubbelt', () => {
  const konto = m({ notes: { a: 'Fråga om hissen', b: 'Lika', c: 'Ljust. Hög takhöjd' } })
  const har = m({ notes: { a: 'Fin utsikt', b: 'Lika', c: 'Hög takhöjd', d: '' } })
  const { minne } = slaIhop(konto, har)
  assert.deepEqual(minne.notes, { a: 'Fråga om hissen\n\nFin utsikt', b: 'Lika', c: 'Ljust. Hög takhöjd' })
  assert.deepEqual(slaIhop(minne, har).minne, minne, 'en andra flytt ändrar inget')
})

test('ett gillat hem förblir gillat även om det valdes bort på den andra enheten', () => {
  for (const [konto, har] of [[m({ liked: ['a'] }), m({ nope: ['a'] })], [m({ nope: ['a'] }), m({ liked: ['a'] })]] as const) {
    const { minne } = slaIhop(konto, har)
    assert.deepEqual([minne.liked, minne.nope], [['a'], []])
  }
})

test('kontots önskemål behålls och luckorna fylls från webbläsaren', () => {
  const konto = m({ prof: { name: 'Eva', rmin: '3', max: '', area: '', when: '', feats: [] } })
  const { minne, behollKontots } = slaIhop(konto, m({ prof: { name: 'Eva', rmin: '2', max: '5000000', feats: ['Balkong'] } }))
  assert.deepEqual(minne.prof, { name: 'Eva', rmin: '3', max: '5000000', area: '', when: '', feats: ['Balkong'] })
  assert.equal(behollKontots, true)
  assert.equal(slaIhop(TOMT_MINNE, konto).behollKontots, false)
  assert.deepEqual(slaIhop(TOMT_MINNE, konto).minne.prof, konto.prof)
  assert.equal(slaIhop(TOMT_MINNE, TOMT_MINNE).minne.prof, null)
})

test('varje handling blir ändringar som ger samma resultat på kontot', () => {
  const steg: ((x: Minne) => Minne)[] = [
    (x) => satSparat(x, 'a', true),
    (x) => svep(x, 'b', 'y'),
    (x) => svep(x, 'c', 'n'),
    (x) => ({ ...x, notes: { ...x.notes, a: 'Hej' } }),
    (x) => ({ ...x, prof: { name: 'Eva', feats: ['Hiss'] } }),
    (x) => sparaSokning(x, TABY),
    (x) => sparaSokning(x, TREOR),
    angra,
    (x) => satSparat(x, 'a', false),
    (x) => ({ ...x, notes: { ...x.notes, a: '' } }),
    borjaOm,
    (x) => ({ ...x, searches: [] }),
    () => TOMT_MINNE,
  ]
  let har = TOMT_MINNE
  let konto = TOMT_MINNE
  for (const gor of steg) {
    const efter = gor(har)
    konto = tillampa(konto, andringar(har, efter))
    har = efter
    const jamfor = (x: Minne) => ({ s: x.saved, l: x.liked, n: x.nope, p: x.prof, q: x.searches, a: Object.entries(x.notes).filter(([, t]) => t) })
    assert.deepEqual(jamfor(konto), jamfor(har), gor.toString())
  }
  assert.deepEqual(andringar(har, har), [])
})

test('flera nya sparade hem behåller sin ordning', () => {
  const till = m({ saved: ['c', 'b', 'a'], searches: [TREOR, TABY] })
  const efter = tillampa(TOMT_MINNE, andringar(TOMT_MINNE, till))
  assert.deepEqual([efter.saved, efter.searches], [till.saved, till.searches])
})

test('kön behåller bara den senaste ändringen av samma sak', () => {
  const skriv = (text: string): Andring => ({ t: 'anteckning', hem: 'a', text })
  const spara: Andring = { t: 'sparat', hem: 'a', pa: true }
  assert.deepEqual(koa([skriv('H'), spara], [skriv('He'), skriv('Hej')]), [spara, skriv('Hej')])
  assert.equal(koa([{ t: 'sokning', filter: TABY, pa: true }], [{ t: 'sokning', filter: TREOR, pa: true }]).length, 2)
})

test('det som hämtas från kontot rör inte ångra för svep som finns kvar', () => {
  const har = svep(svep(m({ saved: ['z'], cmp: ['z'] }), 'a', 'y'), 'b', 'n')
  const efter = medKonto(har, m({ saved: ['a'], liked: ['a'] }))
  assert.deepEqual(efter.log, [{ id: 'a', d: 'y', had: false }])
  assert.deepEqual(efter.cmp, [])
  assert.deepEqual(efter.saved, ['a'])
})

test('servern tar bara emot ändringar med rätt form', () => {
  const ok: Andring[] = [
    { t: 'sparat', hem: 'a', pa: true },
    { t: 'anteckning', hem: 'a', text: 'Hej' },
    { t: 'svep', hem: 'a', d: null },
    { t: 'profil', prof: { name: 'Eva', rmin: '', max: '', area: '', when: '', feats: [] } },
    { t: 'sokning', filter: TABY, pa: false },
  ]
  assert.deepEqual(lasAndringar(JSON.parse(JSON.stringify(ok))), ok)
  const trasiga = [
    null, 'x', {}, [null], [{ t: 'annat' }], [{ t: 'sparat', hem: 1, pa: true }], [{ t: 'sparat', hem: 'a' }],
    [{ t: 'svep', hem: 'a', d: 'z' }], [{ t: 'anteckning', hem: 'a', text: 'x'.repeat(20001) }],
    [{ t: 'sokning', filter: null, pa: true }], [{ t: 'profil', prof: 5 }], Array(1001).fill(ok[0]),
  ]
  for (const v of trasiga) assert.equal(lasAndringar(v), null, JSON.stringify(v)?.slice(0, 80))
})

test('en profil med orimligt långa fält kortas, så att den får plats på kontot', () => {
  const [a] = lasAndringar([{ t: 'profil', prof: { name: 'x'.repeat(500), feats: Array(99).fill('y'.repeat(500)) } }])!
  assert.ok(a?.t === 'profil' && a.prof!.name!.length === 60 && JSON.stringify(a.prof).length < 2000)
})

test('gamla sparade uppgifter från prototypen går att flytta', () => {
  const { minne } = slaIhop(TOMT_MINNE, las('{"saved":["a"],"liked":["a"],"searches":[{"a":"Täby Park"}]}'))
  assert.deepEqual([minne.saved, minne.liked, minne.searches], [['a'], ['a'], [TABY]])
})

test('ett minne som skickas till servern får alltid plats', () => {
  const k = lasKontominne({ saved: ['a', 5], notes: { a: 'x'.repeat(50_000) }, prof: { name: 'y'.repeat(500) }, searches: [{ q: 'z'.repeat(500) }] })
  assert.deepEqual([k.saved, k.notes.a!.length, k.prof!.name!.length, k.searches[0]!.q.length], [['a'], 20_000, 60, 80])
  assert.deepEqual(lasKontominne('skräp').saved, [])
})
