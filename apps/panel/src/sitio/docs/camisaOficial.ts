import type { Guia } from './guias';

/**
 * C-CAMISA-OFICIAL (12 dic 2026, orden de Richard por Gerencia) — todos los países. Dónde baja quien
 * manda a hacer camisas el modelo de la camisa oficial para llevarlo a la imprenta: la sección «Camisa
 * oficial Divoox» del centro de marca (/brand y /es/brand). La camisa es una sola: negra, manga larga.
 *
 * Capturas reales de esa sección (scripts/docs/capturas-camisa.mjs): en computadora de frente y de
 * espalda, y en el celular. La camisa no lleva ningún lugar escrito (C-DOCS-SIN-DATOS-REALES).
 */
export const GUIA_CAMISA_OFICIAL: Record<'es' | 'en', Guia> = {
  es: {
    id: 'official-shirt',
    titulo: 'Camisa oficial Divoox: descarga el modelo para la imprenta',
    resumen:
      'La camisa, camiseta o franela del uniforme de Divoox se descarga en el centro de marca. Es una sola: negra, de manga larga. Ves el modelo de frente y de espalda y bajas los archivos que pide la imprenta, con la hoja de medidas.',
    explicacion: [
      'Entra a divoox.com/es/brand y baja hasta «Camisa oficial Divoox». Ahí está el modelo: una camisa negra de manga larga con el logo en blanco en el pecho y, debajo, los QR de las tres apps y divoox.com.',
      'Pasa el mouse sobre la camisa y se voltea para mostrarte la espalda. En el celular, tócala. También puedes usar el botón «Ver espalda». La espalda lleva tres franjas verticales al centro, una roja entre dos blancas, cortadas por el logo. Debajo de las franjas no va ningún texto.',
      'Para la imprenta, lo más fácil es «Todo para la imprenta»: un solo archivo con el arte del frente, el de la espalda y la hoja de medidas. Si la imprenta te pide un formato, bájalo suelto: SVG y PDF son los vectores; el PNG viene sin fondo, listo para estampar sobre la tela negra.',
      'La hoja de medidas dice cuánto mide cada pieza, a cuántos centímetros del cuello va y los colores exactos. Llévala impresa o mándala por WhatsApp junto con los archivos.',
      'Cada QR se imprime a 5 cm o más, para que la cámara de cualquier celular lo lea. Antes de mandar a hacer todas las camisas, pide una de muestra y prueba los QR con tu celular.',
    ],
    capturas: [
      {
        src: '/docs/camisa-oficial-frente-es.webp',
        alt: 'La sección «Camisa oficial Divoox» del centro de marca: la camisa negra de manga larga de frente, con el logo en blanco en el pecho y debajo los tres QR de las apps; al lado, los botones de descarga.',
        pie: 'La camisa de frente, con las descargas al lado.',
      },
      {
        src: '/docs/camisa-oficial-espalda-es.webp',
        alt: 'La misma sección con la camisa volteada: la espalda con tres franjas verticales al centro, una roja entre dos blancas, cortadas por el logo en blanco, y el botón «Ver frente».',
        pie: 'Pasa el mouse o toca «Ver espalda» y la camisa se voltea.',
      },
      {
        src: '/docs/camisa-oficial-celular-espalda-es.webp',
        alt: 'La sección «Camisa oficial Divoox» en un celular, con la camisa de espalda arriba y debajo el arte del frente, el arte de la espalda, la hoja de medidas y el botón «Todo para la imprenta».',
        pie: 'En el celular, toca la camisa para voltearla. Las descargas quedan debajo.',
      },
    ],
    preguntas: [
      '¿Dónde descargo el modelo de la camisa de Divoox?',
      '¿Cómo mando a hacer las camisas o franelas de Divoox?',
      '¿Qué archivos le llevo a la imprenta para el uniforme?',
      '¿De qué tamaño va el logo y el QR en la camiseta?',
      '¿De qué color es la camisa y cuáles son sus colores exactos?',
    ],
    pasos: [
      'Entra a divoox.com/es/brand y baja hasta «Camisa oficial Divoox».',
      'Pasa el mouse sobre la camisa, tócala o usa «Ver espalda» para verla por los dos lados.',
      'Toca «Todo para la imprenta (.zip)» y guarda el archivo.',
      'Mándale ese archivo a quien te hace las camisas. La tela es negra y de manga larga.',
      'Pide una camisa de muestra y prueba los QR con tu celular antes de hacer las demás.',
    ],
    nota: 'Usa los archivos tal cual: no estires el logo ni cambies los colores. El QR nunca va a menos de 5 cm.',
    descargas: [
      { texto: 'Todo para la imprenta (.zip)', href: '/media/marca/divoox-camisa-oficial.zip' },
      {
        texto: 'Hoja de medidas y colores (PDF)',
        href: '/media/marca/divoox-camisa-medidas-es.pdf',
      },
    ],
  },
  en: {
    id: 'official-shirt',
    titulo: 'Official Divoox shirt: download the design for your print shop',
    resumen:
      'The shirt, T-shirt or jersey for the Divoox uniform is in the brand center. There is only one: black, long sleeve. You see the design front and back and download the files a print shop asks for, with the size sheet.',
    explicacion: [
      'Go to divoox.com/brand and scroll to “Official Divoox shirt.” That is the design: a black long-sleeve shirt with the white logo on the chest and, below it, the QR codes of the three apps and divoox.com.',
      'Hover over the shirt and it flips to show the back. On a phone, tap it. You can also use the “See the back” button. The back carries three vertical stripes down the center, one red between two white, cut by the logo. No text goes under the stripes.',
      'For the print shop, the easy way is “Everything for the print shop”: one file with the front artwork, the back artwork and the size sheet. If your print shop asks for one format, download it on its own: SVG and PDF are the vectors; the PNG has no background, ready to print on black fabric.',
      'The size sheet says how big each piece is, how far below the collar it goes and the exact colors. Take it printed or send it along with the files.',
      'Print each QR code at 5 cm (2 in) or larger, so any phone camera can read it. Before ordering every shirt, ask for one sample and test the QR codes with your phone.',
    ],
    capturas: [
      {
        src: '/docs/camisa-oficial-frente-en.webp',
        alt: 'The “Official Divoox shirt” section of the brand center: the black long-sleeve shirt from the front, with the white logo on the chest and the three app QR codes below it; next to it, the download buttons.',
        pie: 'The shirt from the front, with the downloads next to it.',
      },
      {
        src: '/docs/camisa-oficial-espalda-en.webp',
        alt: 'The same section with the shirt flipped: the back with three vertical stripes down the center, one red between two white, cut by the white logo, and the “See the front” button.',
        pie: 'Hover or tap “See the back” and the shirt flips.',
      },
      {
        src: '/docs/camisa-oficial-celular-espalda-en.webp',
        alt: 'The “Official Divoox shirt” section on a phone, with the back of the shirt on top and, below it, the front artwork, the back artwork, the size sheet and the “Everything for the print shop” button.',
        pie: 'On a phone, tap the shirt to flip it. The downloads sit below.',
      },
    ],
    preguntas: [
      'Where do I download the Divoox shirt design?',
      'How do I order Divoox shirts or jerseys?',
      'Which files do I take to the print shop for the uniform?',
      'How big are the logo and the QR code on the T-shirt?',
      'What color is the shirt and what are its exact colors?',
    ],
    pasos: [
      'Go to divoox.com/brand and scroll to “Official Divoox shirt.”',
      'Hover over the shirt, tap it or use “See the back” to look at both sides.',
      'Tap “Everything for the print shop (.zip)” and save the file.',
      'Send that file to your print shop. The fabric is black, with long sleeves.',
      'Ask for one sample shirt and test the QR codes with your phone before making the rest.',
    ],
    nota: 'Use the files as they are: don’t stretch the logo or change its colors. The QR code is never printed smaller than 5 cm (2 in).',
    descargas: [
      {
        texto: 'Everything for the print shop (.zip)',
        href: '/media/marca/divoox-camisa-oficial.zip',
      },
      { texto: 'Size and color sheet (PDF)', href: '/media/marca/divoox-camisa-medidas-en.pdf' },
    ],
  },
};
