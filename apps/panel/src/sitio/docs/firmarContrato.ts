import type { Guia } from './guias';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Cómo FIRMA el
 * Gerente de Zona su contrato en línea, desde el enlace privado que le manda Divoox. Solo lo que ve
 * él: nada del panel de operaciones (eso va en la ayuda interna, C-DOCS-SIN-INTERNO).
 *
 * Capturas reales de la página de firma (scripts/docs/capturas-contratos.mjs), con datos neutros de
 * lugar (C-DOCS-SIN-DATOS-REALES): en inglés, un contrato de Estados Unidos; en español, uno de
 * Venezuela.
 */
export const GUIA_FIRMAR_CONTRATO: Record<'es' | 'en', Guia> = {
  es: {
    id: 'zone-manager-sign-agreement',
    titulo: 'Firma tu contrato de Gerente de Zona en línea',
    resumen:
      'Divoox te manda un enlace privado con tu contrato de Gerente de Zona. Lo lees completo, escribes tus datos, dibujas tu firma con el dedo y tocas «Firmar». Cuando Divoox lo contrafirma, te llega el PDF final por correo.',
    explicacion: [
      'Tu contrato llega como un enlace privado, por WhatsApp o por correo. Es solo tuyo: no lo compartas. Se abre en cualquier celular o computadora, sin instalar nada y sin crear una cuenta.',
      'Arriba ves el contrato completo, preparado con tu nombre, tu ciudad y los montos acordados. Léelo con calma antes de firmar.',
      'Debajo escribes tus datos tal como aparecen en tu documento de identidad: nombre y apellido, cédula, celular y correo. Si algo no tiene el formato correcto, el aviso sale debajo de esa casilla y lo que escribiste no se borra. Si cierras la página sin firmar, al volver encuentras tus datos donde los dejaste.',
      'Tu firma se dibuja dentro del recuadro con el dedo o con el mouse. Si no te gustó, toca «Borrar firma» y hazla otra vez. Después marca la casilla «Leí el contrato completo y acepto sus cláusulas» y toca «Firmar».',
      'Al firmar se guardan la fecha y la hora, y una huella del texto que demuestra que el contrato que firmaste no cambió. Desde ese momento el contrato ya no se puede modificar.',
      'Enseguida ves «Contrato firmado» y puedes descargar tu PDF firmado. Cuando Divoox lo contrafirma, te llega un correo con el PDF final con las dos firmas.',
      '¿Prefieres firmar en papel? Toca «Descargar para firmar a mano», imprímelo, fírmalo y entrégalo a Divoox.',
    ],
    capturas: [
      {
        src: '/docs/contrato-leer-es.webp',
        alt: 'La página del contrato privado en el celular, con «Preparado para» y el nombre, y el contrato de Gerente de Zona para leer.',
        pie: 'Tu contrato, preparado con tu nombre. Datos de ejemplo.',
      },
      {
        src: '/docs/contrato-firmar-es.webp',
        alt: 'La sección «Firmar el contrato» con nombre y apellido, cédula, celular y correo llenos, la firma dibujada en el recuadro y la casilla «Leí y acepto» marcada.',
        pie: 'Escribe tus datos, dibuja tu firma, marca «Leí y acepto» y toca «Firmar».',
      },
      {
        src: '/docs/contrato-firmado-es.webp',
        alt: 'El aviso verde «Contrato firmado» con la fecha y la hora de la firma y el botón «Descargar PDF firmado».',
        pie: 'Firmado: descarga tu PDF. El final te llega por correo.',
      },
    ],
    preguntas: [
      '¿Cómo firmo mi contrato de Gerente de Zona?',
      '¿Puedo firmar desde el celular?',
      '¿Qué pasa si me equivoco en la firma?',
      '¿Dónde descargo mi contrato firmado?',
      '¿Puedo firmar el contrato en papel?',
    ],
    pasos: [
      'Abre el enlace privado que te mandó Divoox.',
      'Lee el contrato completo.',
      'Escribe tu nombre y apellido, tu cédula, tu celular y tu correo.',
      'Dibuja tu firma en el recuadro. Si quieres repetirla, toca «Borrar firma».',
      'Marca «Leí el contrato completo y acepto sus cláusulas» y toca «Firmar».',
      'Toca «Descargar PDF firmado» para guardar tu copia.',
    ],
    nota: 'Si el enlace no abre o tienes una duda sobre el contrato, escríbele al equipo de Divoox que te lo mandó.',
  },
  en: {
    id: 'zone-manager-sign-agreement',
    titulo: 'Sign your Zone Manager agreement online',
    resumen:
      'Divoox sends you a private link to your Zone Manager agreement. You read it in full, enter your details, draw your signature with your finger and tap “Sign”. Once Divoox countersigns, the final PDF arrives by email.',
    explicacion: [
      'Your agreement arrives as a private link, by WhatsApp or email. It’s yours alone: don’t share it. It opens on any phone or computer, with nothing to install and no account to create.',
      'At the top you see the full agreement, prepared with your name, your city and the agreed amounts. Read it carefully before signing.',
      'Below, enter your details exactly as they appear on your ID: full name, ID number, mobile number and email. If something isn’t in the right format, the message shows under that field and what you typed is never erased. If you close the page without signing, your details are right where you left them when you come back.',
      'Draw your signature inside the box with your finger or your mouse. Not happy with it? Tap “Clear signature” and draw it again. Then check “I have read the full agreement and accept its clauses” and tap “Sign”.',
      'When you sign, the date and time are recorded along with a fingerprint of the text that proves the agreement you signed hasn’t changed. From then on, the agreement can’t be modified.',
      'Right away you see “Agreement signed” and can download your signed PDF. Once Divoox countersigns, you get an email with the final PDF carrying both signatures.',
      'Prefer to sign on paper? Tap “Download to sign by hand”, print it, sign it and deliver it to Divoox.',
    ],
    capturas: [
      {
        src: '/docs/contrato-leer-en.webp',
        alt: 'The private agreement page on a phone, with “Prepared for” and the name, and the Zone Manager agreement to read.',
        pie: 'Your agreement, prepared with your name. Sample details.',
      },
      {
        src: '/docs/contrato-firmar-en.webp',
        alt: 'The “Sign the agreement” section with full name, ID number, mobile number and email filled in, the signature drawn in the box and the “I have read and accept” box checked.',
        pie: 'Enter your details, draw your signature, check the box and tap “Sign”.',
      },
      {
        src: '/docs/contrato-firmado-en.webp',
        alt: 'The green “Agreement signed” notice with the date and time of signing and the “Download signed PDF” button.',
        pie: 'Signed: download your PDF. The final one arrives by email.',
      },
    ],
    preguntas: [
      'How do I sign my Zone Manager agreement?',
      'Can I sign from my phone?',
      'What if I make a mistake on my signature?',
      'Where do I download my signed agreement?',
      'Can I sign the agreement on paper?',
    ],
    pasos: [
      'Open the private link Divoox sent you.',
      'Read the full agreement.',
      'Enter your full name, ID number, mobile number and email.',
      'Draw your signature in the box. To redo it, tap “Clear signature”.',
      'Check “I have read the full agreement and accept its clauses” and tap “Sign”.',
      'Tap “Download signed PDF” to keep your copy.',
    ],
    nota: 'If the link doesn’t open or you have a question about the agreement, write to the Divoox team that sent it.',
  },
};
