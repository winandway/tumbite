import { afterEach, describe, expect, it } from 'vitest';
import { mensajeInvitacionGerente, textosFormularioCandidato } from '@tumbite/compartido';
import { MENSAJE_POSTULACION_EN_LA_PAGINA } from './candidatoGerente';
import { usarTransporteCorreo } from './correo';
import { enIdiomaDePeticion } from './mensajesEn';
import { mundo } from './pruebas/ayuda';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026) y C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026, orden de Richard por
 * Gerencia; todos los países). El servidor nunca invita a una cuenta a ser Gerente de Zona ni recibe su
 * postulación: eso vive solo en la página pública. Lo que ya entró desde el registro sigue en la lista
 * del superadmin, con su filtro, su demanda por zona y su borrado con la cuenta.
 */
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@empresa-real.co',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};

const CANDIDATO = {
  nombre: 'Luisa Méndez',
  celular: '+58 412 000 0000',
  correo: 'luisa@negocio-real.co',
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

/** Una postulación que entró por el formulario corto de las apps antes del 23 dic (origen «registro»). */
async function yaPostulado(DB: D1Database, cuentaId: string, celular = '+584120000000') {
  const id = `reg-${cuentaId}`;
  await DB.prepare(
    `INSERT INTO postulaciones_gerente (id, nombre, documento, celular, correo, pais, zona, experiencia,
         horas, conoce_lineas, lineas_detalle, porque, idioma, es_prueba, origen, cuenta_id, areas,
         inversion, horario_llamada)
       VALUES (?, 'Luisa Méndez', '', ?, '', 'Venezuela', 'Ciudad Ojeda', 'Ventas', '3-4', 1, '',
         'Quiero traer Divoox a mi ciudad.', 'es', 0, 'registro', ?, 'ventas,equipos', '100_500', 'tarde')`,
  )
    .bind(id, celular, cuentaId)
    .run();
  return id;
}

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

  it('C-GERENTE-SOLO-EN-LA-PAGINA: ni el registro ni el lugar de la cuenta invitan, sin servicio o sin Gerente', async () => {
    const m = mundo(ENV);
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('Z-SIN', 'Cabimas (pruebas)', 'VE', 'VES', 'America/Caracas', 10.4, -71.4, 10, 1)",
    ).run();
    for (const rol of ['cliente', 'repartidor', 'restaurante'] as const) {
      const cuenta = await m.cuenta(rol);
      const conZona = await m.llamar('GET', '/datos/cuentas/lugar', undefined, cuenta.token);
      expect(conZona.estado).toBe(200);
      expect(conZona.datos.invitarGerente).toBeNull();
      await enEspera(m.DB, cuenta.id, 'Ciudad Ojeda');
      const r = await m.llamar('GET', '/datos/cuentas/lugar', undefined, cuenta.token);
      // Sigue sabiendo que espera y qué ciudad es: de ahí sale el mensaje amable de las apps y la web.
      expect(r.datos).toMatchObject({
        enEspera: true,
        lugar: { ciudad: 'Ciudad Ojeda' },
        invitarGerente: null,
      });
    }
    const registro = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Mariana Rojas',
      correo: 'mariana@negocio-real.co',
      clave: 'Clave-larga-de-prueba-9',
      rol: 'cliente',
      idioma: 'es',
    });
    expect(registro.estado).toBe(201);
    expect(registro.datos).toHaveProperty('invitarGerente', null);
  });

  it('C-GERENTE-SOLO-EN-LA-PAGINA: la app vieja con el formulario abierto lee dónde se hace; no se guarda nada', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    for (const cuerpo of [CANDIDATO, {}]) {
      const r = await m.llamar('POST', '/datos/cuentas/candidato-gerente', cuerpo, cliente.token);
      expect(r.estado).toBe(410);
      // Amable y en el idioma de quien lee (aquí, inglés): dice dónde se hace, nunca un error seco.
      expect(r.datos.error).toBe('Zone Manager applications are made at divoox.com/zone-managers.');
    }
    expect(enIdiomaDePeticion(MENSAJE_POSTULACION_EN_LA_PAGINA, 'es')).toBe(
      'Las postulaciones para Gerente de Zona se hacen en divoox.com/zone-managers.',
    );
    const f = await m.DB.prepare('SELECT COUNT(*) AS n FROM postulaciones_gerente').first<{
      n: number;
    }>();
    expect(f?.n).toBe(0);
    // El único correo es el de su cuenta nueva: ni el equipo ni la persona reciben una postulación.
    expect(enviados.filter((e) => /gerente|zone manager|postulaci/i.test(e.subject))).toEqual([]);
  });

  it('lo que ya entró desde el registro sigue en la lista del superadmin, con sus filtros y sus estados', async () => {
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const id = await yaPostulado(m.DB, cliente.id);
    const admin = await m.cuenta('admin');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente?pais=venezuela&zona=ojeda',
      undefined,
      admin.token,
    );
    expect((lista.datos.postulaciones as Record<string, unknown>[])[0]).toMatchObject({
      id,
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
      `/datos/admin/postulaciones-gerente/${id}`,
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
    await yaPostulado(m.DB, a.id);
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
    await yaPostulado(m.DB, cliente.id, '+584141111111');
    await yaPostulado(m.DB, otro.id, '+584162222222');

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
    await yaPostulado(m.DB, cliente.id, '+584141111111');
    await yaPostulado(m.DB, otro.id, '+584162222222');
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
