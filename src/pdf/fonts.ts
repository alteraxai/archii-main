import { Font } from '@react-pdf/renderer'

/**
 * Sarabun covers both Thai and Latin text in one file, which matters because the PDF renderer
 * cannot switch fonts per character. Files live in public/fonts (SIL Open Font License).
 */
let registered = false

export function registerPdfFonts(base = `${import.meta.env.BASE_URL}fonts/`): void {
  if (registered) return
  registered = true
  Font.register({
    family: 'Sarabun',
    fonts: [
      { src: `${base}Sarabun-Regular.ttf`, fontWeight: 400 },
      { src: `${base}Sarabun-Medium.ttf`, fontWeight: 500 },
      { src: `${base}Sarabun-SemiBold.ttf`, fontWeight: 600 },
      { src: `${base}Sarabun-Bold.ttf`, fontWeight: 700 },
    ],
  })
  // Never split words with hyphens, for example part numbers and Thai/English mixed text.
  Font.registerHyphenationCallback((word) => [word])
}
