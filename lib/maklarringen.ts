import { Hamtfel, type Kallhem } from './hamtning.ts'

export async function lasHemmen(): Promise<Kallhem[]> {
  throw new Hamtfel('Mäklarringens sida svarade inte.')
}

export async function lasKallbild(_url: string): Promise<Buffer | null> {
  return null
}
