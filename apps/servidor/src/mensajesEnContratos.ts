/**
 * C-CONTRATO-FIRMA (6 dic 2026): los mensajes de los contratos de zona en inglés (la página de firma y
 * la sección del panel). Se suman a MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_CONTRATOS: [string, string][] = [
  ['Ponle nombre al ejemplo.', 'Give the example a name.'],
  ['El nombre del ejemplo no lleva «|».', 'The example name can’t include «|».'],
  ['Van hasta dos ejemplos.', 'Up to two examples.'],
  ['Escribe el RIF de la empresa.', 'Enter the company tax ID.'],
  [
    'Este enlace de contrato no existe o ya no está activo.',
    'This agreement link does not exist or is no longer active.',
  ],
  [
    'Este contrato ya está firmado. No se puede firmar otra vez.',
    'This agreement is already signed. It can’t be signed again.',
  ],
  [
    'Este contrato ya está firmado: no se puede editar ni borrar.',
    'This agreement is already signed: it can’t be edited or deleted.',
  ],
  [
    'El país va con su código de dos letras, por ejemplo VE.',
    'Enter the country as its two-letter code, for example US.',
  ],
  [
    'La moneda va con su código de tres letras, por ejemplo USD.',
    'Enter the currency as its three-letter code, for example USD.',
  ],
  ['Escribe el aporte semanal.', 'Enter the weekly contribution.'],
  ['Escribe el total estimado del aporte.', 'Enter the estimated total contribution.'],
  ['La fecha va como AAAA-MM-DD.', 'Enter the date as YYYY-MM-DD.'],
  [
    'El contrato lleva una palabra que no se usa en Divoox. Revisa el nombre, la ciudad y el país.',
    'The agreement contains a word Divoox doesn’t use. Check the name, the city and the country.',
  ],
  [
    'El total estimado no puede ser menor que el aporte de una semana.',
    'The estimated total can’t be less than one week’s contribution.',
  ],
  ['Ese contrato no existe.', 'That agreement doesn’t exist.'],
  ['Este contrato todavía no está firmado.', 'This agreement isn’t signed yet.'],
  [
    'El texto guardado de este contrato no coincide con su huella: no se entrega el PDF.',
    'The stored text of this agreement doesn’t match its fingerprint: the PDF isn’t delivered.',
  ],
  [
    'Dibuja tu firma en el recuadro antes de firmar.',
    'Draw your signature in the box before signing.',
  ],
  [
    'La imagen de la firma es demasiado grande. Bórrala y dibújala de nuevo.',
    'The signature image is too large. Clear it and draw it again.',
  ],
  ['Marca «Leí y acepto» para firmar.', 'Check “I have read and accept” to sign.'],
  ['Recarga la página y vuelve a firmar.', 'Reload the page and sign again.'],
  [
    'El texto del contrato cambió. Recarga la página para leer la versión vigente antes de firmar.',
    'The agreement text changed. Reload the page to read the current version before signing.',
  ],
  [
    'No pudimos guardar la firma. Intenta de nuevo en unos minutos.',
    'We couldn’t save the signature. Try again in a few minutes.',
  ],
  ['Sube el escaneo en PDF, JPG o PNG.', 'Upload the scan as a PDF, JPG or PNG.'],
  ['El archivo del escaneo está vacío.', 'The scan file is empty.'],
  [
    'El escaneo pesa más de 10 MB. Súbelo con menos resolución.',
    'The scan is larger than 10 MB. Upload it at a lower resolution.',
  ],
  [
    'No pudimos guardar el escaneo. Intenta de nuevo en unos minutos.',
    'We couldn’t save the scan. Try again in a few minutes.',
  ],
  ['Este contrato no tiene escaneo.', 'This agreement has no scan.'],
  ['Este contrato ya está contrafirmado.', 'This agreement is already countersigned.'],
  [
    'Este contrato está marcado como alterado: no se puede contrafirmar.',
    'This agreement is marked as altered: it can’t be countersigned.',
  ],
  [
    'El Gerente de Zona todavía no firmó este contrato.',
    'The Zone Manager hasn’t signed this agreement yet.',
  ],
  [
    'El texto guardado de este contrato no coincide con la huella firmada. Quedó marcado como alterado y no se puede contrafirmar.',
    'The stored text of this agreement doesn’t match the signed fingerprint. It was marked as altered and can’t be countersigned.',
  ],
];
