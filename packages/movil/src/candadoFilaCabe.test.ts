import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filasSinProteccion, RAIZ } from '../../../scripts/diseno/filasSinProteccion.mjs';

/**
 * C-FILA-CABE (12 dic 2026, orden de Richard por Gerencia) — todos los países, las tres apps.
 * En «Ganancias» de Divoox Driver, en un Android angosto, la fila «Apartado en carreras y pedidos»
 * sacaba su monto por la derecha y quedaba cortado: en una fila, si ninguna pieza puede encogerse,
 * el texto largo no se parte y empuja lo demás fuera de la pantalla. Este candado recorre TODAS las
 * pantallas de las tres apps y se pone en rojo si vuelve una fila con texto sin protección.
 */
describe('C-FILA-CABE · ninguna fila saca su monto, su flecha ni su botón de la pantalla', () => {
  // Recorre todas las pantallas de las tres apps: en la nube, con la cobertura encendida, pasa de los
  // 5 s de siempre (tardó 6,1 s en el tren 15). Lo que exige no cambia.
  it('no queda ninguna fila con texto en la que nada pueda encogerse', () => {
    const malas = filasSinProteccion().map((m) => `${m.archivo}:${m.linea} (${m.texto})`);
    expect(malas).toEqual([]);
  }, 60_000);

  it('el buscador sí ve el fallo original (la fila de etiqueta y monto armada a mano)', () => {
    const malas = filasSinProteccion([
      {
        archivo: 'mentira.tsx',
        codigo: `export const F = () => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: '#101010' }}>Apartado en carreras y pedidos</Text>
            <Text style={{ fontWeight: '800' }}>$0.00</Text>
          </View>
        );`,
      },
    ]);
    expect(malas).toHaveLength(1);
    const buenas = filasSinProteccion([
      {
        archivo: 'mentira.tsx',
        codigo: `export const F = () => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: '#101010', flex: 1 }}>Apartado en carreras y pedidos</Text>
            <Text style={{ fontWeight: '800' }}>$0.00</Text>
          </View>
        );`,
      },
    ]);
    expect(buenas).toEqual([]);
  });

  it('la fila compartida deja partir la etiqueta y nunca encoge el monto', () => {
    const s = readFileSync(join(RAIZ, 'packages/movil/src/diseno.tsx'), 'utf8');
    expect(s).toMatch(/filaMontoEtiqueta: \{ flex: 1, minWidth: 0/);
    expect(s).toMatch(/filaMontoValor: \{ flexShrink: 0, textAlign: 'right'/);
  });

  it('el saldo de «Ganancias» de Driver usa la fila compartida', () => {
    const s = readFileSync(join(RAIZ, 'apps/repartidor/src/Inicio.tsx'), 'utf8');
    expect(s).toMatch(
      /<FilaMonto\s+testID="saldo-fila-apartado"\s+etiqueta=\{tg\.prepago\.reservado\}/,
    );
  });
});
