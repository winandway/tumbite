import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-DESTINO-SIN-CORRECTOR (30 dic 2026) — todos los países, las tres apps. El corrector del iPhone
 * cambiaba «Sambil» por «Symbol» al escribir a dónde va la persona. Un lugar, un nombre o un código no
 * se corrigen: solo los textos libres (chat, notas, motivos) dejan trabajar al corrector.
 */
const RAIZ = join(__dirname, '..', '..', '..');
const CARPETAS = [
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
  'packages/movil/src',
];
/** Una sola línea, pero la persona escribe una frase: aquí el corrector ayuda. */
const FRASES = new Map([
  ['apps/repartidor/src/Inicio.tsx', ['motivoGps', 'motivo', 'nota']],
  ['apps/restaurante/src/Inicio.tsx', ['motivoSinRecarga']],
  ['packages/movil/src/ChatPedido.tsx', ['casilla']],
]);

function pantallas(carpeta: string): string[] {
  return readdirSync(join(RAIZ, carpeta), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
    .map((f) => join(RAIZ, carpeta, f));
}

/** Los atributos de cada `<TextInput …/>`: hasta el cierre propio, sin cortar en un `=>`. */
function casillas(fuente: string): string[] {
  return fuente
    .split(/<TextInput\s+(?!\|)/)
    .slice(1)
    .map((x) => x.slice(0, x.indexOf('/>')));
}

describe('C-DESTINO-SIN-CORRECTOR', () => {
  it('la pieza única apaga el corrector en toda casilla de una línea', () => {
    const campo = readFileSync(join(__dirname, 'ui.tsx'), 'utf8');
    expect(campo).toMatch(/props\.multiline \? \{\} : \{ autoCorrect: false, spellCheck: false \}/);
  });

  it('los textos libres de una línea piden el corrector', () => {
    const libres: [string, string][] = [
      ['apps/cliente/src/app/cart.tsx', "b.cambiar('notas', x)"],
      ['apps/cliente/src/app/cart.tsx', "b.cambiar('paraMensaje', x)"],
      ['apps/cliente/src/app/cart.tsx', "b.cambiar('alergias', x)"],
      ['apps/cliente/src/viajes/ViajeEnCurso.tsx', 'onChangeText={setComentario}'],
      ['apps/cliente/src/camiones/TarjetaViva.tsx', 'onChangeText={setComentario}'],
      ['apps/cliente/src/viajes/PedirMoto.tsx', "cambiarEnvio('paqueteDescripcion', x)}"],
      ['apps/cliente/src/PuntoExacto.tsx', 'onChangeText={setReferencia}'],
      ['apps/restaurante/src/Horario.tsx', "b.cambiar('motivo', v)"],
    ];
    for (const [ruta, cual] of libres) {
      const f = readFileSync(join(RAIZ, ruta), 'utf8');
      const casilla = f.split('<Campo').find((x) => x.slice(0, x.indexOf('/>')).includes(cual));
      expect(casilla?.slice(0, casilla.indexOf('/>')), `${ruta}: ${cual}`).toMatch(
        /\bautoCorrect\b/,
      );
    }
  });

  it('cada casilla suelta de una línea dice que no se corrige', () => {
    const sinDecir: string[] = [];
    let vistas = 0;
    for (const archivo of CARPETAS.flatMap(pantallas)) {
      const ruta = relative(RAIZ, archivo);
      const frases = FRASES.get(ruta) ?? [];
      for (const c of casillas(readFileSync(archivo, 'utf8'))) {
        vistas += 1;
        if (/autoCorrect|multiline|secureTextEntry|autoComplete="off"/.test(c)) continue;
        if (/keyboardType="(number-pad|decimal-pad|phone-pad|numeric)"/.test(c)) continue;
        if (frases.some((f) => c.includes(`value={${f}}`) || c.includes(`ref={${f}}`))) continue;
        sinDecir.push(`${ruta}: ${/value=\{[^}]*\}/.exec(c)?.[0] ?? c.slice(0, 60)}`);
      }
    }
    expect(vistas).toBeGreaterThan(30);
    expect(sinDecir).toEqual([]);
  });
});
