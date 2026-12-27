import sharp from 'sharp'

const LANGSTA_SIDA = 2000

/**
 * Ritar om bilden i en storlek som räcker för sidan. Telefonens uppgifter om plats, tid och kamera
 * följer aldrig med, även om webbläsaren skulle ha missat att ta bort dem. Null om filen inte är en bild.
 */
export async function forminska(original: Buffer) {
  try {
    const { data, info } = await sharp(original, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize({ width: LANGSTA_SIDA, height: LANGSTA_SIDA, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true })
    return { data, bredd: info.width, hojd: info.height }
  } catch {
    return null
  }
}
