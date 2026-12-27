/**
 * Startar Supabases inloggning och bildlagring och en testinkorg på den här datorn. Inga mejl lämnar
 * datorn, alla hamnar på http://127.0.0.1:54324. Bilderna sparas i .lokal-konto/filer/. Programmen
 * hämtas en gång till .lokal-konto/ och kontrolleras mot kända kontrollsummor. Skriptet är för Linux.
 * På andra datorer: `npx supabase start`.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash, createHmac } from 'node:crypto'
import { existsSync, openSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { medDatabas } from './databas.ts'

const PORT = { supabase: 54321, inkorg: 54324, smtp: 54325, auth: 54326, lagring: 54327, lagringAdmin: 54328 }
const HEMLIGHET = 'bara-for-den-har-datorn-0123456789abcdef'
const mapp = fileURLToPath(new URL('../.lokal-konto/', import.meta.url))
const PROGRAM = {
  auth: {
    adress: 'https://github.com/supabase/auth/releases/download/v2.200.0/auth-v2.200.0-x86.tar.gz',
    sha256: '84447339cac18d6932a2fb849e021056c9e0a8a74a65c433cde9af16851dafe1',
  },
  mailpit: {
    adress: 'https://github.com/axllent/mailpit/releases/download/v1.35.1/mailpit-linux-amd64.tar.gz',
    sha256: 'f4c0d62fcb32faa9747037990dc7667a255224055c9ed482511448fd85e94e20',
  },
  // Senaste versionen som går på Node 22. Den finns bara som källkod och byggs därför första gången.
  lagring: {
    adress: 'https://codeload.github.com/supabase/storage/tar.gz/refs/tags/v1.45.2',
    sha256: '7c023ee52a1952188a41b31809c10cadbb02c7067c0bbb0d2358f00bd2ed9f18',
  },
}

function kor(program: string, argument: string[], miljo?: Record<string, string>, cwd?: string) {
  const { status, stderr, error } = spawnSync(program, argument, { env: { ...process.env, ...miljo }, cwd, encoding: 'utf8' })
  if (status !== 0) throw new Error(`${program} misslyckades: ${error?.message ?? stderr.slice(-2000)}`)
}

async function hamta(namn: keyof typeof PROGRAM, klart = namn as string) {
  const { adress, sha256 } = PROGRAM[namn]
  const till = `${mapp}${namn}-${sha256.slice(0, 12)}`
  if (existsSync(`${till}/${klart}`)) return till
  console.log(`Hämtar ${namn} ...`)
  await mkdir(till, { recursive: true })
  const arkiv = `${till}.tar.gz`
  // curl följer datorns inställningar för proxy och certifikat, vilket Nodes fetch inte alltid gör.
  kor('curl', ['-fsSL', '--retry', '3', '-o', arkiv, adress])
  const summa = createHash('sha256').update(await readFile(arkiv)).digest('hex')
  if (summa !== sha256) {
    await rm(arkiv)
    throw new Error(`${namn} har fel kontrollsumma (${summa}) och används inte.`)
  }
  kor('tar', ['xzf', arkiv, '-C', till, ...(namn === 'lagring' ? ['--strip-components', '1'] : [])])
  await rm(arkiv)
  return till
}

async function hamtaLagring() {
  const klart = 'dist/start/server.js'
  const till = await hamta('lagring', klart)
  if (existsSync(`${till}/${klart}`)) return till
  console.log('Bygger bildlagringen. Det behövs bara första gången ...')
  kor('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {}, till)
  kor('npx', ['patch-package'], {}, till)
  kor('npm', ['rebuild', 'fs-xattr', 'esbuild'], {}, till)
  kor(process.execPath, ['build.js'], {}, till)
  kor('npx', ['resolve-tspaths'], {}, till)
  return till
}

/** En nyckel som bara gäller på den här datorn. */
function nyckel(roll: string) {
  const del = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const text = `${del({ alg: 'HS256', typ: 'JWT' })}.${del({ role: roll, exp: Math.floor(Date.now() / 1000) + 365 * 24 * 3600 })}`
  return `${text}.${createHmac('sha256', HEMLIGHET).update(text).digest('base64url')}`
}

