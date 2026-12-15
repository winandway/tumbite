// C-RECORRIDO-TANDAS (16 nov 2026): el recorrido completo corre en TRES tandas en paralelo (una máquina
// cada una, con su propia base). En un solo carril ya pasaba de los 20 minutos (76 pruebas, unos 15,5
// minutos de pruebas más la compilación). Las tandas se arman por el TIEMPO medido en la nube, no por
// la cantidad de pruebas: la división automática de Playwright dejaba una tanda de 9 minutos.
// La tanda 3 es «todo lo demás»: una prueba nueva entra sola ahí y nunca se queda sin correr.
// 21 nov 2026: «todo lo demás» rozaba los 20 minutos y se cortaba; se parte en dos tandas (3 y 4),
// alternando los archivos en orden alfabético: una prueba nueva entra sola en una de las dos.
// 1 dic 2026: la tanda 3 volvió a cortarse a los 20 min (~17 min de pruebas contra ~11 de la 1 y la 2);
// lo más pesado de «todo lo demás» pasa a la 1 y la 2. Medido: 1 ≈ 580 s, 2 ≈ 515 s, 3 ≈ 330 s, 4 ≈ 610 s.
// 12 dic 2026: cinco tandas (la 1 era la más larga de todo verify; Camila y el correo van en la 5).
// Uso: node scripts/recorrido/tandas.mjs <1|2|3|4|5>   → imprime los archivos de esa tanda.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = join(import.meta.dirname, '..', '..', 'e2e', 'recorrido');
export const TANDAS_FIJAS = [
  // ~330 s: el pedido de punta a punta en inglés y en español. Sola desde el 12 dic 2026: con Camila
  // y el correo era la tanda más larga de todo verify (802 s en la corrida 48934821054).
  ['recorrido.spec.ts'],
  // ~515 s: servicios conectados, cobro en mano internacional, ciudad de juego, bloque de Flex,
  // regalos de Divoox (~140 s) y el Agente Divoox (~70 s).
  [
    'serviciosConectados.spec.ts',
    'internacional.spec.ts',
    'ciudadJuego.spec.ts',
    'flexBloque.spec.ts',
    'regalosDivoox.spec.ts',
    'agenteDivoox.spec.ts',
  ],
];

// 12 dic 2026 (plan CI/CD): Camila (~155 s) y el correo (~95 s) en su propia máquina. Siguen juntas y
// en el mismo orden que tenían al principio de la tanda 1, con la base recién creada.
// 15 dic 2026: el Inicio nuevo de Driver (~343 s) y «Aceptar» siempre a la vista (~160 s) van al final
// de la 5, después de Camila y el correo (que siguen primero, con la base recién creada): en la 3 o la 4
// las dejaban al borde de los 20 min y juntaban el rediseño de Driver con otro pesado. La 5 queda en ~750 s.
export const TANDA_CINCO = [
  'camila.spec.ts',
  'correoObligatorio.spec.ts',
  'inicioMapaProtagonista.spec.ts',
  'aceptarSiempreVisible.spec.ts',
];
export const NUMERO_DE_TANDAS = 5;

export function archivosDeRecorrido() {
  return readdirSync(carpeta)
    .filter((f) => f.endsWith('.spec.ts'))
    .sort();
}

/**
 * 1 dic 2026: segundos medidos de lo que corre en la 3 y la 4 (verify 46561967578, un solo worker, sin
 * reintentos; los de 10 s o más). Alternar por orden alfabético dejó el rediseño de Driver (~630 s) y otros dos pesados juntos
 * en la 4 (18 de sus 20 min) y la 3 en 12. Ahora se reparten por peso: el más pesado va a la tanda más
 * liviana. Una prueba nueva, sin medir, pesa PESO_SIN_MEDIR y entra sola donde haya lugar.
 */
export const PESOS = {
  // 15 dic 2026: el Inicio nuevo de Driver y «Aceptar» siempre a la vista, medidos en la nube (verify
  // 49624655762). Sin su peso contaban como livianos y dejaban la tanda 3 en 20 min y cortada.
  'inicioMapaProtagonista.spec.ts': 343,
  'redisenoDriver.spec.ts': 266,
  'aceptarSiempreVisible.spec.ts': 160,
  'regresoPasajero.spec.ts': 115,
  'conectarDeslizando.spec.ts': 101,
  'panelCelular.spec.ts': 96,
  'accesibilidad.spec.ts': 80,
  'recogerCompleto.spec.ts': 48,
  'referidosEquipos.spec.ts': 48,
  'formularioPorPasos.spec.ts': 39,
  'envios.spec.ts': 34,
  'tiendas.spec.ts': 32,
  'carro.spec.ts': 30,
  'tasaBolivar.spec.ts': 29,
  'fichasSinCortes.spec.ts': 24,
  'cambiarCiudadAdmin.spec.ts': 18,
  'sesion.spec.ts': 16,
  'pantallasDeEntrada.spec.ts': 14,
  'corregirCorreoAdmin.spec.ts': 12,
  'versionVisible.spec.ts': 11,
  'notaPlato.spec.ts': 10,
};
export const PESO_SIN_MEDIR = 6;
const PESOS_M = new Map(Object.entries(PESOS));
export const pesoDe = (f) => PESOS_M.get(f) ?? PESO_SIN_MEDIR;

/** «Todo lo demás» repartido por peso entre la 3 y la 4 (siempre igual para los mismos archivos). */
export function repartoPorPeso() {
  const fijas = new Set([...TANDAS_FIJAS.flat(), ...TANDA_CINCO]);
  const resto = archivosDeRecorrido()
    .filter((f) => !fijas.has(f))
    .sort((a, b) => pesoDe(b) - pesoDe(a) || a.localeCompare(b));
  const a = { archivos: [], suma: 0 };
  const b = { archivos: [], suma: 0 };
  for (const f of resto) {
    const destino = a.suma <= b.suma ? a : b;
    destino.archivos.push(f);
    destino.suma += pesoDe(f);
  }
  return [a.archivos.sort(), b.archivos.sort()];
}

export function tanda(n) {
  if (n === 1 || n === 2) return TANDAS_FIJAS[n - 1];
  if (n === 3) return repartoPorPeso()[0];
  if (n === 4) return repartoPorPeso()[1];
  if (n === 5) return TANDA_CINCO;
  throw new Error(`recorrido: tanda no válida: ${n}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2]);
  console.log(
    tanda(n)
      .map((f) => `e2e/recorrido/${f}`)
      .join(' '),
  );
}
