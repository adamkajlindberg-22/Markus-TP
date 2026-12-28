/**
 * Så länge sparas personuppgifter. Samma tal styr raderingen och texten på /integritet, så de kan inte säga olika saker.
 * Tiderna är ett förslag som Mäklarringen ska godkänna.
 */
export const MANADER = { klarAnmalan: 12, oppenAnmalan: 24, konto: 24 }
/** Rummens tid står också i databasen, i swipe_rooms. Säkerhetskopiorna rensas av `npm run kopia`. */
export const DAGAR = { obekraftat: 7, sveprum: 30, kopia: 30 }
