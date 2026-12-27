import { merePomanjsane } from './logotipi'

/**
 * Pomanjša sliko v brskalniku. Vrne null, kadar se ne splača (rezultat ni
 * manjši od izvirnika).
 *
 * JPEG ostane JPEG; PNG in WebP gresta v WebP, ki ohrani prosojnost. Brskalnik,
 * ki WebP-ja ne zna zapisati (Safari), vrne PNG — zato tip vedno beri iz
 * rezultata.
 */
export async function pomanjsajSliko(izvirnik: Blob, najvec: number): Promise<Blob | null> {
  const slika = await createImageBitmap(izvirnik, { imageOrientation: 'from-image' })
  try {
    const mere = merePomanjsane(slika.width, slika.height, najvec)
    const platno = document.createElement('canvas')
    platno.width = mere.sirina
    platno.height = mere.visina
    const ris = platno.getContext('2d')
    if (!ris) return null
    ris.imageSmoothingEnabled = true
    ris.imageSmoothingQuality = 'high'
    ris.drawImage(slika, 0, 0, mere.sirina, mere.visina)
    const tip = izvirnik.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
    const nova = await new Promise<Blob | null>(r => platno.toBlob(r, tip, 0.9))
    return nova && nova.size < izvirnik.size ? nova : null
  } finally {
    slika.close()
  }
}
