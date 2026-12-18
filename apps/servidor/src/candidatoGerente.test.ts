import { afterEach, describe, expect, it } from 'vitest';
import { mensajeInvitacionGerente, textosFormularioCandidato } from '@tumbite/compartido';
import { usarTransporteCorreo } from './correo';
import { invitacionGerente } from './invitacionGerente';
import { mundo } from './pruebas/ayuda';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por Gerencia; todos los países). Quien se registra
 * en una ciudad sin servicio o sin Gerente de Zona recibe las gracias y la invitación a ser el Gerente
 * de Zona; el formulario corto entra a la lista de candidatos del superadmin, que ve la demanda por zona.
 */
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@empresa-real.co',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};

const CANDIDATO = {
  nombre: 'Luisa Méndez',
  celular: '+58 412 000 0000',
  correo: '',
  pais: 'Venezuela',
  zona: 'Ciudad Ojeda',
  areas: ['ventas', 'equipos'],
  conoceConductores: 'si',
  conoceDetalle: 'Dos grupos de mototaxi del centro.',
  horas: '3-4',
  inversion: '100_500',
  porque: 'Quiero traer Divoox a mi ciudad y armar el equipo.',
  horario: 'tarde',
  idioma: 'es',
};

type Enviado = { to: { address: string }[]; subject: string; text: string };
function buzon() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(async (_url, init) => {
    enviados.push(JSON.parse(String(init.body)) as Enviado);
    return new Response(JSON.stringify({ success: true, message_id: 'm', rebotados: [] }), {
      status: 200,
    });
  });
  return enviados;
}

/** Deja la cuenta esperando su ciudad (sin zona), como un registro en una ciudad sin servicio. */
async function enEspera(DB: D1Database, id: string, ciudad: string) {
  await DB.prepare(
    `UPDATE usuarios SET zona_id = NULL, lugar_pais = 'VE', lugar_estado = 'Zulia', lugar_ciudad = ?,
       lugar_id = ?, lugar_lat = 10.2, lugar_lng = -71.3, lugar_en = datetime('now'), lugar_espera = 1
     WHERE id = ?`,
  )
    .bind(ciudad, `VE-ZUL-${ciudad}`, id)
    .run();
}

