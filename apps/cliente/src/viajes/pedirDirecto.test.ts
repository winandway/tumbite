import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_DIRECTO } from './textosDirecto';

/**
 * C-VIAJE-DIRECTO (17 dic 2026, la fila de taxis de El Vigía): el pasajero que ya está con su
 * conductor le pide el viaje con su código. Las pantallas no se pintan en node: se revisa su código.
 */
const leer = (n: string) => readFileSync(join(__dirname, n), 'utf8');

describe('C-VIAJE-DIRECTO en Divoox', () => {
  const pedir = leer('PedirMoto.tsx');
  const hoja = leer('PedirDirecto.tsx');
  it('el pedido manda el código solo para salir ya (nunca en una reserva)', () => {
    expect(pedir).toContain('...(directo && !cuando ? { directo } : {})');
    expect(pedir).toMatch(
      /ver\('pagar'\) && !cuando && \(servicio === 'moto' \|\| servicio === 'carro'\)/,
    );
  });
  it('si el servidor ya no lo deja directo, vuelve a «como siempre» y dice por qué', () => {
    expect(pedir).toMatch(
      /x\.campo === 'directo'\) \{\s*setDirecto\(''\);\s*setErrorDirecto\(x\.message\);/,
    );
  });
  it('el código no va al borrador (un código de anoche no queda para mañana)', () => {
    expect(pedir).toContain("const [directo, setDirecto] = useState('')");
  });
  it('antes de pedir muestra foto, primer nombre, vehículo y placa para confirmar', () => {
    expect(hoja).toContain('<FotoRepartidor');
    expect(hoja).toContain('testID="directo-confirmar"');
    expect(hoja).toContain('testID="directo-no-es"');
    expect(hoja).toContain('c.vehiculo.placa');
  });
  it('el QR trae el código y se busca solo al llegar al precio', () => {
    expect(leer('../app/ride.tsx')).toContain('conductorInicial={');
    expect(hoja).toContain('void buscar(inicial)');
  });
  it('español e inglés con las mismas frases', () => {
    expect(Object.keys(TEXTOS_DIRECTO.en).sort()).toEqual(Object.keys(TEXTOS_DIRECTO.es).sort());
  });
});
