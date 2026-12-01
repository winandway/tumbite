import { afterEach, describe, expect, it } from 'vitest';
import {
  type ConsultaDns,
  dominioRecibeCorreo,
  exigirCorreoQueRecibe,
  usarConsultaDns,
} from './dominioCorreo';
import { mundo } from './pruebas/ayuda';

/**
 * C-CORREO-ERRATA (30 nov 2026, todos los países): una cuenta real de conductor quedó con
 * «gmsil.com» y nunca le llegó un correo. El servidor no acepta un correo nuevo que no pueda
 * recibir: la errata de un proveedor grande siempre, y en producción el dominio sin buzón.
 * DNS simulado: ninguna consulta real.
 */
afterEach(() => usarConsultaDns(null));

const DNS: Record<string, { MX?: [number, string[]]; A?: [number, string[]] }> = {
  'gmail.com': { MX: [0, ['5 gmail-smtp-in.l.google.com.']] },
  'gmsil.com': { MX: [0, ['10 gmsil.com.1.0001.arsmtp.com.']] }, // tiene dueño y SÍ recibe
  'yahooo.com': { MX: [0, ['0 .']] }, // MX nulo: declara que no recibe
  'noexiste-xyz.com': { MX: [3, []] }, // NXDOMAIN
  'solo-web.com': { MX: [0, []], A: [0, []] },
  'con-a.com': { MX: [0, []], A: [0, ['203.0.113.7']] },
};
const simulado: ConsultaDns = async (nombre, tipo) => {
  const r = DNS[nombre]?.[tipo];
  return r ? { estado: r[0], datos: r[1] } : { estado: 0, datos: [] };
};
const PROD = 'https://divoox.com/datos/cuentas/registro';
const PRUEBAS = 'https://staging.tumbite.com/datos/cuentas/registro';

describe('C-CORREO-ERRATA en el servidor', () => {
  it('lee el DNS: MX real sí; NXDOMAIN, MX nulo y sin MX ni A, no; un tropiezo de red deja pasar', async () => {
    usarConsultaDns(simulado);
    expect(await dominioRecibeCorreo('gmail.com')).toBe(true);
    expect(await dominioRecibeCorreo('noexiste-xyz.com')).toBe(false);
    expect(await dominioRecibeCorreo('yahooo.com')).toBe(false);
    expect(await dominioRecibeCorreo('solo-web.com')).toBe(false);
    expect(await dominioRecibeCorreo('con-a.com')).toBe(true);
    usarConsultaDns(async () => null);
    expect(await dominioRecibeCorreo('gmail.com')).toBeNull();
  });

  it('en producción rechaza la errata (aunque reciba) y el dominio sin buzón', async () => {
    usarConsultaDns(simulado);
    await expect(exigirCorreoQueRecibe(PROD, 'pedro+conductor@gmsil.com')).rejects.toThrow(
      /arroba/,
    );
    await expect(exigirCorreoQueRecibe(PROD, 'ana@noexiste-xyz.com')).rejects.toThrow(
      /no puede recibir/,
    );
    await expect(exigirCorreoQueRecibe(PROD, 'ana@gmail.com')).resolves.toBeUndefined();
    await expect(
      exigirCorreoQueRecibe(PROD, 'sin-correo+1@agentes.divoox.invalid'),
    ).resolves.toBeUndefined();
  });

  it('en pruebas no pregunta al DNS (ejemplo.com no tiene buzón), pero la errata sí se rechaza', async () => {
    let preguntas = 0;
    usarConsultaDns(async (n, t) => {
      preguntas++;
      return simulado(n, t);
    });
    await expect(exigirCorreoQueRecibe(PRUEBAS, 'ana@noexiste-xyz.com')).resolves.toBeUndefined();
    await expect(exigirCorreoQueRecibe(PRUEBAS, 'ana@gmsil.com')).rejects.toThrow(/arroba/);
    expect(preguntas).toBe(0);
  });

  it('el registro y el cambio de correo responden con el error en la casilla del correo', async () => {
    const m = mundo();
    const base = { nombre: 'Persona Cliente', clave: 'clave-segura-1', rol: 'cliente' };
    const mal = await m.llamar('POST', '/datos/cuentas/registro', {
      ...base,
      correo: 'persona@gmsil.com',
    });
    expect(mal.estado).toBeGreaterThanOrEqual(400);
    expect(mal.estado).toBeLessThan(500);
    expect(JSON.stringify(mal.datos)).toMatch(/arroba|after the @/);
    const bien = await m.llamar('POST', '/datos/cuentas/registro', {
      ...base,
      correo: `persona-${Math.random().toString(36).slice(2)}@gmail.com`,
    });
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(201);
    const cambio = await m.llamar(
      'POST',
      '/datos/cuentas/correo',
      { correo: 'persona@hotmial.com', clave: 'clave-segura-1' },
      bien.datos.token,
    );
    expect(cambio.estado).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(cambio.datos)).toMatch(/arroba|after the @/);
  });
});
