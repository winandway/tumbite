import { describe, expect, it } from 'vitest';
import { ZONAS_FONDO_PROPIO, anotarFondoBs } from './fondoBsGerente';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { EL_VIGIA } from './pruebas/comidaVe';

/**
 * C-FONDO-PROPIO-GERENTE (23 dic 2026, orden de Richard) — Venezuela, hoy solo Valencia. Por contrato,
 * los bolívares para pagar a los conductores los pone el Gerente desde su cuenta: Divoox no le hizo
 * ningún pago y no hay captura que subir. Con el fondo en cero no podía marcar pagado ningún retiro
 * (C-CAJA-SIN-NEGATIVO) y el equipo no podía cargárselo sin captura: los conductores esperaban.
 * Comprobado en ROJO con el código de antes: la carga sin captura respondía 422 y el retiro, 409.
 */

const VALENCIA = 'VE-CAR-VALENCIA';
/** La tasa y la carga del caso: 100.000 Bs, unos 105 dólares. */
const TASA = 948.9664;
const CIEN_MIL = 10_000_000;
const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };
const NOTA = 'Lo pone de su cuenta, por contrato';

async function valencia(ciudad: Record<string, unknown> = {}) {
  const m = await mundo();
  const { results } = await m.DB.prepare('PRAGMA table_info(zonas)').all<{ name: string }>();
  const resto = results
    .map((c) => c.name)
    .filter((c) => !['id', 'nombre', 'lat', 'lng'].includes(c))
    .join(', ');
  await m.DB.prepare(
    `INSERT OR REPLACE INTO zonas (id, nombre, lat, lng, ${resto})
     SELECT ?, 'Valencia', 10.18, -68.0, ${resto} FROM zonas WHERE id = ?`,
  )
    .bind(VALENCIA, EL_VIGIA.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ?)",
  )
    .bind(TASA)
    .run();
  expect((await m.ciudad({ minimo: 100, ...ciudad }, VALENCIA)).estado).toBe(200);
  const a = await m.agente('Gerente de Ejemplo', VALENCIA);
  return { m, a };
}

let clave = 0;
const propio = (extra: Record<string, unknown> = {}) => ({
  concepto: 'fondo',
  caja: 'pagar',
  origen: 'propio',
  bolivares: CIEN_MIL,
  motivo: NOTA,
  comprobante: `PROPIO-PRUEBA${++clave}`,
  ...extra,
});
const cargar = (m: Mundo, id: string, cuerpo: unknown) =>
  m.admin('POST', `agentes/${id}/libro`, cuerpo);
const cajaDe = async (m: Mundo, id: string) => (await m.admin('GET', `agentes/${id}/caja`)).datos;
const cargarDivoox = async (m: Mundo, id: string, bolivares: number) =>
  cargar(m, id, {
    concepto: 'fondo',
    caja: 'pagar',
    bolivares,
    comprobante: `DIVOOX-${++clave}`,
    captura: await m.capturaFondo(id),
  });
const devolver = (m: Mundo, id: string, bolivares: number, comprobante: string) =>
  cargar(m, id, { concepto: 'devolucion_fondo', caja: 'pagar', bolivares, comprobante });
async function subirConstancia(m: Mundo, id: string) {
  const res = await m.e.m.crudo(`/datos/admin/agentes/${id}/captura?constancia=1`, {
    method: 'POST',
    headers: { authorization: `Bearer ${m.e.admin.token}`, 'content-type': 'image/webp' },
    body: FOTO_PRUEBA as BodyInit,
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { captura: string }).captura;
}

async function retiro(m: Mundo, usd: number, nombre = 'Carlos Rojas') {
  const c = await m.conductor(nombre, usd + 1_000, VALENCIA);
  const p = await m.e.m.llamar(
    'POST',
    '/datos/repartidor/retiro-pago-movil',
    { monto: usd, ...PM },
    c.token,
  );
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  return p.datos.retiro.id as string;
}
async function pagar(m: Mundo, a: { cookie: string }, id: string, bs: number, referencia: string) {
  const s = await m.e.m.crudo(`/datos/agent/withdrawals/${id}/proof`, {
    method: 'POST',
    headers: { cookie: a.cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.9' },
    body: FOTO_PRUEBA as BodyInit,
  });
  const { captura } = (await s.json()) as { captura: string };
  return m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
    montoCaptura: bs,
    captura,
    referencia,
  });
}

