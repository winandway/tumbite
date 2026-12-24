import { describe, expect, it } from 'vitest';
import { ZONAS_FONDO_PROPIO } from './fondoBsGerente';
import { type Mundo, mundo } from './pruebas/agentesMundo';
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
    const una = propio({ bolivares: 9_489_664 });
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
    });
  });

  it('una devolución a Divoox nunca sale del fondo propio', async () => {
    const { m, a } = await valencia();
    const devolver = (bolivares: number, comprobante: string) =>
      cargar(m, a.id, { concepto: 'devolucion_fondo', caja: 'pagar', bolivares, comprobante });
    expect((await cargar(m, a.id, propio())).estado).toBe(200);
    expect((await devolver(100, 'DEV-1')).estado).toBe(409);
    // Divoox le manda 1.000 Bs con su captura: solo esos se pueden devolver.
    const deDivoox = await cargar(m, a.id, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 100_000,
      comprobante: '000038905',
      captura: await m.capturaFondo(a.id),
    });
    expect(deDivoox.estado, JSON.stringify(deDivoox.datos)).toBe(200);
    expect(deDivoox.datos.fondoBs).toMatchObject({ deDivoox: 100_000 });
    expect((await devolver(100_001, 'DEV-2')).estado).toBe(409);
    expect((await devolver(100_000, 'DEV-3')).estado).toBe(200);
    expect((await cajaDe(m, a.id)).fondoBs).toMatchObject({ deDivoox: 0, disponible: CIEN_MIL });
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