describe('candidatos a Gerente de Zona (C-CANDIDATO-GERENTE)', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('el mensaje es amable y en positivo: nunca «no hay servicio», «no hay gerente», «pronto» ni «beta»', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const motivo of ['sin_servicio', 'sin_gerente'] as const) {
        const m = mensajeInvitacionGerente({ motivo, zona: 'Novi' }, idioma);
        const todo = Object.values(m).join(' ');
        expect(todo).toContain('Novi');
        expect(todo).not.toMatch(
          /no hay|sin servicio|sin gerente|pronto|beta|no (gerente|service)|coming soon|no manager/i,
        );
        expect(m.boton).toMatch(idioma === 'es' ? /Gerente de Zona/ : /Zone Manager/);
      }
    expect(textosFormularioCandidato('Novi', 'en').titulo).toBe('Be the Zone Manager for Novi');
    expect(textosFormularioCandidato('Valencia', 'es').titulo).toBe(
      'Sé el Gerente de Zona de Valencia',
    );
  });

  it('a quien espera su ciudad lo invita «sin servicio»; a una zona sin Gerente, «sin gerente»; con Gerente, nada', async () => {
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    await enEspera(m.DB, cliente.id, 'Ciudad Ojeda');
    const r = await m.llamar('GET', '/datos/cuentas/lugar', undefined, cliente.token);
    expect(r.estado).toBe(200);
    expect(r.datos.invitarGerente).toEqual({ motivo: 'sin_servicio', zona: 'Ciudad Ojeda' });

    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('Z-SIN', 'Cabimas (pruebas)', 'VE', 'VES', 'America/Caracas', 10.4, -71.4, 10, 1)",
    ).run();
    const zona = { id: 'Z-SIN', nombre: 'Cabimas (pruebas)' };
    expect(await invitacionGerente(m.DB, { enEspera: false, zona, lugar: null })).toEqual({
      motivo: 'sin_gerente',
      zona: 'Cabimas',
    });
    await m.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en) VALUES ('g1', ?, 'Z-SIN', 'eq1', 'gerente', datetime('now'))",
    )
      .bind(cliente.id)
      .run();
    expect(await invitacionGerente(m.DB, { enEspera: false, zona, lugar: null })).toBeNull();
  });

  it('al Socio de Flota no se le ofrece ser Gerente de Zona: ya tiene su flota (C-FLOTA-REGIMEN)', async () => {
    const m = mundo(ENV);
    const socio = await m.cuenta('cliente');
    await enEspera(m.DB, socio.id, 'Ciudad Ojeda');
    const antes = await m.llamar('GET', '/datos/cuentas/lugar', undefined, socio.token);
    expect(antes.datos.invitarGerente).toEqual({ motivo: 'sin_servicio', zona: 'Ciudad Ojeda' });
    await m.DB.prepare(
      "INSERT INTO socios_flota (id, nombre, zona_id, codigo, usuario_id) VALUES ('sf-1', 'Socio Ejemplo', 'Z-X', 'EJEMPLO01', ?)",
    )
      .bind(socio.id)
      .run();
    const r = await m.llamar('GET', '/datos/cuentas/lugar', undefined, socio.token);
    expect(r.estado).toBe(200);
    expect(r.datos.invitarGerente).toBeNull();
    // Si su flota se apaga, vuelve a ser una cuenta como cualquier otra.
    await m.DB.prepare("UPDATE socios_flota SET activo = 0 WHERE id = 'sf-1'").run();
    const apagado = await m.llamar('GET', '/datos/cuentas/lugar', undefined, socio.token);
    expect(apagado.datos.invitarGerente).toEqual({ motivo: 'sin_servicio', zona: 'Ciudad Ojeda' });
  });

  it('el formulario corto entra a la lista del superadmin, avisa al equipo y filtra por país y ciudad', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const sinContacto = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      { ...CANDIDATO, celular: '', correo: '' },
      cliente.token,
    );
    expect(sinContacto.estado).toBe(400);
    const ok = await m.llamar('POST', '/datos/cuentas/candidato-gerente', CANDIDATO, cliente.token);
    expect(ok.estado).toBe(201);
    const aJefe = enviados.find((e) => e.to.some((t) => t.address === 'jefe@empresa-real.co'));
    expect(aJefe?.subject).toContain('Candidato a Gerente de Zona · Luisa Méndez · Ciudad Ojeda');
    for (const dato of [
      'Ventas, Liderar equipos',
      'Entre 100 y 500 US$',
      'En la tarde',
      'mototaxi',
    ])
      expect(aJefe?.text).toContain(dato);

    const admin = await m.cuenta('admin');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente?pais=venezuela&zona=ojeda',
      undefined,
      admin.token,
    );
    const p = (lista.datos.postulaciones as Record<string, unknown>[])[0];
    expect(p).toMatchObject({
      origen: 'registro',
      cuentaId: cliente.id,
      areas: ['ventas', 'equipos'],
      inversion: '100_500',
      horarioLlamada: 'tarde',
      estado: 'nueva',
    });
    const otraCiudad = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente?zona=maracay',
      undefined,
      admin.token,
    );
    expect(otraCiudad.datos.postulaciones).toHaveLength(0);

    // El camino del candidato: nuevo → llamado → entrevista → aprobado o descartado.
    const entrevista = await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${String(p?.id)}`,
      { estado: 'entrevista', nota: 'Entrevista el jueves.' },
      admin.token,
    );
    expect(entrevista.datos.postulacion).toMatchObject({ estado: 'entrevista' });
  });

  it('la demanda por zona cuenta a quienes esperan su ciudad, sin cuentas de prueba, con sus candidatos', async () => {
    const m = mundo(ENV);
    const a = await m.cuenta('cliente');
    const b = await m.cuenta('repartidor');
    const c = await m.cuenta('cliente');
    for (const x of [a, b, c]) await enEspera(m.DB, x.id, 'Ciudad Ojeda');
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(c.id).run();
    await m.llamar('POST', '/datos/cuentas/candidato-gerente', CANDIDATO, a.token);
    const admin = await m.cuenta('admin');
    const cliente = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente/demanda',
      undefined,
      a.token,
    );
    expect(cliente.estado).toBe(403);
    const r = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente/demanda',
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    const ojeda = (r.datos.zonas as Record<string, unknown>[]).find(
      (z) => z.ciudad === 'Ciudad Ojeda',
    );
    expect(ojeda).toMatchObject({
      motivo: 'sin_servicio',
      personas: 2,
      clientes: 1,
      conductores: 1,
      candidatos: 1,
    });
  });
});

/**
 * C-CANDIDATO-BORRADO (16 dic 2026, auditor de tiendas): la postulación hecha desde una cuenta se borra
 * con la cuenta aunque la persona haya escrito otro celular o correo (Google Play, borrado de cuenta).
 */
describe('borrar la cuenta borra su postulación aunque escribiera otro contacto', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('se borra por la cuenta, y la de otra persona se queda', async () => {
    buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const otro = await m.cuenta('cliente');
    const enviar = (token: string, celular: string) =>
      m.llamar(
        'POST',
        '/datos/cuentas/candidato-gerente',
        { ...CANDIDATO, celular, correo: '' },
        token,
      );
    expect((await enviar(cliente.token, '+58 414 111 1111')).estado).toBeLessThan(300);
    expect((await enviar(otro.token, '+58 416 222 2222')).estado).toBeLessThan(300);

    expect((await m.llamar('DELETE', '/datos/cuentas/yo', undefined, cliente.token)).estado).toBe(
      200,
    );

    const { results } = await m.DB.prepare('SELECT cuenta_id FROM postulaciones_gerente').all<{
      cuenta_id: string;
    }>();
    expect(results.map((f) => f.cuenta_id)).toEqual([otro.id]);
  });
});

/**
 * C-CANDIDATO-ESCRIBIRLE y C-CANDIDATO-BORRADO (16 dic 2026): al borrar la cuenta se borran también
 * los correos y la conversación de la postulación que mandó desde ella, aunque escribiera otro
 * celular o correo. La de otra persona se queda entera.
 */
describe('borrar la cuenta borra los correos y la conversación de su postulación', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('se borran por la cuenta; los de otra persona se quedan', async () => {
    buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const otro = await m.cuenta('cliente');
    const enviar = (token: string, celular: string) =>
      m.llamar(
        'POST',
        '/datos/cuentas/candidato-gerente',
        { ...CANDIDATO, celular, correo: '' },
        token,
      );
    expect((await enviar(cliente.token, '+58 414 111 1111')).estado).toBeLessThan(300);
    expect((await enviar(otro.token, '+58 416 222 2222')).estado).toBeLessThan(300);
    const { results: fichas } = await m.DB.prepare(
      'SELECT id, cuenta_id FROM postulaciones_gerente',
    ).all<{ id: string; cuenta_id: string }>();
    for (const f of fichas) {
      await m.DB.prepare(
        `INSERT INTO postulaciones_gerente_mensajes
           (id, postulacion_id, canal, direccion, texto, resultado)
         VALUES (?, ?, 'whatsapp', 'entrada', 'Hola', 'recibido')`,
      )
        .bind(`m-${f.id}`, f.id)
        .run();
      await m.DB.prepare(
        `INSERT OR IGNORE INTO postulaciones_gerente_correos (postulacion_id, tipo, para, resultado)
         VALUES (?, 'recibida', '', 'sin_correo')`,
      )
        .bind(f.id)
        .run();
    }

    expect((await m.llamar('DELETE', '/datos/cuentas/yo', undefined, cliente.token)).estado).toBe(
      200,
    );

    const delOtro = fichas.find((f) => f.cuenta_id === otro.id)!.id;
    const quedan = async (tabla: string) =>
      (
        await m.DB.prepare(`SELECT postulacion_id AS p FROM ${tabla}`).all<{ p: string }>()
      ).results.map((f) => f.p);
    expect(await quedan('postulaciones_gerente_mensajes')).toEqual([delOtro]);
    expect(await quedan('postulaciones_gerente_correos')).toEqual([delOtro]);
  });
});
