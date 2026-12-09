import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { GERENTE_DEMO } from './rutas/diagnosticoGerenteDemo';

/**
 * C-GERENTE-DEMO (7 dic 2026) — todos los países. La demostración del panel del Gerente de Zona se arma
 * con las piezas de siempre, solo detrás de la puerta del diagnóstico, y se puede repetir sin duplicar.
 * El guion abre Moto y da de alta conductores por las rutas del equipo; aquí se recorre igual.
 */
const SECRETO = `prueba-${crypto.randomUUID()}`;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

const armar = (m: ReturnType<typeof mundo>, cuerpo: Record<string, unknown> = {}) =>
  m.llamar('POST', '/datos/interno/diagnostico/gerente/demo', cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });

function forma() {
  const f = new FormData();
  const campos: Record<string, string> = {
    nombre: 'Andrés Ejemplo',
    telefono: '04141230001',
    zonaId: GERENTE_DEMO.zona,
    fechaNacimiento: '1994-03-02',
    cedula: 'V-21.555.001',
    marca: 'Moto Ejemplo',
    modelo: '150',
    color: 'Rojo',
    anio: '2022',
    placa: 'AA1B01C',
    consentimiento: 'si',
  };
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  for (const foto of ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'])
    f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
  return f;
}

describe('C-GERENTE-DEMO · el Gerente de demostración', () => {
  it('sin el secreto del reloj no arma nada', async () => {
    const m = mundo({ RELOJ_SECRETO: SECRETO });
    const r = await m.llamar('POST', '/datos/interno/diagnostico/gerente/demo', {});
    expect(r.estado).not.toBe(200);
    const z = await m.DB.prepare('SELECT 1 FROM zonas WHERE id = ?')
      .bind(GERENTE_DEMO.zona)
      .first();
    expect(z).toBeNull();
  });

  it('arma un Gerente nombrado con su caja y su fondo; con un conductor real en línea, lo ve en vivo', async () => {
    // En el sitio de pruebas (ahí Moto se puede abrir, C-MOTO-SOLO-PRUEBAS), como la vista previa.
    const m = mundo({ RELOJ_SECRETO: SECRETO }, { host: 'staging.tumbite.com' });
    const r = await armar(m);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    // Repetirlo no duplica nada (el fondo se anota una sola vez); cada vez, una sesión nueva del equipo.
    const otra = await armar(m);
    expect(otra.estado).toBe(200);
    const equipo = otra.datos.equipo as string;
    const libro = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM agente_libro WHERE agente_id = ? AND concepto = 'fondo'",
    )
      .bind(GERENTE_DEMO.agente)
      .first<{ n: number }>();
    expect(Number(libro?.n)).toBe(1);

    // Lo que hace el guion por las rutas del equipo: abrir Moto y dar de alta a un conductor aprobado.
    const abrir = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: {
          id: GERENTE_DEMO.zona,
          nombre: 'Ciudad de demostración',
          lat: GERENTE_DEMO.lat,
          lng: GERENTE_DEMO.lng,
          radioKm: 15,
          zonaHoraria: 'America/Caracas',
        },
        motivo: 'Demostración del panel del Gerente',
      },
      equipo,
    );
    expect(abrir.estado, JSON.stringify(abrir.datos)).toBe(201);
    const alta = await m.crudo('/datos/admin/kyc/alta-conductor', {
      method: 'POST',
      headers: { authorization: `Bearer ${equipo}` },
      body: forma(),
    });
    expect(alta.status, await alta.clone().text()).toBe(201);
    // Repetir el guion con conductores ya en la ciudad: se vuelve a abrir (su Gerente es el responsable
    // de pánico, C-PANICO-ANTES-DE-ACTIVAR).
    const deNuevo = await armar(m);
    const reabrir = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: {
          id: GERENTE_DEMO.zona,
          nombre: 'Ciudad de demostración',
          lat: GERENTE_DEMO.lat,
          lng: GERENTE_DEMO.lng,
          radioKm: 15,
          zonaHoraria: 'America/Caracas',
        },
        motivo: 'Demostración del panel del Gerente',
      },
      deNuevo.datos.equipo as string,
    );
    expect(reabrir.estado, JSON.stringify(reabrir.datos)).toBe(201);
    const conectar = await armar(m, { conectar: 3 });
    expect(conectar.datos.conectados).toBe(1);

    const entrada = await m.llamar('POST', '/datos/agent/login/phone', {
      telefono: GERENTE_DEMO.telefono,
    });
    expect(entrada.estado, JSON.stringify(entrada.datos)).toBe(200);
    expect(entrada.datos.pidePin).toBe(false);
    const cookie = (entrada.res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const v = await m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: entrada.datos.codigoPrueba },
      undefined,
      { cookie },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const sesion = (v.res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const enVivo = await m.llamar('GET', '/datos/agent/team', undefined, undefined, {
      cookie: sesion,
    });
    expect(enVivo.datos.esGerente).toBe(true);
    // Su conductor aprobado y, además, una conductora que se registró sola y no terminó.
    expect(enVivo.datos.equipo.contadores).toMatchObject({ registrados: 2, conectados: 1 });
    const aMedias = await m.llamar(
      'GET',
      `/datos/agent/drivers/${GERENTE_DEMO.aMedias}/verification`,
      undefined,
      undefined,
      { cookie: sesion },
    );
    expect(aMedias.estado, JSON.stringify(aMedias.datos)).toBe(200);
    expect(aMedias.datos).toMatchObject({ identidad: 'falta', vehiculo: { estado: 'falta' } });
    const yo = await m.llamar('GET', '/datos/agent/me', undefined, undefined, { cookie: sesion });
    expect(yo.datos.agente.fondo).toBe(GERENTE_DEMO.fondo);

    // Con reiniciarPin el PIN se borra y la sesión abierta se cierra.
    expect((await armar(m, { reiniciarPin: true })).datos.tienePin).toBe(false);
    const despues = await m.llamar('GET', '/datos/agent/me', undefined, undefined, {
      cookie: sesion,
    });
    expect(despues.estado).toBe(401);
  });
});
