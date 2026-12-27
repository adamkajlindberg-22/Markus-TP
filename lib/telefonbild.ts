const LANGSTA_SIDA = 2000

/**
 * Förminskar en bild i webbläsaren innan den skickas. Då går det fort på mobilnätet, och uppgifter om
 * var bilden togs lämnar aldrig telefonen. Kan webbläsaren inte läsa filen skickas den som den är.
 */
export async function infor(fil: File): Promise<Blob> {
  let bild: ImageBitmap
  try {
    bild = await createImageBitmap(fil)
  } catch {
    return fil
  }
  const skala = Math.min(1, LANGSTA_SIDA / Math.max(bild.width, bild.height))
  const duk = document.createElement('canvas')
  duk.width = Math.round(bild.width * skala)
  duk.height = Math.round(bild.height * skala)
  const yta = duk.getContext('2d')
  if (!yta) return fil
  // Genomskinliga planritningar får vit botten. JPG har ingen genomskinlighet och skulle annars bli svart.
  yta.fillStyle = '#fff'
  yta.fillRect(0, 0, duk.width, duk.height)
  yta.imageSmoothingQuality = 'high'
  yta.drawImage(bild, 0, 0, duk.width, duk.height)
  bild.close()
  return new Promise((klar) => duk.toBlob((b) => klar(b ?? fil), 'image/jpeg', 0.9))
}
