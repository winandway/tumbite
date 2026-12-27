import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOTIVOS_CONSERVAR, type MotivoConservar } from './borradoEsquema';

/**
 * C-BORRADO-ARCHIVOS (23 dic 2026, dictamen del auditor de tiendas para Driver 0.1.174) — todos los
 * países. El borrado de cuenta se comprueba contra TODAS las carpetas del almacén de archivos que
 * nombra el servidor. Cada carpeta:
 *   - o la borra `borrarCuenta` por persona (su nombre aparece en el borrado),
 *   - o se borra por las filas de la persona (la tabla de donde salen las claves aparece en el borrado),
 *   - o se conserva con un motivo del borrado del esquema (C-BORRADO-ESQUEMA),
 *   - o no es una carpeta del almacén (una etiqueta de error que se parece).
 * Una carpeta nueva sin clasificar pone esto en rojo. Así no vuelve a pasar lo de las capturas de las
 * compras de saldo (recarga-pm/<conductor>/), que se guardaban y no se borraban con la cuenta.
 */
const RAIZ = __dirname;
const FUENTES_DEL_BORRADO = ['borrarCuenta.ts', 'camila/memoria.ts', 'rutas/fotoPuerta.ts']
  .map((f) => readFileSync(join(RAIZ, f), 'utf8'))
  .join('\n');

type Clase =
  | { borra: 'prefijo'; nombre?: string }
  | { borra: 'filas'; tablas: string[] }
  | { conserva: MotivoConservar }
  | { noEsArchivo: string };

const CARPETAS: Record<string, Clase> = {
  // Se borran por persona, por su carpeta.
  'kyc/': { borra: 'prefijo' },
  'vehiculos/': { borra: 'prefijo' },
  'casco/': { borra: 'prefijo' },
  'conductores/': { borra: 'prefijo' },
  'verificacion/': { borra: 'prefijo' },
  'puertas/': { borra: 'prefijo' },
  'quejas/': { borra: 'prefijo' },
  'retiro-pm/': { borra: 'prefijo' },
  'fotos/': { borra: 'prefijo' },
  // C-BORRADO-RECARGAS: las capturas de las compras de saldo, por su constante.
  'recarga-pm/': { borra: 'prefijo', nombre: 'PREFIJO_CAPTURA_RECARGA}${u.id}/' },
  // C-FIADO-RECIBO: las capturas de los pagos de fiado (la fila del pago se conserva, sin la foto).
  'fiado-pago/': { borra: 'prefijo' },
  // C-CAMIONES-CLASIFICADOS: la foto del aviso del camión y la de la carga recogida, del conductor.
  'camiones/': { borra: 'prefijo' },
  // Se borran por las filas de la persona (las claves salen de estas tablas).
  'casos/': { borra: 'filas', tablas: ['ticket_adjuntos'] },
  'chat/': { borra: 'filas', tablas: ['mensajes_pedido'] },
  'evidencias/': { borra: 'filas', tablas: ['evidencias', 'pagos_comida', 'recargas_pedido'] },
  'envios/': { borra: 'filas', tablas: ['envios_persona'] },
  'camila-adjuntos/': { borra: 'filas', tablas: ['camila_adjuntos'] },
  // C-CASOS-SOPORTE-CAPTURAS: las capturas de los casos donde la cuenta fue la afectada.
  'casos-soporte/': { borra: 'filas', tablas: ['casos_soporte_adjuntos'] },
  // Se conservan, con el motivo del borrado del esquema.
  'agente-fondo/': { conserva: 'agente' },
  // C-CUPON-COMIDA-GERENTE: la captura del pago del Gerente al comercio, respaldo de la compra.
  'cupon-combo/': { conserva: 'agente' },
  'promo-prueba/': { conserva: 'agente' },
  'operaciones-perfil/': { conserva: 'agente' },
  'flex/': { conserva: 'empresa' },
  'restaurantes/': { conserva: 'empresa' },
  'contratos/': { conserva: 'legal' },
  'mediciones/': { conserva: 'equipo' },
  'respaldos/': { conserva: 'sin_persona' },
  'respaldos-celdas/': { conserva: 'sin_persona' },
  'respaldos-mudanza/': { conserva: 'sin_persona' },
  'mudanzas/': { conserva: 'sin_persona' },
  'vistas-previas/': { conserva: 'sin_persona' },
  'ayuda-interna/': { conserva: 'sin_persona' },
  'tutoriales/': { conserva: 'sin_persona' },
  'docs-captura/': { conserva: 'sin_persona' },
  'docs-grande/': { conserva: 'sin_persona' },
  'docs-pdf/': { conserva: 'sin_persona' },
  'docs-video/': { conserva: 'sin_persona' },
  'letras/': { conserva: 'sin_persona' },
  'marca-kit/': { conserva: 'sin_persona' },
  'voz-nombre/': { conserva: 'sin_persona' },
  // No son carpetas del almacén.
  'espera/': { noEsArchivo: 'etiqueta de guardarError del lugar de espera' },
  'espera-pedida/': { noEsArchivo: 'etiqueta de guardarError' },
  'zona-activar/': { noEsArchivo: 'etiqueta de guardarError' },
};

