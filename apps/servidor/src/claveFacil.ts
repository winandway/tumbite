/**
 * C-CLAVE-FACIL-PRUEBA (14 dic 2026, orden de Richard por Gerencia: las contraseñas de las cuentas de
 * prueba eran muy largas para escribirlas a mano en los teléfonos de demostración) — todos los países.
 *
 * Una contraseña fácil de escribir en un teléfono: palabra-palabra-número, en español, en minúsculas,
 * sin tildes, sin «ñ» y sin símbolos raros (por ejemplo «sol-moto-47»). SOLO para cuentas de prueba:
 * la ruta que la pone se niega con cualquier cuenta real (ver `rutas/cuentaPrueba.ts`). Contra quien
 * prueba a lo bruto ya están Turnstile, el límite por red y la pausa por cuenta de «Entrar».
 */
export const PALABRAS_A = [
  'sol',
  'luna',
  'mar',
  'rio',
  'casa',
  'mesa',
  'pan',
  'flor',
  'nube',
  'roca',
  'gato',
  'perro',
  'loro',
  'pato',
  'oso',
  'lobo',
  'vaca',
  'mango',
  'pera',
  'uva',
  'coco',
  'limon',
  'fresa',
  'trigo',
  'maiz',
  'arroz',
  'queso',
  'miel',
  'cafe',
  'leche',
  'monte',
  'playa',
  'isla',
  'lago',
  'campo',
  'valle',
  'cielo',
  'tierra',
  'fuego',
  'hielo',
  'radio',
  'piano',
  'banco',
  'puente',
  'torre',
  'faro',
  'barco',
  'tren',
  'avion',
  'globo',
  'libro',
  'lapiz',
  'papel',
  'reloj',
  'llave',
  'mapa',
  'silla',
  'cama',
  'vaso',
  'plato',
  'verde',
  'azul',
  'rojo',
  'blanco',
] as const;

export const PALABRAS_B = [
  'moto',
  'carro',
  'taxi',
  'ruta',
  'calle',
  'plaza',
  'parque',
  'pueblo',
  'ciudad',
  'norte',
  'sur',
  'este',
  'oeste',
  'viaje',
  'paseo',
  'pista',
  'meta',
  'salto',
  'vuelta',
  'giro',
  'rueda',
  'motor',
  'casco',
  'freno',
  'farol',
  'luz',
  'brisa',
  'lluvia',
  'trueno',
  'rayo',
  'nieve',
  'arena',
  'ola',
  'palma',
  'pino',
  'roble',
  'cedro',
  'hoja',
  'rama',
  'raiz',
  'cancion',
  'ritmo',
  'baile',
  'fiesta',
  'juego',
  'bola',
  'gol',
  'copa',
  'premio',
  'estrella',
  'cometa',
  'planeta',
  'tigre',
  'leon',
  'puma',
  'zorro',
  'conejo',
  'tortuga',
  'delfin',
  'ballena',
  'aguila',
  'paloma',
  'gallo',
  'colibri',
] as const;

function alAzar(n: number): number {
  // Sin sesgo de módulo: se descarta lo que cae fuera del último múltiplo completo.
  const tope = Math.floor(0x1_0000_0000 / n) * n;
  const caja = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(caja);
    const v = caja[0] ?? 0;
    if (v < tope) return v % n;
  }
}

/** «palabra-palabra-número» (número de 10 a 99). */
export function claveFacil(): string {
  const a = PALABRAS_A[alAzar(PALABRAS_A.length)];
  const b = PALABRAS_B[alAzar(PALABRAS_B.length)];
  return `${a}-${b}-${10 + alAzar(90)}`;
}

/** La forma exacta que se promete (la usan las pruebas y el panel). */
export const FORMA_CLAVE_FACIL = /^[a-z]{2,8}-[a-z]{2,8}-[1-9]\d$/;
