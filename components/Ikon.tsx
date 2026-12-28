const IKONER = {
  heart: <path d="M12 20.3S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.4c0 6.1-8.5 11-8.5 11Z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c.6-4.3 3.6-6.5 8-6.5s7.4 2.2 8 6.5" />
    </>
  ),
  home: <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4Z" />,
  map: <path d="M5 21V8h6v13M11 21V3h8v18M3 21h18M14 7h2M14 11h2M14 15h2M8 12v.01M8 16v.01" />,
  cards: (
    <>
      <rect x="8" y="3.5" width="12" height="15" rx="2" />
      <path d="M5 7.5 3.5 8l3 12.5 8-2" />
    </>
  ),
  l: <path d="m14.5 5-7 7 7 7" />,
  r: <path d="m9.5 5 7 7-7 7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.7v.01" />
    </>
  ),
  mail: <path d="M3.5 6h17v12.5h-17ZM4 6.5l8 6.5 8-6.5" />,
  upp: <path d="m5 14.5 7-7 7 7" />,
  ned: <path d="m5 9.5 7 7 7-7" />,
  grepp: <path d="M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01" strokeWidth="2.6" />,
  stor: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  dela: <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V20.5h14v-8" />,
  skriv: <path d="M7 8V3.5h10V8M7 17H4V8h16v9h-3M7 13.5h10v7H7Z" />,
  spela: <path d="M7 4.5v15l12-7.5Z" />,
  paus: <path d="M8 5v14M16 5v14" />,
  undo: <path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9" />,
}

export const Ikon = ({ namn }: { namn: keyof typeof IKONER }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    {IKONER[namn]}
  </svg>
)
