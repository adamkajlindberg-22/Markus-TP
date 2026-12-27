import { BAS } from './testversion.ts'

/** I testversionen finns ingen server som förminskar bilder, så alla storlekar är samma fil. */
export default function bildadress({ src }: { src: string; width: number }) {
  return BAS + src
}
