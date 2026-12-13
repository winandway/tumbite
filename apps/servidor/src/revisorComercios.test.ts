import { afterEach, describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { usarTransporteCorreo } from './correo';
import { decidir, listaFaltan, revisarComerciosPendientes } from './revisorComercios';
import { TAREAS_RELOJ } from './rutas/operacion';

/**
 * C-COMERCIOS-REVISOR (2 dic 2026, Richard por Gerencia: «que el bot revise los comercios y si todo
 * está bien, que lo acepte… Si le falta algo, se lo pide al comercio») — todos los países.
 */
const HORARIO = { turnos: [{ dia: 1, abre: '09:00', cierra: '21:00' }] };

function escenario(extra: Record<string, unknown> = {}) {
  const correos: { to: string; subject: string; text: string }[] = [];
  usarTransporteCorreo(
    (_e, init) => {
      const c = JSON.parse(String(init.body));
      correos.push({ to: JSON.stringify(c.to), subject: c.subject, text: c.text });
      return Promise.resolve(new Response(JSON.stringify({ success: true, message_id: 'm' })));
    },
    { omitirDePrueba: false },
  );
  const m = mundo({ YAD_TOKEN: 'x'.repeat(40), ...extra });
  const estado = (id: string) =>
    m.DB.prepare('SELECT estado FROM restaurantes WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>()
      .then((r) => r?.estado);
  const revision = (id: string) =>
    m.DB.prepare('SELECT * FROM revision_comercios WHERE restaurante_id = ?')
      .bind(id)
      .first<{ resultado: string; faltan_json: string; dudas_json: string; avisos: number }>();
  /** Registra el comercio y, si se pide, le pone la foto de portada (como lo hace el panel). */
  async function registrar(token: string, conFoto = true) {
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, token);
    const id = r.datos.restaurante.id as string;
    if (conFoto)
      await m.llamar(
        'PUT',
        '/datos/mi-restaurante',
        { ...RESTAURANTE_BASE, imagen: `/media/fotos/${id}/portada.webp` },
        token,
      );
    return id;
  }
  return { m, correos, estado, revision, registrar };
}

afterEach(() => usarTransporteCorreo(null));

describe('C-COMERCIOS-REVISOR', () => {
  it('la regla: todo en orden se aprueba; lo que falta se pide; lo dudoso va a una persona', () => {
    const ok = {
      nombre: 'Sabor',
      telefono: '3055550100',
      direccion: 'Calle 1',
      lat: 1,
      lng: 1,
      imagen: 'x',
      turnos: 1,
      kyc: null,
      repetido: 0,
    };
    const op = { kycObligatorio: false, dentroDeCobertura: true };
    expect(decidir(ok, op)).toEqual({ resultado: 'aprobado', faltan: [], dudas: [] });
    expect(decidir({ ...ok, imagen: null, turnos: 0 }, op)).toEqual({
      resultado: 'falta',
      faltan: ['foto', 'horario'],
      dudas: [],
    });
    expect(decidir(ok, { ...op, dentroDeCobertura: false }).resultado).toBe('persona');
    expect(decidir({ ...ok, repetido: 1 }, op).dudas).toEqual(['telefono_repetido']);
    expect(decidir({ ...ok, nombre_repetido: 1 }, op)).toMatchObject({
      resultado: 'persona',
      dudas: ['nombre_repetido'],
    });
    // Con el documento obligatorio: sin enviar se le pide; enviado lo revisa una persona.
    expect(decidir(ok, { ...op, kycObligatorio: true }).faltan).toEqual(['documento']);
    expect(decidir({ ...ok, kyc: 'pendiente' }, { ...op, kycObligatorio: true }).dudas).toEqual([
      'documento_por_revisar',
    ]);
    expect(decidir({ ...ok, kyc: 'aprobado' }, { ...op, kycObligatorio: true }).resultado).toBe(
      'aprobado',
    );
    expect(listaFaltan(['foto', 'horario', 'punto'], 'es')).toBe(
      'la foto de portada del comercio, el horario de atención y la ubicación del local en el mapa (elige tu dirección de la lista)',
    );
  });

  it('al registrarse con lo que falta, se le pide EXACTAMENTE eso por correo, una sola vez', async () => {
    const { m, correos, estado, revision } = escenario();
    const dueno = await m.cuenta('restaurante', 'María Pérez');
    await m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(dueno.id).run();
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    expect(r.estado).toBe(201);
    const id = r.datos.restaurante.id as string;
    expect(await estado(id)).toBe('pendiente');
    expect(await revision(id)).toMatchObject({
      resultado: 'falta',
      faltan_json: JSON.stringify(['foto', 'horario']),
      avisos: 1,
    });
    const pedido = correos.filter((c) => /para aprobar/.test(c.subject));
    expect(pedido).toHaveLength(1);
    expect(pedido[0]?.text).toContain('la foto de portada del comercio y el horario de atención');
    // Guardar otra vez lo mismo no repite el mensaje.
    await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    expect(correos.filter((c) => /para aprobar/.test(c.subject))).toHaveLength(1);
  });

  it('al completar lo que faltaba, lo aprueba solo y se lo dice al dueño', async () => {
    const { m, correos, estado, revision, registrar } = escenario();
    const dueno = await m.cuenta('restaurante', 'María Pérez');
    await m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(dueno.id).run();
    const id = await registrar(dueno.token);
    expect(await revision(id)).toMatchObject({ resultado: 'falta', faltan_json: '["horario"]' });
    const h = await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, dueno.token);
    expect(h.estado).toBe(200);
    expect(h.datos.restaurante.estado).toBe('aprobado');
    expect(await estado(id)).toBe('aprobado');
    expect(correos.some((c) => /quedó aprobado/.test(c.subject))).toBe(true);
    const audit = await m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'comercio.aprobado_solo' AND objeto = ?",
    )
      .bind(`restaurante:${id}`)
      .first<{ actor_id: string }>();
    expect(audit?.actor_id).toBe('robot-revisor-comercios');
  });

  it('nunca rechaza: lo dudoso queda en revisión para una persona, con número y alarma en el panel', async () => {
    const { m, estado, revision, registrar } = escenario();
    const admin = await m.cuenta('admin');
    const a = await m.cuenta('restaurante');
    const ida = await registrar(a.token);
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, a.token);
    expect(await estado(ida)).toBe('aprobado');
    // Otro comercio con el MISMO teléfono: puede ser un duplicado, lo ve una persona.
    const b = await m.cuenta('restaurante');
    const id = await registrar(b.token);
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, b.token);
    expect(await estado(id)).toBe('pendiente');
    expect(await revision(id)).toMatchObject({
      resultado: 'persona',
      dudas_json: '["telefono_repetido"]',
    });
    const avisos = await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token);
    const menu = (avisos.datos.menu ?? avisos.datos.pendientesMenu ?? []) as {
      clave: string;
      cantidad: number;
    }[];
    expect(
      menu.find((x) => x.clave === 'restaurants')?.cantidad,
      JSON.stringify(avisos.datos),
    ).toBe(1);
    const marca = await m.llamar('GET', '/datos/admin/kyc/marca', undefined, admin.token);
    expect(marca.datos.eventos.comercio).toBeTruthy();
    const lista = await m.llamar('GET', '/datos/admin/restaurantes', undefined, admin.token);
    expect(lista.datos.restaurantes[0]).toMatchObject({
      id,
      revision: { resultado: 'persona', dudas: ['telefono_repetido'], paraPersona: true },
    });
  });

  it('C-COMERCIO-PARECE-REPETIDO: el mismo nombre en la misma ciudad (otro celular, otra forma de escribirlo) va a una persona', async () => {
    const { m, estado, revision, registrar } = escenario();
    const a = await m.cuenta('restaurante');
    const ida = await registrar(a.token);
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, a.token);
    expect(await estado(ida)).toBe('aprobado');
    // «El Gocho»: otra cuenta, otro celular, el mismo nombre escrito en mayúsculas.
    const b = await m.cuenta('restaurante');
    const otro = {
      ...RESTAURANTE_BASE,
      nombre: RESTAURANTE_BASE.nombre.toUpperCase(),
      telefono: '3055550199',
    };
    const r = await m.llamar('PUT', '/datos/mi-restaurante', otro, b.token);
    const id = r.datos.restaurante.id as string;
    await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...otro, imagen: `/media/fotos/${id}/portada.webp` },
      b.token,
    );
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, b.token);
    expect(await estado(id)).toBe('pendiente');
    expect(await revision(id)).toMatchObject({
      resultado: 'persona',
      dudas_json: '["nombre_repetido"]',
    });
    // Con otro nombre y otro celular, se aprueba solo como siempre.
    const c = await m.cuenta('restaurante');
    const distinto = { ...RESTAURANTE_BASE, nombre: 'Otro Sabor', telefono: '3055550177' };
    const rc = await m.llamar('PUT', '/datos/mi-restaurante', distinto, c.token);
    const idc = rc.datos.restaurante.id as string;
    await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...distinto, imagen: `/media/fotos/${idc}/portada.webp` },
      c.token,
    );
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, c.token);
    expect(await estado(idc)).toBe('aprobado');
  });

  it('C-PENDIENTE-UNA-FUENTE: lo que espera al comercio SÍ suma en el menú y suena; si no responde en 3 días, pasa a una persona', async () => {
    const { m } = escenario();
    const admin = await m.cuenta('admin');
    const d = await m.cuenta('restaurante');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, d.token);
    const cuenta = async () => {
      const a = await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token);
      const menu = (a.datos.menu ?? a.datos.pendientesMenu ?? []) as {
        clave: string;
        cantidad: number;
        tono: string;
      }[];
      return menu.find((x) => x.clave === 'restaurants');
    };
    // Richard (12 dic 2026): «a mí me salga que hay uno, que hay dos…». Entra en verde y suena.
    expect(await cuenta()).toMatchObject({ cantidad: 1, tono: 'trabajo' });
    const antes = await m.llamar('GET', '/datos/admin/kyc/marca', undefined, admin.token);
    expect(antes.datos.eventos.comercio).toBeTruthy();
    await m.DB.prepare(
      "UPDATE revision_comercios SET desde = datetime('now', '-4 days') WHERE restaurante_id = ?",
    )
      .bind(r.datos.restaurante.id)
      .run();
    await m.DB.prepare(
      "UPDATE restaurantes SET creado_en = datetime('now', '-4 days') WHERE id = ?",
    )
      .bind(r.datos.restaurante.id)
      .run();
    expect(await cuenta()).toMatchObject({ cantidad: 1, tono: 'urgente', urgentes: 1 });
    // El reloj lo pasa a una persona (y eso vuelve a hacer sonar la alarma del panel).
    await m.DB.prepare(
      "UPDATE revision_comercios SET revisado_en = datetime('now', '-2 hours')",
    ).run();
    await revisarComerciosPendientes({ YAD_TOKEN: 'x'.repeat(40) } as never, m.DB);
    const rev = await m.DB.prepare('SELECT resultado, dudas_json FROM revision_comercios').first();
    expect(rev).toEqual({ resultado: 'persona', dudas_json: '["sin_respuesta"]' });
    const despues = await m.llamar('GET', '/datos/admin/kyc/marca', undefined, admin.token);
    // La alarma marca el momento en que pasó a una persona.
    const paso = await m.DB.prepare('SELECT desde FROM revision_comercios').first<{
      desde: string;
    }>();
    expect(despues.datos.eventos.comercio).toBe(paso?.desde);
    // Y se queda con una persona en la vuelta siguiente (no vuelve a «falta»).
    await m.DB.prepare(
      "UPDATE revision_comercios SET revisado_en = datetime('now', '-2 hours')",
    ).run();
    await revisarComerciosPendientes({ YAD_TOKEN: 'x'.repeat(40) } as never, m.DB);
    expect(await m.DB.prepare('SELECT resultado FROM revision_comercios').first()).toEqual({
      resultado: 'persona',
    });
  });

  it('el reloj revisa cada hora a los que quedaron atrás (un comercio creado sin pasar por el revisor)', async () => {
    const { m, estado, registrar } = escenario();
    const d = await m.cuenta('restaurante');
    const id = await registrar(d.token);
    await m.DB.prepare(
      "INSERT INTO horarios_restaurante (restaurante_id, dia, abre, cierra) VALUES (?, 1, '09:00', '21:00')",
    )
      .bind(id)
      .run();
    await m.DB.prepare(
      "UPDATE revision_comercios SET revisado_en = datetime('now', '-2 hours')",
    ).run();
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'comercios_revisor')?.cada).toBe('hora');
    expect(await revisarComerciosPendientes({ YAD_TOKEN: 'x'.repeat(40) } as never, m.DB)).toBe(1);
    expect(await estado(id)).toBe('aprobado');
  });

  it('mirar no escribe: si nada cambió, la vuelta del reloj y guardar lo mismo no escriben NADA', async () => {
    const { m, registrar } = escenario();
    const d = await m.cuenta('restaurante');
    await registrar(d.token, false);
    const escrituras = async (f: () => Promise<unknown>) => {
      const antes = await m.DB.prepare(
        'SELECT (SELECT COUNT(*) FROM auditoria_admin) AS a, (SELECT group_concat(resultado || firma || revisado_en || avisos) FROM revision_comercios) AS r, (SELECT COUNT(*) FROM usuarios) AS u',
      ).first();
      await f();
      const despues = await m.DB.prepare(
        'SELECT (SELECT COUNT(*) FROM auditoria_admin) AS a, (SELECT group_concat(resultado || firma || revisado_en || avisos) FROM revision_comercios) AS r, (SELECT COUNT(*) FROM usuarios) AS u',
      ).first();
      return [antes, despues];
    };
    // Que el reloj del todo cambiaría «revisado_en» si escribiera: se la corre una hora atrás.
    await m.DB.prepare(
      "UPDATE revision_comercios SET revisado_en = datetime('now', '-2 hours')",
    ).run();
    const [a, b] = await escrituras(() =>
      revisarComerciosPendientes({ YAD_TOKEN: 'x'.repeat(40) } as never, m.DB),
    );
    expect(b).toEqual(a);
    let total = 0;
    const db = new Proxy(m.DB, {
      get(t, k) {
        const v = Reflect.get(t, k);
        if (k === 'batch')
          return async (xs: D1PreparedStatement[]) => {
            const rs = await t.batch(xs);
            for (const x of rs) total += Number(x.meta?.rows_written ?? x.meta?.changes ?? 0);
            return rs;
          };
        if (k === 'prepare')
          return (sql: string) => {
            const st = t.prepare(sql);
            return new Proxy(st, {
              get(s2, k2) {
                const v2 = Reflect.get(s2, k2);
                if (k2 === 'bind')
                  return (...xs: unknown[]) => {
                    const b2 = st.bind(...xs);
                    const run = b2.run.bind(b2);
                    return Object.assign(b2, {
                      run: async () => {
                        const r = await run();
                        total += Number(r.meta?.changes ?? 0);
                        return r;
                      },
                    });
                  };
                return typeof v2 === 'function' ? v2.bind(s2) : v2;
              },
            });
          };
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
    await revisarComerciosPendientes({ YAD_TOKEN: 'x'.repeat(40) } as never, db as D1Database);
    expect(total).toBe(0);
  });

  it('no toca a un comercio que el equipo ya decidió (pausado o no aprobado)', async () => {
    const { m, estado, registrar } = escenario();
    const admin = await m.cuenta('admin');
    const d = await m.cuenta('restaurante');
    const id = await registrar(d.token);
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${id}`,
      { estado: 'rechazado' },
      admin.token,
    );
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', HORARIO, d.token);
    expect(await estado(id)).toBe('rechazado');
  });
});
