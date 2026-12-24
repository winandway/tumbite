import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avisoSigueValiendo } from './avisoLlegada';

const OK = 'Llegada registrada.';
const enLocal = { estado: 'listo', llegoRestaurante: true };

describe('C-AVISO-LLEGADA-NO-SE-PEGA: «llegada registrada» solo mientras está en el restaurante', () => {
  it('se ve en el inicio, ya en el restaurante y sin haber recogido', () => {
    expect(avisoSigueValiendo(OK, OK, enLocal, 'inicio')).toBe(true);
  });
  it.each([
    ['va camino al cliente', { estado: 'en_camino', llegoRestaurante: true }, 'inicio'],
    ['ya entregó', null, 'inicio'],
    ['abrió la billetera', enLocal, 'ganancias'],
    [
      'es otro pedido al que todavía no llegó',
      { estado: 'listo', llegoRestaurante: false },
      'inicio',
    ],
  ])('se quita cuando %s', (_que, activo, vista) => {
    expect(avisoSigueValiendo(OK, OK, activo, vista)).toBe(false);
  });
  it('los demás avisos no cambian, y sin aviso no se pinta nada', () => {
    expect(avisoSigueValiendo('Otro', OK, null, 'ganancias')).toBe(true);
    expect(avisoSigueValiendo('', OK, enLocal, 'inicio')).toBe(false);
  });
  it('el inicio usa la regla', () => {
    const inicio = readFileSync(new URL('./Inicio.tsx', import.meta.url), 'utf8');
    expect(inicio).toMatch(/const confirmacion = avisoSigueValiendo\(/);
  });
});

describe('C-ESCANER-CERRAR-SE-LEE: el botón de salir del escáner se lee sobre fondo negro', () => {
  it.each(['./Inicio.tsx', './flex/MiRuta.tsx'])('%s', (archivo) => {
    const codigo = readFileSync(new URL(archivo, import.meta.url), 'utf8');
    // Desde cada cámara que lee códigos hasta su cierre: su botón secundario va con «oscuro».
    const camaras = codigo.split('barcodeScannerSettings').slice(1);
    expect(camaras.length).toBeGreaterThan(0);
    for (const c of camaras) {
      const boton = /<Boton[^/]*?\/>|<Boton[\s\S]*?\/>/.exec(c.split('</Modal>')[0] ?? '')?.[0];
      expect(boton).toMatch(/secundario/);
      expect(boton).toMatch(/\boscuro\b/);
    }
  });
});