async function starta(namn: string, program: string, argument: string[], miljo: Record<string, string> = {}, cwd = mapp) {
  const logg = openSync(`${mapp}${namn}.log`, 'w')
  const barn = spawn(program, argument, { env: { ...process.env, ...miljo }, cwd, detached: true, stdio: ['ignore', logg, logg] })
  barn.unref()
  await writeFile(`${mapp}${namn}.pid`, String(barn.pid))
}

async function svarar(adress: string) {
  for (let i = 0; i < 60; i++) {
    if ((await fetch(adress).catch(() => null))?.ok) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`${adress} svarar inte. Se loggarna i .lokal-konto/.`)
}

async function stoppa() {
  for (const namn of ['auth', 'lagring', 'mailpit', 'port']) {
    const pid = await readFile(`${mapp}${namn}.pid`, 'utf8').catch(() => '')
    if (!pid) continue
    // Numret kan ha återanvänts av ett annat program, så bara våra egna stoppas.
    const vart = async () => /\.lokal-konto|lokal-port\.ts/.test(await readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => ''))
    if (await vart()) process.kill(Number(pid))
    // Programmet släpper sin port först när det har avslutats. Startas nästa innan dess kommer det inte igång.
    for (let i = 0; await vart(); i++) {
      // Bildlagringen kan vänta länge på öppna anslutningar. Filerna är redan skrivna, så den får avbrytas.
      if (i === 8) process.kill(Number(pid), 'SIGKILL')
      if (i === 40) throw new Error(`${namn} (process ${pid}) går inte att stoppa.`)
      await new Promise((r) => setTimeout(r, 250))
    }
    await rm(`${mapp}${namn}.pid`)
  }
}

