/** C-VOZ-BIENVENIDA (22 dic 2026): las palabras del interruptor y de la bocina, en los dos idiomas. */
const TEXTOS = {
  es: {
    titulo: 'Voz de bienvenida',
    ayuda:
      'Al iniciar el viaje, tu celular saluda al pasajero por su nombre; al terminar, lo despide y le recuerda calificar. Baja la música mientras habla.',
    encendida: 'Encendida',
    apagada: 'Apagada',
    bocinaEncendida: 'Voz',
    bocinaApagada: 'Sin voz',
    bocinaApagar: 'Toca para silenciar la voz de bienvenida',
    bocinaEncender: 'Toca para encender la voz de bienvenida',
    noGuardo: 'No se pudo guardar en tu cuenta. Quedó en este celular.',
  },
  en: {
    titulo: 'Welcome voice',
    ayuda:
      'When the trip starts, your phone greets the rider by name; when it ends, it says goodbye and reminds them to rate. Music is lowered while it speaks.',
    encendida: 'On',
    apagada: 'Off',
    bocinaEncendida: 'Voice',
    bocinaApagada: 'Muted',
    bocinaApagar: 'Tap to mute the welcome voice',
    bocinaEncender: 'Tap to turn on the welcome voice',
    noGuardo: "Couldn't save it to your account. It's saved on this phone.",
  },
} as const;

export function textosVoz(idioma: string) {
  return idioma === 'en' ? TEXTOS.en : TEXTOS.es;
}
