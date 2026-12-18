import { describe, expect, it } from 'vitest';
import { crearCeldasPanel } from './celdasPanel';

/** C-BASE-POR-PAIS fase 3 (15 dic 2026) — Venezuela: el equipo ve todos los estados y cada cambio va a su base. */
describe('el panel y los estados (C-BASE-POR-PAIS fase 3)', () => {
  it('las lecturas del equipo piden todos los estados; las demás no llevan cabecera', () => {
    const c = crearCeldasPanel();
    expect(c.cabecera('GET', '/datos/admin/kyc?estado=pendiente', undefined)).toBe('TODAS');
    expect(c.cabecera('GET', '/datos/cuentas/yo', undefined)).toBeNull();
    expect(c.cabecera('GET', '/datos/equipo-interno/personas', undefined)).toBeNull();
  });

  it('un cambio sobre una fila de Carabobo viaja a Carabobo; uno de la central, sin cabecera', () => {
    const c = crearCeldasPanel();
    c.recordar('/datos/admin/kyc', {
      lista: [
        { id: 'u-valencia', nombre: 'Ana', _celda: 'VE-CAR' },
        { id: 'u-central', nombre: 'Luis', _celda: 'CENTRAL' },
      ],
      total: 2,
    });
    expect(c.cabecera('PATCH', '/datos/admin/kyc/u-valencia', { estado: 'aprobado' })).toBe(
      'VE-CAR',
    );
    expect(
      c.cabecera('POST', '/datos/admin/saldo/carga', { usuarioId: 'u-valencia', monto: 500 }),
    ).toBe('VE-CAR');
    expect(c.cabecera('PATCH', '/datos/admin/kyc/u-central', { estado: 'aprobado' })).toBeNull();
    expect(c.cabecera('PATCH', '/datos/admin/kyc/desconocido', {})).toBeNull();
    // Lo que no es del equipo nunca lleva la cabecera.
    expect(c.cabecera('POST', '/datos/cuentas/correo', { id: 'u-valencia' })).toBeNull();
  });
});
