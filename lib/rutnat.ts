/** Listan växlar mellan breda och smala kort, fem per varv: två på första raden och tre på andra. */
export const blandat = (antal: number) => antal > 4

/** Extra klass på de sista korten, så att sista raden alltid fylls. */
export const kortklass = (index: number, antal: number): '' | 'w6' | 'w12' => {
  if (!blandat(antal)) return ''
  const rest = antal % 5
  if ((rest === 1 || rest === 3) && index === antal - 1) return 'w12'
  if (rest === 4 && index >= antal - 2) return 'w6'
  return ''
}
