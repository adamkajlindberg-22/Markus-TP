import type { ComponentProps, ReactNode } from 'react'

type Gemensamt = { etikett: string; namn: string; fel?: string; hjalp?: string; hel?: boolean; efter?: ReactNode }

/** Fältets etikett, hjälptext och felbesked, hopkopplade så att de läses upp tillsammans med fältet. */
function Ram({ etikett, namn, fel, hjalp, hel, efter, children }: Gemensamt & { children: ReactNode }) {
  return (
    <div className={hel ? 'fld full' : 'fld'}>
      <label htmlFor={`f-${namn}`}>{etikett}</label>
      {children}
      {hjalp && (
        <span className="hjalp" id={`h-${namn}`}>
          {hjalp}
        </span>
      )}
      {fel && (
        <span className="fel" id={`fel-${namn}`}>
          {fel}
        </span>
      )}
      {efter}
    </div>
  )
}

const koppla = ({ namn, fel, hjalp }: Gemensamt) => ({
  id: `f-${namn}`,
  name: namn,
  'aria-invalid': fel ? true : undefined,
  'aria-describedby': [hjalp && `h-${namn}`, fel && `fel-${namn}`].filter(Boolean).join(' ') || undefined,
})

type Falt<E extends 'input' | 'textarea' | 'select'> = Gemensamt & Omit<ComponentProps<E>, 'name' | 'id'>

export function Textfalt({ etikett, namn, fel, hjalp, hel, efter, ...resten }: Falt<'input'>) {
  const g = { etikett, namn, fel, hjalp, hel, efter }
  return (
    <Ram {...g}>
      <input type="text" autoComplete="off" {...resten} {...koppla(g)} />
    </Ram>
  )
}

export function Textruta({ etikett, namn, fel, hjalp, hel = true, efter, ...resten }: Falt<'textarea'>) {
  const g = { etikett, namn, fel, hjalp, hel, efter }
  return (
    <Ram {...g}>
      <textarea {...resten} {...koppla(g)} />
    </Ram>
  )
}

export function Valfalt({ etikett, namn, fel, hjalp, hel, efter, val, ...resten }: Falt<'select'> & { val: (readonly [string, string])[] }) {
  const g = { etikett, namn, fel, hjalp, hel, efter }
  return (
    <Ram {...g}>
      <select {...resten} {...koppla(g)}>
        {val.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </Ram>
  )
}
