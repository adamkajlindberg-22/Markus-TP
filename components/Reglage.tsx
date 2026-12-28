import type { ComponentProps, CSSProperties } from 'react'

type Props = Omit<ComponentProps<'input'>, 'type'> & { value: number; min: number; max: number }

/** Ett reglage med sidans egen form. Den ifyllda delen ritas efter `--p`, eftersom webbläsarna saknar ett gemensamt sätt. */
export const Reglage = ({ value, min, max, ...resten }: Props) => (
  <input
    {...resten}
    type="range"
    className="skjut"
    min={min}
    max={max}
    value={value}
    style={{ '--p': (value - min) / (max - min) } as CSSProperties}
  />
)
