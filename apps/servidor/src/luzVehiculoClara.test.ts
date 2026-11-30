import { describe, expect, it } from 'vitest';
// El arnés primero: carga el servidor en su orden (importar kycSimple solo choca con un ciclo).
import './pruebas/ayuda';
import type { Activacion, Paso } from './activacion';
import { faltanDeBarra } from './kycSimple';

/**
 * C-LUZ-VEHICULO-CLARA (30 nov 2026, Gerencia por Richard): las fichas decían «Le falta: enviar su
 * vehículo, enviar su vehículo a revisión +1» a quien ni siquiera tenía vehículo: los tres pasos del
 * vehículo (registrarlo, que lo aprueben, que quede en uso) salían juntos y repetían lo mismo. La luz
 * nombra SOLO el primer paso del vehículo que falta; los siguientes vienen solos después.
 */
const paso = (clave: Paso['clave'], quien: Paso['quien'] = 'conductor'): Paso => ({
  clave,
  estado: 'pendiente',
  quien,
  opcional: false,
});
const barra = (pasos: Paso[]): Activacion =>
  ({ pasos, listo: false, recibiendo: false, servicios: [] }) as unknown as Activacion;

describe('C-LUZ-VEHICULO-CLARA', () => {
  it('sin vehículo: solo «registrar su vehículo», sin repetir los pasos que vienen después', () => {
    const f = faltanDeBarra(
      barra([
        paso('vehiculo'),
        paso('vehiculo_aprobado'),
        paso('vehiculo_activo', 'sistema'),
        paso('saldo'),
      ]),
    );
    expect(f.map((x) => x.clave)).toEqual(['vehiculo', 'saldo']);
  });

  it('registrado y en revisión: solo la aprobación, sin «elegir su vehículo»', () => {
    const f = faltanDeBarra(
      barra([paso('vehiculo_aprobado', 'equipo'), paso('vehiculo_activo', 'sistema')]),
    );
    expect(f.map((x) => x.clave)).toEqual(['vehiculo_aprobado']);
  });

  it('aprobado y sin usar: queda «elegir su vehículo»', () => {
    const f = faltanDeBarra(barra([paso('vehiculo_activo')]));
    expect(f.map((x) => x.clave)).toEqual(['vehiculo_activo']);
  });
});
