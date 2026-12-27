import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { lasBild } from './bildlager.ts'
import type { Bild } from './typer.ts'

export const STORLEK = { width: 1200, height: 630 }
const FOTO = { x: 650, y: 70, bredd: 550, hojd: 490 }
const BANOR = [4, 3, 2, 1]

type Innehall = { rubrik: string; rader: string[]; bild: Bild | null; bildtext?: string }

const typsnitt = (fil: string) => readFile(join(process.cwd(), 'app/typsnitt', fil))

/** Bilden som syns när en länk delas, till exempel i ett sms. Den har samma kurva som startsidan. */
export async function delningsbild({ rubrik, rader, bild, bildtext }: Innehall) {
  const [hedvig, hanken, foto] = await Promise.all([
    typsnitt('hedvig-letters-serif.woff'),
    typsnitt('hanken-grotesk-600.woff'),
    bild &&
      sharp(await lasBild(bild.fil))
        .resize(FOTO.bredd, FOTO.hojd, { fit: bild.typ === 'planritning' ? 'contain' : 'cover', background: '#fff' })
        .flatten({ background: '#fff' })
        .jpeg({ quality: 86 })
        .toBuffer(),
  ])

  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: '#5b1a2e', color: '#fff', fontFamily: 'Hanken' }}>
      {BANOR.map((n) => (
        <div
          key={n}
          style={{
            position: 'absolute',
            left: FOTO.x - n * 20,
            top: FOTO.y - n * 20,
            width: FOTO.bredd + n * 20 + 10,
            height: FOTO.hojd + n * 40,
            border: '2px solid #bfd4e6',
            borderRadius: `${FOTO.hojd / 2 + n * 20}px 0 0 ${FOTO.hojd / 2 + n * 20}px`,
            opacity: 0.75 - n * 0.12,
          }}
        />
      ))}
      {foto && (
        <img
          src={`data:image/jpeg;base64,${foto.toString('base64')}`}
          width={FOTO.bredd}
          height={FOTO.hojd}
          style={{ position: 'absolute', left: FOTO.x, top: FOTO.y, borderRadius: `${FOTO.hojd / 2}px 0 0 ${FOTO.hojd / 2}px` }}
        />
      )}
      <div style={{ display: 'flex', flexDirection: 'column', padding: '70px 0 64px 64px', width: 570 }}>
        <div style={{ fontFamily: 'Hedvig', fontSize: rubrik.length > 24 ? 58 : 68, lineHeight: 1.05, letterSpacing: '-0.015em' }}>
          {rubrik}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 26, fontSize: 30, lineHeight: 1.4, color: '#f0dfe5' }}>
          {rader.map((rad) => (
            <div key={rad}>{rad}</div>
          ))}
        </div>
        <div style={{ marginTop: 'auto', fontSize: 26 }}>Markus Lindhé, Mäklarringen Täby</div>
      </div>
      {bildtext && <div style={{ position: 'absolute', right: 24, bottom: 14, fontSize: 17, color: '#f0dfe5' }}>{bildtext}</div>}
    </div>,
    {
      ...STORLEK,
      fonts: [
        { name: 'Hedvig', data: hedvig, weight: 400, style: 'normal' },
        { name: 'Hanken', data: hanken, weight: 600, style: 'normal' },
      ],
    },
  )
}

/** Källan som licensen CC BY-SA 4.0 kräver när bilden visas utanför sidan. */
export const AI_BILDTEXT = 'AI-bearbetad efter foto av Wafflelover2025, CC BY-SA 4.0'