describe('C-FONDO-PROPIO-GERENTE: los bolívares los pone el Gerente de su cuenta', () => {
  it('el caso de Valencia: en cero no se paga; con 100.000 Bs propios entra directo, y 2 USD restan 1.897,93 Bs', async () => {
    const { m, a } = await valencia();
    const id = await retiro(m, 200);
    const antes = await pagar(m, a, id, 189_793, '00038901');
    expect(antes.estado).toBe(409);
    expect(antes.datos.campo).toBe('fondo');

    // 100.000 Bs son unos 105 USD: menos que la doble firma de fábrica (500 USD). Entra sin esperar.
    const r = await cargar(m, a.id, propio());
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.esperaFirma).toBeUndefined();
    expect(r.datos.fondoBs).toMatchObject({ disponible: CIEN_MIL, cargadoPropio: CIEN_MIL });

    // El pago al conductor sigue igual: sin su referencia no se marca pagado.
    const sinReferencia = await pagar(m, a, id, 189_793, '');
    expect(sinReferencia.estado).toBe(422);
    const pago = await pagar(m, a, id, 189_793, '00038901');
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({
      cargado: CIEN_MIL,
      cargadoPropio: CIEN_MIL,
      deDivoox: 0,
      pagado: 189_793,
      disponible: 9_810_207,
    });
  });

  it('el historial dice quién cargó, cuánto, de quién es el dinero y por qué no hay captura; nunca cuenta como envío de Divoox', async () => {
    const { m, a } = await valencia();
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    const caja = await cajaDe(m, a.id);
    expect(caja.fondoBs.movimientos[0]).toMatchObject({
      tipo: 'carga',
      bs: CIEN_MIL,
      propio: true,
      conCaptura: false,
      motivo: NOTA,
    });
    const admin = await m.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?')
      .bind(m.e.admin.id)
      .first<{ nombre: string }>();
    expect(caja.fondoBs.movimientos[0].autor).toBe(admin?.nombre);
    expect(caja.totales).toMatchObject({ enviado: 0, enMano: 0, enviosSinCaptura: 0 });
    // En la auditoría, con quién y de quién.
    const aud = await m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'agente.fondo_bs.fondo' AND objeto = ?",
    )
      .bind(`agente:${a.id}`)
      .first<{ actor_id: string; despues_json: string }>();
    expect(aud?.actor_id).toBe(m.e.admin.id);
    expect(JSON.parse(aud?.despues_json ?? '{}')).toMatchObject({
      origen: 'propio',
      bolivares: CIEN_MIL,
      motivo: NOTA,
    });
    // El Gerente lo ve como suyo, sin el nombre de quien lo anotó ni la nota del equipo.
    const suyo = (await m.como(a.cookie, 'GET', 'withdrawals')).datos.caja.fondoBs;
    expect(suyo).toMatchObject({ propio: true, disponible: CIEN_MIL });
    expect(suyo.movimientos[0]).toMatchObject({ propio: true, bs: CIEN_MIL });
    expect(suyo.movimientos[0]).not.toHaveProperty('autor');
    expect(suyo.movimientos[0]).not.toHaveProperty('motivo');
    expect((await m.como(a.cookie, 'GET', 'me')).datos.agente.fondoBs.propio).toBe(true);
  });

  it('la constancia privada queda en la auditoría de su carga y solo el equipo puede abrirla', async () => {
    const { m, a } = await valencia();
    const constancia = await subirConstancia(m, a.id);
    const carga = propio({ constancia, comprobante: 'propio- 000001' });
    expect((await cargar(m, a.id, carga)).estado).toBe(200);
    const repetida = await cargar(m, a.id, carga);
    expect(repetida.estado).toBe(409);
    expect(repetida.datos.campo).toBe('comprobante');
    const registro = await m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'agente.fondo_bs.fondo' AND objeto = ?",
    )
      .bind(`agente:${a.id}`)
      .first<{ despues_json: string }>();
    expect(JSON.parse(registro?.despues_json ?? '{}')).toMatchObject({
      constancia,
      comprobante: carga.comprobante,
      origen: 'propio',
    });
    expect(constancia).toMatch(/^CONST-/);
    expect(
      await m.DB.prepare('SELECT captura FROM gerente_fondo_bs WHERE agente_id = ?')
        .bind(a.id)
        .first(),
    ).toEqual({ captura: null });
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    const { fondoBs } = await cajaDe(m, a.id);
    expect(fondoBs).toMatchObject({
      disponible: 2 * CIEN_MIL,
      cargadoPropio: 2 * CIEN_MIL,
      deDivoox: 0,
    });
    const ruta = `/datos/admin/agentes/${a.id}/captura/${constancia}`;
    expect(fondoBs.movimientos.filter((p: { constancia?: string }) => p.constancia)).toMatchObject([
      { referencia: 'PROPIO-000001', propio: true, conCaptura: false, constancia: ruta },
    ]);
    const foto = await m.e.m.crudo(ruta, {
      headers: { authorization: `Bearer ${m.e.admin.token}` },
    });
    expect(foto.status).toBe(200);
    expect(foto.headers.get('cache-control')).toContain('no-store');
    expect(new Uint8Array(await foto.arrayBuffer())).toEqual(FOTO_PRUEBA);
    expect([401, 403]).toContain(
      (await m.e.m.crudo(ruta, { headers: { cookie: a.cookie } })).status,
    );
    const sinPermiso = await m.e.m.crudo(`/datos/admin/agentes/${a.id}/captura?constancia=1`, {
      method: 'POST',
      headers: { cookie: a.cookie, 'content-type': 'image/webp' },
      body: FOTO_PRUEBA as BodyInit,
    });
    expect([401, 403]).toContain(sinPermiso.status);
    for (const pantalla of ['me', 'withdrawals']) {
      const r = await m.como(a.cookie, 'GET', pantalla);
      expect(r.estado).toBe(200);
      expect(JSON.stringify(r.datos)).not.toContain(constancia);
    }
  });

  it.each([
    ['directa', 'agente.fondo_bs.fondo', 100_000, 200],
    ['con doble firma', 'agente.fondo_bs.pedir_firma', 9_489_664, 202],
  ] as const)(
    'si la auditoría falla en la carga %s, no deja un asiento ni una solicitud sin constancia',
    async (_, accion, bolivares, estado) => {
      const { m, a } = await valencia({ dobleFirmaDesde: 10_000 });
      const constancia = await subirConstancia(m, a.id);
      const carga = propio({ constancia, bolivares });
      await m.DB.prepare(
        `CREATE TRIGGER falla_constancia BEFORE INSERT ON auditoria_admin
      WHEN NEW.accion = '${accion}' BEGIN SELECT RAISE(ABORT, 'fallo simulado de auditoría'); END`,
      ).run();
      expect((await cargar(m, a.id, carga)).estado).toBe(500);
      const filas = () =>
        m.DB.prepare(
          `SELECT (SELECT COUNT(*) FROM gerente_fondo_bs WHERE agente_id = ?1) AS asientos,
              (SELECT COUNT(*) FROM agente_fondos_por_firmar WHERE agente_id = ?1) AS solicitudes,
              (SELECT COUNT(*) FROM auditoria_admin WHERE objeto = ?2 AND accion = ?3) AS auditorias`,
        )
          .bind(a.id, `agente:${a.id}`, accion)
          .first();
      expect(await filas()).toEqual({ asientos: 0, solicitudes: 0, auditorias: 0 });
      await m.DB.prepare('DROP TRIGGER falla_constancia').run();
      expect((await cargar(m, a.id, carga)).estado).toBe(estado);
      expect((await cargar(m, a.id, carga)).estado).toBe(409);
      const otra = await subirConstancia(m, a.id);
      expect((await cargar(m, a.id, { ...carga, constancia: otra })).estado).toBe(409);
      expect(await filas()).toEqual({
        asientos: estado === 200 ? 1 : 0,
        solicitudes: estado === 202 ? 1 : 0,
        auditorias: 1,
      });
      if (estado === 200) {
        expect((await cajaDe(m, a.id)).fondoBs.movimientos[0].constancia).toBe(
          `/datos/admin/agentes/${a.id}/captura/${constancia}`,
        );
      }
    },
  );

  it('si la auditoría falla al firmar, conserva la solicitud pendiente y permite reintentar', async () => {
    const { m, a } = await valencia({ dobleFirmaDesde: 10_000 });
    const constancia = await subirConstancia(m, a.id);
    const r = await cargar(m, a.id, propio({ bolivares: 9_489_664, constancia }));
    expect(r.estado).toBe(202);
    const id = r.datos.porFirmar[0].id as string;
    const otra = await m.e.m.cuenta('admin', 'Otra Persona');
    const firmar = () =>
      m.e.m.llamar(
        'POST',
        `/datos/admin/agentes/fondos/${id}/firmar`,
        { aprobar: true },
        otra.token,
      );
    await m.DB.prepare(
      `CREATE TRIGGER falla_constancia BEFORE INSERT ON auditoria_admin
      WHEN NEW.accion = 'agente.fondo.firmar' BEGIN SELECT RAISE(ABORT, 'fallo simulado de auditoría'); END`,
    ).run();
    expect((await firmar()).estado).toBe(500);
    expect((await cajaDe(m, a.id)).fondoBs.cargado).toBe(0);
    expect(
      await m.DB.prepare('SELECT estado FROM agente_fondos_por_firmar WHERE id = ?')
        .bind(id)
        .first(),
    ).toEqual({ estado: 'pendiente' });
    await m.DB.prepare('DROP TRIGGER falla_constancia').run();
    expect((await firmar()).estado).toBe(200);
    expect((await firmar()).estado).toBe(404);
    expect((await cajaDe(m, a.id)).fondoBs.movimientos).toMatchObject([
      {
        propio: true,
        bs: 9_489_664,
        constancia: `/datos/admin/agentes/${a.id}/captura/${constancia}`,
      },
    ]);
  });

  it('la constancia debe existir y corresponder a ese Gerente y a una sola carga propia', async () => {
    const { m, a } = await valencia();
    const otro = await m.agenteLegado('Otro Gerente', VALENCIA);
    const ajena = await subirConstancia(m, otro.id);
    expect((await cargar(m, a.id, propio({ constancia: ajena }))).estado).toBe(422);
    expect((await cargar(m, a.id, propio({ constancia: 'CONST-inexistente' }))).estado).toBe(422);
    expect((await cargar(m, a.id, propio({ constancia: '../otra/imagen' }))).estado).toBe(400);
    const constancia = await subirConstancia(m, a.id);
    for (const extra of [
      { caja: 'vender' },
      { concepto: 'devolucion_fondo' },
      { captura: await m.capturaFondo(a.id) },
    ]) {
      expect((await cargar(m, a.id, propio({ constancia, ...extra }))).estado).toBe(400);
    }
    const dos = await Promise.all([
      cargar(m, a.id, propio({ constancia })),
      cargar(m, a.id, propio({ constancia })),
    ]);
    expect(dos.map((r) => r.estado).sort()).toEqual([200, 409]);
    expect((await cajaDe(m, a.id)).fondoBs.disponible).toBe(CIEN_MIL);
  });

  it('la constancia y una captura bancaria no son intercambiables', async () => {
    const { m, a } = await valencia();
    const constancia = await subirConstancia(m, a.id);
    const captura = await m.capturaFondo(a.id);
    const banco = {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 100_000,
      comprobante: '000038905',
    };
    expect((await cargar(m, a.id, { ...banco, captura, constancia })).estado).toBe(400);
    expect((await cargar(m, a.id, { ...banco, captura: constancia })).estado).toBe(400);
    expect((await cargar(m, a.id, { ...banco, captura: constancia.slice(6) })).estado).toBe(422);
    expect((await cargar(m, a.id, propio({ constancia: captura }))).estado).toBe(400);
    expect((await cargar(m, a.id, propio({ constancia: `CONST-${captura}` }))).estado).toBe(422);
    const vieja = await m.admin('POST', `agentes/${a.id}/libro/libro-viejo/captura`, {
      captura: constancia,
    });
    expect(vieja.estado).toBe(400);
    expect((await cajaDe(m, a.id)).fondoBs.disponible).toBe(0);
    expect((await cargar(m, a.id, { ...banco, captura })).estado).toBe(200);
    expect((await cajaDe(m, a.id)).fondoBs.deDivoox).toBe(100_000);
  });

  it('sin elegir «propio», la captura sigue siendo obligatoria (también con una clave PROPIO- a mano)', async () => {
    const { m, a } = await valencia();
    const base = { concepto: 'fondo', caja: 'pagar', bolivares: 100_000, motivo: NOTA };
    const sin = await cargar(m, a.id, { ...base, comprobante: '000038905' });
    expect(sin.estado).toBe(422);
    expect(sin.datos.campo).toBe('captura');
    const disfrazada = await cargar(m, a.id, { ...base, comprobante: 'propio-000038905' });
    expect(disfrazada.estado).toBe(400);
    expect((await cajaDe(m, a.id)).fondoBs.cargado).toBe(0);
  });

  it('una ciudad no autorizada no lo tiene: el servidor lo rechaza y la ficha no lo ofrece', async () => {
    expect(ZONAS_FONDO_PROPIO).toEqual([VALENCIA]);
    const { m, a } = await valencia();
    expect((await m.ciudad({ pagaEn: 'VES' })).estado).toBe(200);
    const otro = await m.agente('Gerente de Otra Ciudad');
    const r = await cargar(m, otro.id, propio());
    expect(r.estado).toBe(403);
    expect((await cajaDe(m, otro.id)).fondoBs.cargado).toBe(0);
    expect((await m.admin('GET', `agentes/${otro.id}`)).datos.fondoPropio).toBeNull();
    // 500 USD de la doble firma de fábrica a 948,9664: 474.483,20 Bs por carga.
    expect((await m.admin('GET', `agentes/${a.id}`)).datos.fondoPropio).toEqual({
      tope: 47_448_320,
    });
  });

  it('solo el equipo con rol admin: ni el Gerente ni una cuenta cualquiera se lo cargan', async () => {
    const { m, a } = await valencia();
    const c = await m.conductor('Ana Pérez', 0, VALENCIA);
    const ruta = `/datos/admin/agentes/${a.id}/libro`;
    const conGalleta = await m.e.m.llamar('POST', ruta, propio(), undefined, { cookie: a.cookie });
    expect([401, 403]).toContain(conGalleta.estado);
    const conCuenta = await m.e.m.llamar('POST', ruta, propio(), c.token);
    expect([401, 403]).toContain(conCuenta.estado);
    expect((await cajaDe(m, a.id)).fondoBs.cargado).toBe(0);
  });

  it('solo en bolívares, con nota, sin captura y en la caja de pagar', async () => {
    const { m, a } = await valencia();
    expect((await cargar(m, a.id, propio({ motivo: '' }))).estado).toBe(422);
    expect((await cargar(m, a.id, propio({ bolivares: undefined, monto: 1_000 }))).estado).toBe(
      400,
    );
    expect((await cargar(m, a.id, propio({ captura: await m.capturaFondo(a.id) }))).estado).toBe(
      400,
    );
    expect((await cargar(m, a.id, propio({ concepto: 'devolucion_fondo' }))).estado).toBe(400);
    expect(
      (await cargar(m, a.id, propio({ caja: 'vender', bolivares: undefined, monto: 1_000 })))
        .estado,
    ).toBe(400);
    expect((await cajaDe(m, a.id)).fondoBs.cargado).toBe(0);
  });

  it('un doble toque (la misma clave) se anota una sola vez', async () => {
    const { m, a } = await valencia();
    const una = propio();
    const [x, y] = await Promise.all([cargar(m, a.id, una), cargar(m, a.id, una)]);
    expect([x.estado, y.estado].sort()).toEqual([200, 409]);
    expect((await cajaDe(m, a.id)).fondoBs.cargado).toBe(CIEN_MIL);
  });

  it('por encima del tope no entra; justo en el monto de la doble firma espera a otra persona y al firmarse sigue siendo propio', async () => {
    // Doble firma de la ciudad en 100 USD: 94.896,64 Bs es el tope por carga.
    const { m, a } = await valencia({ dobleFirmaDesde: 10_000 });
    expect((await cargar(m, a.id, propio({ bolivares: 9_489_665 }))).estado).toBe(422);
    const constancia = await subirConstancia(m, a.id);
    const una = propio({ bolivares: 9_489_664, constancia });
    const r = await cargar(m, a.id, una);
    expect(r.estado, JSON.stringify(r.datos)).toBe(202);
    expect(r.datos.porFirmar[0]).toMatchObject({ propio: true, bolivares: 9_489_664 });
    // Repetir el toque no pide dos firmas.
    expect((await cargar(m, a.id, una)).estado).toBe(409);
    expect((await cajaDe(m, a.id)).fondoBs.cargado).toBe(0);
    const id = r.datos.porFirmar[0].id as string;
    expect((await m.admin('POST', `agentes/fondos/${id}/firmar`, { aprobar: true })).estado).toBe(
      403,
    );
    const otra = await m.e.m.cuenta('admin', 'Otra Persona');
    const f = await m.e.m.llamar(
      'POST',
      `/datos/admin/agentes/fondos/${id}/firmar`,
      { aprobar: true },
      otra.token,
    );
    expect(f.estado, JSON.stringify(f.datos)).toBe(200);
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({
      cargado: 9_489_664,
      cargadoPropio: 9_489_664,
      movimientos: [
        {
          propio: true,
          conCaptura: false,
          constancia: `/datos/admin/agentes/${a.id}/captura/${constancia}`,
        },
      ],
    });
  });

  it('una devolución a Divoox nunca sale del fondo propio', async () => {
    const { m, a } = await valencia();
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    expect((await devolver(m, a.id, 100, 'DEV-1')).estado).toBe(409);
    // Divoox le manda 1.000 Bs con su captura: solo esos se pueden devolver.
    const deDivoox = await cargarDivoox(m, a.id, 100_000);
    expect(deDivoox.estado, JSON.stringify(deDivoox.datos)).toBe(200);
    expect(deDivoox.datos.fondoBs).toMatchObject({ deDivoox: 100_000 });
    expect((await devolver(m, a.id, 100, 'propio-DEV')).estado).toBe(400);
    expect((await devolver(m, a.id, 100_001, 'DEV-2')).estado).toBe(409);
    expect((await devolver(m, a.id, 100_000, 'DEV-3')).estado).toBe(200);
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({ deDivoox: 0, disponible: CIEN_MIL });
  });

  it('dos devoluciones simultáneas con comprobantes distintos no consumen fondo propio', async () => {
    const { m, a } = await valencia();
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    expect((await cargarDivoox(m, a.id, 100_000)).estado).toBe(200);
    // Se inician juntas en la caja para que la autenticación no serialice las dos solicitudes.
    const anotar = (comprobante: string) =>
      anotarFondoBs(m.DB, {
        concepto: 'devolucion',
        agenteId: a.id,
        autorId: m.e.admin.id,
        bolivares: 100_000,
        comprobante,
        captura: null,
        motivo: '',
      });
    const intentos = await Promise.allSettled([anotar('DEV-A'), anotar('DEV-B')]);
    expect(intentos.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(intentos.find((r) => r.status === 'rejected')?.reason).toMatchObject({
      estado: 409,
      campo: 'bolivares',
    });
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({ deDivoox: 0, disponible: CIEN_MIL });
  });

  it('un retiro pagado con fondo propio no consume una carga posterior de Divoox', async () => {
    const { m, a } = await valencia();
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    const id = await retiro(m, 200);
    expect((await pagar(m, a, id, 189_793, '00038901')).estado).toBe(200);
    // Separamos los tres instantes sin depender de la duración de la prueba.
    await m.DB.prepare(
      "UPDATE gerente_fondo_bs SET creado_en = datetime('now', '-2 minutes') WHERE agente_id = ?",
    )
      .bind(a.id)
      .run();
    await m.DB.prepare(
      "UPDATE retiros_pago_movil SET pagado_en = datetime('now', '-1 minute') WHERE id = ?",
    )
      .bind(id)
      .run();
    const r = await cargarDivoox(m, a.id, 100_000);
    expect(r.datos.fondoBs).toMatchObject({ deDivoox: 100_000, disponible: 9_910_207 });
    expect((await devolver(m, a.id, 100_001, 'DEV-1')).estado).toBe(409);
    expect((await devolver(m, a.id, 100_000, 'DEV-2')).estado).toBe(200);
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({ deDivoox: 0, disponible: 9_810_207 });
  });

  it('en el mismo segundo se gasta Divoox primero y una devolución parcial conserva el resto', async () => {
    const { m, a } = await valencia();
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    expect((await cargarDivoox(m, a.id, 200_000)).estado).toBe(200);
    const id = await retiro(m, 200);
    expect((await pagar(m, a, id, 189_793, '00038901')).estado).toBe(200);
    await m.DB.prepare(
      'UPDATE gerente_fondo_bs SET creado_en = (SELECT pagado_en FROM retiros_pago_movil WHERE id = ?) WHERE agente_id = ?',
    )
      .bind(id, a.id)
      .run();
    expect((await cajaDe(m, a.id)).fondoBs.deDivoox).toBe(10_207);
    expect((await devolver(m, a.id, 10_208, 'DEV-A')).estado).toBe(409);
    expect((await devolver(m, a.id, 5_000, 'DEV-B')).estado).toBe(200);
    const repetida = await devolver(m, a.id, 5_000, 'DEV-B');
    expect(repetida.estado).toBe(409);
    expect(repetida.datos.campo).toBe('comprobante');
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({
      deDivoox: 5_207,
      disponible: CIEN_MIL + 5_207,
    });
  });

  it('con retiros esperando, la alerta no lo llama dinero de Divoox; y si se acaba, el Gerente lee que lo pone él', async () => {
    const { m, a } = await valencia();
    const id = await retiro(m, 200);
    await m.DB.prepare(
      "UPDATE retiros_pago_movil SET creado_en = datetime('now', '-120 hours') WHERE id = ?",
    )
      .bind(id)
      .run();
    expect((await cargar(m, a.id, propio({ bolivares: 100_000 }))).estado).toBe(200);
    const alertas = (await m.admin('GET', 'agentes/caja/alertas')).datos.alertas;
    expect(alertas[0]).toMatchObject({ agenteId: a.id, propio: true, enMano: 100_000 });
    const falta = await pagar(m, a, id, 189_793, '00038901');
    expect(falta.estado).toBe(409);
    expect(falta.datos.error).toMatch(
      /cuánto agregas de tu cuenta|you’re adding from your account/,
    );
    expect(falta.datos.error).not.toMatch(/recargarte|top you up/);
  });
});

