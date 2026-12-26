import { expect } from 'vitest';
import { hashClave } from '../cripto';
import { FOTO_PRUEBA } from './ayuda';
import { nombrarGerente } from '../gerentesZona';
import { EL_VIGIA, abrirComida, escenarioVe } from './comidaVe';

/** El mundo de las pruebas del Agente Divoox (C-AGENTE-DIVOOX y el paquete E del 30 nov 2026). */
/** C-AGENTE-PIN (30 nov 2026): el PIN de los agentes de estas pruebas. */
export const PIN_PRUEBA = '2580';

export type Mundo = Awaited<ReturnType<typeof mundo>>;
const metodoConPin = (ruta: string) =>
  /^payouts\/[^/]+\/pay$|^sales$|^business-sales$|^promo\/grants$/.test(ruta);

export async function mundo() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const DB = e.m.DB;
  let n = 0;
  const conductor = async (nombre: string, ganancias = 0, zona = EL_VIGIA.id) => {
    const c = await e.m.cuenta('repartidor', nombre);
    n++;
    await DB.prepare(
      'INSERT INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, ?, ?, ?)',
    )
      .bind(c.id, EL_VIGIA.lat, EL_VIGIA.lng, zona)
      .run();
    await DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(`+5841477700${10 + n}`, `5841477700${10 + n}`, c.id)
      .run();
    if (ganancias)
      await DB.prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, ?, 'ajuste', ?)",
      )
        .bind(`mov-prueba-${c.id}`, c.id, ganancias, `prueba:${c.id}`)
        .run();
    return { ...c, telefono: `0414-77700${10 + n}` };
  };
  const admin = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, `/datos/admin/${ruta}`, cuerpo, e.admin.token);
  const ciudad = (cuerpo: Record<string, unknown> = {}, zona = EL_VIGIA.id) =>
    admin('PUT', `agentes-ciudad/${zona}`, {
      activo: true,
      pagaEn: 'USD',
      minimo: 500,
      topeConductorDia: 20_000,
      ...cuerpo,
    });
  /**
   * Crea un agente con su celular (C-AGENTE-SOLO-CELULAR), con PIN y, para las pruebas viejas de la
   * entrada por correo, también una contraseña; lo deja con la sesión abierta por su celular.
   */
  let nAgente = 0;
  const agente = async (nombre = 'Casa de Cambio Ejemplo', zonaId = EL_VIGIA.id, entrar = true) => {
    nAgente++;
    const telefono = `+5841255500${String(10 + nAgente).padStart(2, '0')}`;
    // C-UN-GERENTE-VENDE: quien vende saldo es el Gerente de Zona de esa zona, desde SU cuenta.
    const cuenta = await e.m.cuenta('cliente', nombre);
    await DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(telefono, telefono.slice(1), cuenta.id)
      .run();
    await nombrarGerente(undefined, DB, { usuarioId: cuenta.id, zonaId, actorId: e.admin.id });
    const r = await admin('POST', 'agentes/desde-cuenta', {
      usuarioId: cuenta.id,
      zonaId,
      direccion: 'Local 1',
    });
    // C-GERENTE-CON-PANEL: su panel ya nació al nombrarlo; aquí se completa dónde atiende.
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const correo = (
      await DB.prepare('SELECT correo FROM agentes WHERE id = ?')
        .bind(r.datos.agente.id)
        .first<{ correo: string }>()
    )?.correo as string;
    const clave = 'clave-de-agente-1';
    const id = r.datos.agente.id as string;
    // C-AGENTE-PIN: cada agente de estas pruebas ya creó su PIN (las pruebas del PIN, en agentesCaja.test.ts).
    await DB.prepare('UPDATE agentes SET pin_hash = ?, clave_hash = ? WHERE id = ?')
      .bind(await hashClave(`pin:${id}:${PIN_PRUEBA}`), await hashClave(clave), id)
      .run();
    return {
      id,
      correo,
      clave,
      telefono,
      usuarioId: cuenta.id,
      cookie: entrar ? await sesionCelular(telefono) : '',
    };
  };
  /**
   * Un vendedor de ANTES de C-UN-GERENTE-VENDE (como el que ya existe en producción): otro en la misma
   * ciudad, sin cuenta de Gerente detrás. Solo para probar que lo de siempre lo sigue protegiendo.
   */
  const agenteLegado = async (nombre: string, zonaId = EL_VIGIA.id) => {
    nAgente++;
    const telefono = `+5841255500${String(10 + nAgente).padStart(2, '0')}`;
    const id = `agente-legado-${nAgente}`;
    await DB.prepare(
      'INSERT INTO agentes (id, nombre, correo, telefono, zona_id, pin_hash, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        nombre,
        `${id}@ejemplo.com`,
        telefono,
        zonaId,
        await hashClave(`pin:${id}:${PIN_PRUEBA}`),
        e.admin.id,
      )
      .run();
    return { id, telefono, cookie: await sesionCelular(telefono) };
  };
  const galleta = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const verificar = async (r: Awaited<ReturnType<typeof e.m.llamar>>, pin = PIN_PRUEBA) => {
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const cookie = galleta(r.res);
    const v = await e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: r.datos.codigoPrueba, pin },
      undefined,
      { cookie },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    return galleta(v.res);
  };
  /** La entrada de siempre: celular, código y PIN. */
  const sesionCelular = async (telefono: string) =>
    verificar(await e.m.llamar('POST', '/datos/agent/login/phone', { telefono }));
  /** La entrada vieja por correo y contraseña (sigue en el servidor para las cuentas que la tienen). */
  const sesion = async (correo: string, clave: string) =>
    verificar(await e.m.llamar('POST', '/datos/agent/login', { correo, clave }));
  /** Pagar y vender llevan el PIN (C-AGENTE-PIN) salvo que la prueba mande otro. */
  const conPin = (ruta: string, cuerpo: unknown) =>
    metodoConPin(ruta) && cuerpo && typeof cuerpo === 'object' && !('pin' in cuerpo)
      ? { ...cuerpo, pin: PIN_PRUEBA }
      : cuerpo;
  /** Pagar un retiro lleva los datos que se vieron (C-RETIRO-CORREGIR-DATOS): los de ahora, salvo otros. */
  const conVistos = async (ruta: string, cuerpo: unknown) => {
    const id = /^withdrawals\/([^/]+)\/pay$/.exec(ruta)?.[1];
    if (!id || !cuerpo || typeof cuerpo !== 'object' || 'vistos' in cuerpo) return cuerpo;
    const vistos = await DB.prepare(
      'SELECT banco, cedula, telefono FROM retiros_pago_movil WHERE id = ?',
    )
      .bind(id)
      .first();
    return vistos ? { ...cuerpo, vistos } : cuerpo;
  };
  const como = async (cookie: string, metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(
      metodo,
      `/datos/agent/${ruta}`,
      await conVistos(ruta, conPin(ruta, cuerpo)),
      undefined,
      { cookie },
    );
  // C-CAJA-GERENTE: cada envío de Divoox lleva su captura; el ayudante la sube primero.
  const capturaFondo = async (id: string) => {
    const res = await e.m.crudo(`/datos/admin/agentes/${id}/captura`, {
      method: 'POST',
      headers: { authorization: `Bearer ${e.admin.token}`, 'content-type': 'image/webp' },
      body: FOTO_PRUEBA as BodyInit,
    });
    return ((await res.json().catch(() => ({}))) as { captura?: string }).captura;
  };
  const fondo = async (id: string, monto: number, comprobante = `TRF-${Math.random()}`) => {
    const captura = await capturaFondo(id);
    return admin('POST', `agentes/${id}/libro`, {
      concepto: 'fondo',
      monto,
      comprobante,
      ...(captura ? { captura } : {}),
    });
  };
  const pedir = (token: string, monto: number) =>
    e.m.llamar('POST', '/datos/repartidor/cobro-efectivo', { monto }, token);
  const mio = (token: string) =>
    e.m.llamar('GET', '/datos/repartidor/cobro-efectivo', undefined, token);
  return {
    e,
    DB,
    conductor,
    admin,
    ciudad,
    agente,
    agenteLegado,
    sesion,
    sesionCelular,
    como,
    fondo,
    capturaFondo,
    pedir,
    mio,
    galleta,
  };
}

export async function listoParaPagar(m: Mundo, ganancias = 2_550, monto = 2_000) {
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente();
  const c = await m.conductor('Carlos Rojas', ganancias);
  const p = await m.pedir(c.token, monto);
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  return { a, c, cobro: p.datos.cobro as { id: string; codigo: string; monto: number } };
}
