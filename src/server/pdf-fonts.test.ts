import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { pdfFonts } from './pdf-fonts.ts'

// fontkit is the parser pdfmake itself uses, so resolve it from there
const require = createRequire(createRequire(import.meta.url).resolve('pdfmake'))
const fontkit = require('fontkit') as { create(b: Buffer): { hasGlyphForCodePoint(c: number): boolean } }

const CHARS = '₴$€0123456789,.%−–—-·«»’()АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯабвгґдеєжзиіїйклмнопрстуфхцчшщьюяAZaz\u00a0'

describe('шрифти PDF-звіту', () => {
  it('кожне накреслення містить знаки валют, цифри й українські літери', () => {
    for (const [family, styles] of Object.entries(pdfFonts())) {
      for (const [style, file] of Object.entries(styles)) {
        const font = fontkit.create(file)
        const missing = [...CHARS].filter((c) => !font.hasGlyphForCodePoint(c.codePointAt(0)!))
        expect(missing, `${family} ${style}`).toEqual([])
      }
    }
  })
})
