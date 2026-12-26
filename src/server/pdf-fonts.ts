import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

/**
 * Fonts for PDF reports. The Roboto bundled with pdfmake has no hryvnia sign (₴) and pdfmake
 * has no fallback for missing glyphs, so reports use complete IBM Plex Sans files instead:
 * the same typeface as the interface (its web version is split by alphabet and does not fit here).
 */
export function pdfFonts(): Record<string, Record<string, Buffer>> {
  const font = (style: string) =>
    readFileSync(require.resolve(`@expo-google-fonts/ibm-plex-sans/${style}/IBMPlexSans_${style}.ttf`))
  return {
    IBMPlexSans: {
      normal: font('400Regular'),
      bold: font('600SemiBold'),
      italics: font('400Regular_Italic'),
      bolditalics: font('600SemiBold_Italic'),
    },
  }
}