it('Operaciones puede registrar seis retiros de Valencia con una sola carga propia y la última tasa vigente', async () => {
  const { m, a } = await valencia();
  await m.DB.prepare(
    "UPDATE tasas_cambio SET fecha=date('now','-4 hours','-1 day') WHERE pais='VE' AND fuente='bcv'",
  ).run();
  const telefono = '0414-9990011';
  const nuevo = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'Operaciones de prueba',
    telefono,
    zonaId: VALENCIA,
    parteBp: 1000,
    pin: PIN_PRUEBA,
  });
  expect(nuevo.estado, JSON.stringify(nuevo.datos)).toBe(201);
  const acceso = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono });
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: acceso.datos.codigoPrueba },
    undefined,
    { cookie: m.galleta(acceso.res) },
  );
  expect(v.estado).toBe(200);
  const op = m.galleta(v.res);
  expect((await m.como(op, 'POST', 'pin', { pin: '3691' })).estado).toBe(200);
  const solicitudes = [];
  for (const monto of [100, 180, 200, 250, 300, 386]) {
    const id = await retiro(m, monto, 'Conductor de prueba');
    solicitudes.push({ id, bs: Math.round(monto * TASA), ref: String(99000000 + monto) });
  }
  const primera = solicitudes[0]!;
  const sinFondo = await pagar(m, { cookie: op }, primera.id, primera.bs, primera.ref);
  expect(sinFondo.estado, JSON.stringify(sinFondo.datos)).toBe(409);
  expect(sinFondo.datos.campo).toBe('fondo');
  const carga = propio();
  const resultado = await cargar(m, a.id, carga);
  expect(resultado.estado, JSON.stringify(resultado.datos)).toBe(200);
  expect((await cargar(m, a.id, carga)).estado).toBe(409);
  expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({
    disponible: CIEN_MIL,
    pagado: 0,
    deDivoox: 0,
  });
  const listado = await m.como(op, 'GET', 'withdrawals');
  expect(listado.estado).toBe(200);
  expect(listado.datos.caja).toBeFalsy();
  let pagado = 0;
  for (const { id, bs, ref } of solicitudes) {
    const r = await pagar(m, { cookie: op }, id, bs, ref);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    pagado += bs;
  }
  const firmas = await m.DB.prepare(
    "SELECT COUNT(*) AS n FROM operaciones_firmas WHERE operador_id=? AND tipo='retiro'",
  )
    .bind(nuevo.datos.id)
    .first<{ n: number }>();
  expect(firmas?.n).toBe(6);
  expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({
    disponible: CIEN_MIL - pagado,
    pagado,
    cargadoPropio: CIEN_MIL,
    deDivoox: 0,
  });
}, 20000);
