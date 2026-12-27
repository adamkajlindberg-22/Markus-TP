/** Visas när ett formulär öppnas med något som skrevs tidigare men aldrig sparades. */
export const Kvar = ({ borjaOm }: { borjaOm: () => void }) => (
  <p className="priv full">
    Det du skrev senast finns kvar men är inte sparat än.{' '}
    <button type="button" className="link" onClick={borjaOm}>
      Börja om
    </button>
  </p>
)