/** Los archivos del servidor (sin pruebas ni ayudas de pruebas). */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'pruebas' ? [] : archivos(p);
    return /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : [];
  });
}

/** Las carpetas que nombra el código: `carpeta/${…}` y las constantes `PREFIJO… = 'carpeta/'`. */
function carpetasDelCodigo(): Map<string, string> {
  const vistas = new Map<string, string>();
  for (const f of archivos(RAIZ)) {
    const texto = readFileSync(f, 'utf8');
    for (const m of texto.matchAll(/`([a-z][a-z0-9-]*\/)\$\{/g))
      if (m[1] && !vistas.has(m[1])) vistas.set(m[1], relative(RAIZ, f));
    for (const m of texto.matchAll(/PREFIJO[A-Z_]*\s*=\s*'([a-z][a-z0-9-]*\/)'/g))
      if (m[1] && !vistas.has(m[1])) vistas.set(m[1], relative(RAIZ, f));
  }
  return vistas;
}

const sinClasificar = (vistas: Map<string, string>) =>
  [...vistas].filter(([c]) => !(c in CARPETAS)).map(([c, f]) => `${c} (en ${f})`);

describe('borrado de cuenta contra todas las carpetas del almacén (C-BORRADO-ARCHIVOS)', () => {
  const vistas = carpetasDelCodigo();

  it('cada carpeta del almacén está clasificada', () => {
    expect(
      sinClasificar(vistas),
      'carpetas nuevas: bórralas en borrarCuenta o anótalas aquí con su motivo',
    ).toEqual([]);
  });

  it('lo que dice que se borra se borra de verdad en borrarCuenta', () => {
    for (const [c, clase] of Object.entries(CARPETAS)) {
      if (!('borra' in clase)) continue;
      if (clase.borra === 'prefijo') {
        const nombre = clase.nombre ?? c;
        expect(FUENTES_DEL_BORRADO.includes(nombre), `${c} no se borra`).toBe(true);
      } else
        for (const t of clase.tablas)
          expect(FUENTES_DEL_BORRADO.includes(` ${t} `), `${c}: la tabla ${t} no se lee`).toBe(
            true,
          );
    }
  });

  it('la lista no guarda carpetas que ya no existen ni motivos inventados', () => {
    for (const [c, clase] of Object.entries(CARPETAS)) {
      expect(vistas.has(c), `${c} ya no aparece en el código`).toBe(true);
      if ('conserva' in clase) expect(MOTIVOS_CONSERVAR[clase.conserva], c).toBeTruthy();
    }
  });

  it('se rompe con una carpeta de persona nueva que el borrado no cubre', () => {
    const conUnaNueva = new Map(vistas).set('nueva-de-persona/', 'algo.ts');
    expect(sinClasificar(conUnaNueva)).toEqual(['nueva-de-persona/ (en algo.ts)']);
  });
});