if (process.argv[2] === 'stop') {
  await stoppa()
  console.log('Inloggningen, bildlagringen och testinkorgen är stoppade.')
} else {
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    console.error('Skriptet är för Linux (x64). Kör `npx supabase start` i stället, det kräver Docker.')
    process.exit(1)
  }
  await stoppa()
  await mkdir(mapp, { recursive: true })
  const [auth, mailpit, lagring] = [await hamta('auth'), await hamta('mailpit'), await hamtaLagring()]
  await medDatabas(async (db, url) => {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('DATABASE_URL måste peka på den här datorn.')
    await db.query(await readFile(new URL('../supabase/lokal/roller.sql', import.meta.url), 'utf8'))
    // Rättigheterna är desamma som i Supabase. Utan dem kan databasens regler inte fråga vem som är inloggad.
    await db.query('create schema if not exists auth; grant usage on schema auth to anon, authenticated, service_role')
    const databas = url.href
    url.search = '?search_path=auth&sslmode=disable'
    const mall = `http://127.0.0.1:${PORT.supabase}/mallar/inloggning.html`
    const amne = 'Logga in på Markus Lindhés sida'
    const miljo = {
      DATABASE_URL: url.href,
      GOTRUE_DB_DRIVER: 'postgres',
      GOTRUE_DB_DATABASE_URL: url.href,
      GOTRUE_SITE_URL: process.env.SAJT_URL || 'http://localhost:3000',
      API_EXTERNAL_URL: `http://127.0.0.1:${PORT.supabase}/auth/v1`,
      GOTRUE_API_HOST: '127.0.0.1',
      PORT: String(PORT.auth),
      GOTRUE_JWT_SECRET: HEMLIGHET,
      GOTRUE_JWT_EXP: '3600',
      GOTRUE_JWT_AUD: 'authenticated',
      GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated',
      GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true',
      GOTRUE_MAILER_AUTOCONFIRM: 'false',
      GOTRUE_MAILER_OTP_EXP: '3600',
      GOTRUE_MAILER_OTP_LENGTH: '6',
      GOTRUE_MAILER_SUBJECTS_CONFIRMATION: amne,
      GOTRUE_MAILER_SUBJECTS_MAGIC_LINK: amne,
      GOTRUE_MAILER_TEMPLATES_CONFIRMATION: mall,
      GOTRUE_MAILER_TEMPLATES_MAGIC_LINK: mall,
      GOTRUE_SMTP_HOST: '127.0.0.1',
      GOTRUE_SMTP_PORT: String(PORT.smtp),
      GOTRUE_SMTP_ADMIN_EMAIL: 'inloggning@example.test',
      GOTRUE_SMTP_SENDER_NAME: 'Markus Lindhé',
      // Tjänstens egna gränser är höga här, så att testerna kan köras tätt. Sidans gränser gäller som vanligt.
      GOTRUE_SMTP_MAX_FREQUENCY: '1s',
      GOTRUE_RATE_LIMIT_EMAIL_SENT: '100000',
      GOTRUE_RATE_LIMIT_OTP: '100000',
      GOTRUE_RATE_LIMIT_VERIFY: '100000',
      GOTRUE_RATE_LIMIT_TOKEN_REFRESH: '100000',
    }
    kor(`${auth}/auth`, ['migrate'], miljo, auth)
    await starta(
      'port',
      process.execPath,
      [fileURLToPath(new URL('lokal-port.ts', import.meta.url)), String(PORT.supabase), String(PORT.auth), String(PORT.lagring)],
      { TJANSTENYCKEL: nyckel('service_role') },
    )
    await starta('mailpit', `${mailpit}/mailpit`, ['--listen', `127.0.0.1:${PORT.inkorg}`, '--smtp', `127.0.0.1:${PORT.smtp}`, '--disable-version-check'])
    await starta('auth', `${auth}/auth`, ['serve'], miljo, auth)
    await mkdir(`${mapp}filer`, { recursive: true })
    await starta('lagring', process.execPath, [`${lagring}/dist/start/server.js`], {
      NODE_ENV: 'production',
      SERVER_HOST: '127.0.0.1',
      SERVER_PORT: String(PORT.lagring),
      SERVER_ADMIN_PORT: String(PORT.lagringAdmin),
      SERVER_REGION: 'lokal',
      DATABASE_URL: databas,
      DB_INSTALL_ROLES: 'false',
      AUTH_JWT_SECRET: HEMLIGHET,
      AUTH_JWT_ALGORITHM: 'HS256',
      ANON_KEY: nyckel('anon'),
      SERVICE_KEY: nyckel('service_role'),
      TENANT_ID: 'lokal',
      STORAGE_BACKEND: 'file',
      STORAGE_FILE_BACKEND_PATH: `${mapp}filer`,
      STORAGE_S3_BUCKET: 'lokal',
      STORAGE_S3_REGION: 'lokal',
      IMAGE_TRANSFORMATION_ENABLED: 'false',
      PG_QUEUE_ENABLE: 'false',
    }, lagring)
    await svarar(`http://127.0.0.1:${PORT.supabase}/storage/v1/status`)
    // Rättigheterna finns redan i Supabase. Vem som får göra vad avgörs av reglerna i migreringen.
    await db.query(`grant usage on schema storage to anon, authenticated, service_role;
      grant all on all tables in schema storage to anon, authenticated, service_role;
      grant execute on all functions in schema storage to anon, authenticated, service_role`)
  })
  await Promise.all([svarar(`http://127.0.0.1:${PORT.supabase}/auth/v1/health`), svarar(`http://127.0.0.1:${PORT.inkorg}/api/v1/info`)])
  console.log(`Inloggningen och bildlagringen är igång. Alla mejl hamnar på http://127.0.0.1:${PORT.inkorg}`)
}
