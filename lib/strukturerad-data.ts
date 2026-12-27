import { MAKLARRINGEN, MEJL, TELEFONLANK } from './kontakt.ts'
import { namn, tillSalu } from './format.ts'
import type { HemKort } from './typer.ts'

const TYP: Record<string, string> = {
  Villa: 'SingleFamilyResidence',
  Bostadsrätt: 'Apartment',
  Ägarlägenhet: 'Apartment',
  Nybyggnadsprojekt: 'ApartmentComplex',
}

/** Beskrivning av hemmet för sökmotorer. Uppgifter som saknas utelämnas. */
export function hemJsonLd(h: HemKort & { rubrik: string | null; bilder: string[] }, bas: string) {
  const url = `${bas}/hem/${h.slug}`
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: `${namn(h)}, ${h.omrade}`,
    url,
    inLanguage: 'sv',
    ...(h.rubrik && { description: h.rubrik }),
    ...(h.bilder.length > 0 && { image: h.bilder.map((b) => bas + b) }),
    mainEntity: {
      '@type': TYP[h.boendeform] ?? 'Accommodation',
      name: namn(h),
      address: {
        '@type': 'PostalAddress',
        ...(h.gatuadress && { streetAddress: h.gatuadress }),
        addressLocality: h.omrade,
        addressCountry: 'SE',
      },
      ...(h.rum && { numberOfRooms: h.rum }),
      ...(h.boarea && { floorSize: { '@type': 'QuantitativeValue', value: h.boarea, unitCode: 'MTK' } }),
    },
    ...(h.pris && tillSalu(h) && {
      offers: {
        '@type': 'Offer',
        price: h.pris,
        priceCurrency: 'SEK',
        url,
        ...(h.franPris && {
          priceSpecification: { '@type': 'PriceSpecification', minPrice: h.pris, priceCurrency: 'SEK' },
        }),
      },
    }),
    provider: {
      '@type': 'RealEstateAgent',
      name: 'Markus Lindhé, Mäklarringen Täby',
      telephone: TELEFONLANK.replace('tel:', ''),
      email: MEJL,
      url: MAKLARRINGEN,
    },
  }
}
