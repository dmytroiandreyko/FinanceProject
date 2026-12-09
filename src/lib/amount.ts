/**
 * Money input helpers: show thousands grouped with spaces while typing ("1 000 000,50")
 * and turn such text back into a plain number string ("1000000.50") for parsing.
 */

/** Any kind of space a user, browser or locale formatter may put between digit groups */
const SPACES = /[\s  ]/g

/** "1 000 000,5" → "1000000.5"; anything unparseable is returned as-is so validation can reject it */
export function normalizeAmount(text: string): string {
  return text.replace(SPACES, '').replace(',', '.')
}

/**
 * Groups the integer part with spaces and keeps the decimal part as typed.
 * Only digits and one decimal separator ("," or ".") survive, at most 2 decimals.
 */
export function formatAmountInput(text: string): string {
  const clean = text.replace(SPACES, '').replace(/[^\d.,]/g, '')
  const sepIndex = clean.search(/[.,]/)
  const intPart = (sepIndex === -1 ? clean : clean.slice(0, sepIndex)).replace(/^0+(?=\d)/, '')
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  if (sepIndex === -1) return grouped
  const decimals = clean.slice(sepIndex + 1).replace(/[.,]/g, '').slice(0, 2)
  return `${grouped || '0'}${clean[sepIndex]}${decimals}`
}
