import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISO_PANICO_ZONA } from '@tumbite/compartido';
import type { Env } from '../env';
import { avisarAlertasZona } from '../panicoAlertasZona';
import { mundo } from '../pruebas/agentesMundo';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { AVISO, PLANTILLAS_AVISOS, variablesDe } from '../whatsappPlantillasAvisos';

/**
 * C-PANICO-ALERTAS-ZONA (16 dic 2026, Richard por Gerencia): cada pánico de la ciudad le llega a
 * quien lo atiende (permiso panico.zona) por WhatsApp, SMS, correo y su panel, SOLO si esa persona
 * lo aceptó ella misma desde su panel. Cada aviso queda anotado en el caso.
 */
/** Inventada: el proveedor es simulado. */
const LLAVE = 'llave-de-prueba-0123456789';
afterEach(() => vi.unstubAllGlobals());
let n = 0;
async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  return { m, a };
}

async function panico(m: Awaited<ReturnType<typeof mundo>>) {
  n++;
  const cliente = `cliente-alerta-${n}`;
  await m.DB.prepare(
    "INSERT INTO usuarios (id, correo, nombre, telefono, rol, clave_hash) VALUES (?, ?, 'María Pérez', '+584140001234', 'cliente', 'x')",
  )
    .bind(cliente, `${cliente}@ejemplo.com`)
    .run();
  await m.DB.prepare(
    "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, 'buscando')",
  )
    .bind(`op-alerta-${n}`, cliente, EL_VIGIA.id)
    .run();
  await m.DB.prepare(
    "INSERT INTO emergencias_viaje (id, operacion_id, actor_id, rol) VALUES (?, ?, ?, 'pasajero')",
  )
    .bind(`alerta-${n}`, `op-alerta-${n}`, cliente)
    .run();
  return { id: `alerta-${n}`, cliente };
}

const ENV = {
  META_WHATSAPP_TOKEN: 'token-de-prueba',
  META_WHATSAPP_PHONE_ID: '123456',
  WHATSAPP_ENCENDIDO: 'si',
} as unknown as Env;

describe('C-PANICO-ALERTAS-ZONA: las alertas de pánico a quien atiende la ciudad', () => {
  it('nunca sin su consentimiento: sin permiso no puede activarlas y sin confirmar tampoco', async () => {
    const { m, a } = await escenario();
    const sin = await m.como(a.cookie, 'PUT', 'panic/alerts', { activo: true, confirmo: true });
    expect(sin.estado).toBe(403);
    await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_PANICO_ZONA,
      activo: true,
    });
    // Con el permiso pero sin activar el interruptor: el panel lo avisa y no le llega nada.
    const antes = await m.como(a.cookie, 'GET', 'panic/alerts');
    expect(antes.datos).toMatchObject({ tienePermiso: true, activo: false, zonaCubierta: false });
    const p = await panico(m);
    expect(
      await avisarAlertasZona(ENV, m.DB, {
        emergenciaId: p.id,
        zonaId: EL_VIGIA.id,
        actorId: p.cliente,
        nombre: 'María Pérez',
        rol: 'pasajero',
      }),
    ).toBeNull();
    const ninguno = await m.DB.prepare('SELECT COUNT(*) AS n FROM panico_avisos').first<{
      n: number;
    }>();
    expect(ninguno?.n).toBe(0);
    expect((await m.como(a.cookie, 'PUT', 'panic/alerts', { activo: true })).estado).toBe(400);
  });

  it('con su consentimiento le llega por cada canal y el caso dice a quién, por dónde y si salió', async () => {
    const { m, a } = await escenario();
    await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_PANICO_ZONA,
      activo: true,
    });
    const on = await m.como(a.cookie, 'PUT', 'panic/alerts', { activo: true, confirmo: true });
    expect(on.estado, JSON.stringify(on.datos)).toBe(200);
    const yo = await m.como(a.cookie, 'GET', 'panic/alerts');
    expect(yo.datos).toMatchObject({ activo: true, zonaCubierta: true });
    const p = await panico(m);
    const r = await avisarAlertasZona(ENV, m.DB, {
      emergenciaId: p.id,
      zonaId: EL_VIGIA.id,
      actorId: p.cliente,
      nombre: 'María Pérez',
      rol: 'pasajero',
    });
    const { results } = await m.DB.prepare(
      'SELECT canal, estado, motivo FROM panico_avisos WHERE emergencia_id = ? ORDER BY canal',
    )
      .bind(p.id)
      .all<{ canal: string; estado: string; motivo: string | null }>();
    expect(results.map((x) => x.canal)).toEqual(['correo', 'panel', 'sms', 'whatsapp']);
    // Cuenta solo lo que salió de verdad: la campana del panel no es un aviso.
    expect(r).toBe(results.filter((x) => x.canal !== 'panel' && x.estado === 'enviado').length);
    // Mientras Meta no apruebe la plantilla, el WhatsApp no sale (y lo dice); salen SMS y correo.
    expect(results.find((x) => x.canal === 'whatsapp')).toMatchObject({
      estado: 'omitido',
      motivo: 'plantilla_no_aprobada',
    });
    // La tarjeta del caso lo muestra (misma lectura de la lista de pánicos).
    const lista = await m.como(a.cookie, 'GET', 'panic');
    const caso = (lista.datos.casos as { id: string; avisos: string }[]).find((x) => x.id === p.id);
    expect(JSON.parse(caso?.avisos ?? '[]')).toHaveLength(4);
    // Lo apaga él mismo: el siguiente pánico ya no le llega.
    await m.como(a.cookie, 'PUT', 'panic/alerts', { activo: false });
    const p2 = await panico(m);
    expect(
      await avisarAlertasZona(ENV, m.DB, {
        emergenciaId: p2.id,
        zonaId: EL_VIGIA.id,
        actorId: p2.cliente,
        nombre: 'María Pérez',
        rol: 'pasajero',
      }),
    ).toBeNull();
  });

  it('el SMS a Venezuela lleva el enlace del caso ENTERO, en un solo SMS; si nada sale, no cuenta', async () => {
    const { m, a } = await escenario();
    await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_PANICO_ZONA,
      activo: true,
    });
    await m.como(a.cookie, 'PUT', 'panic/alerts', { activo: true, confirmo: true });
    // Un correo de prueba (.test) se da por enviado sin salir: aquí tiene que fallar de verdad.
    await m.DB.prepare(
      "UPDATE agentes SET telefono = '+584165550100', correo = 'gerente@divoox.com' WHERE id = ?",
    )
      .bind(a.id)
      .run();
    await m.DB.prepare(
      "UPDATE panico_alertas_zona SET correo = 'gerente@divoox.com' WHERE sujeto_id = ?",
    )
      .bind(a.id)
      .run();
    const salio: string[] = [];
    let caido = true;
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      if (caido) throw new Error('sin red');
      const j = JSON.parse(String(init?.body ?? 'null')) as { channel?: string; message: string };
      if (j?.channel === 'SMS') salio.push(j.message);
      return Response.json({ requestId: 'req-1', status: 'ACCEPTED' }, { status: 202 });
    });
    const env = {
      ...ENV,
      SMSMASIVO_API_KEY: LLAVE,
      SMSMASIVO_ENCENDIDO: 'si',
      YAD_TOKEN: 'yad_prueba',
    } as unknown as Env;
    const p = await panico(m);
    const id = crypto.randomUUID();
    const avisar = () =>
      avisarAlertasZona(env, m.DB, {
        emergenciaId: id,
        zonaId: EL_VIGIA.id,
        actorId: p.cliente,
        nombre: 'Maximiliano Alejandro',
        rol: 'conductor',
      });
    expect(await avisar()).toBe(0);
    caido = false;
    expect(await avisar()).toBeGreaterThan(0);
    expect(salio).toHaveLength(1);
    // El reintento puso al día las mismas filas: una por canal, no dos.
    const filas = await m.DB.prepare(
      'SELECT canal, estado FROM panico_avisos WHERE emergencia_id = ? ORDER BY canal',
    )
      .bind(id)
      .all<{ canal: string; estado: string }>();
    expect(filas.results.map((x) => x.canal)).toEqual(['correo', 'panel', 'sms', 'whatsapp']);
    expect(filas.results.find((x) => x.canal === 'sms')?.estado).toBe('enviado');
    expect(salio[0]!.length).toBeLessThanOrEqual(160);
    expect(salio[0]!.endsWith(`?vista=panico&panico=${id}`)).toBe(true);
  });

  it('la plantilla de WhatsApp es de utilidad, en los dos idiomas, sin nada sensible', () => {
    const dos = PLANTILLAS_AVISOS.filter((x) => x.nombre === AVISO.panicoZona);
    expect(dos.map((x) => x.idioma).sort()).toEqual(['en_US', 'es']);
    for (const p of dos) {
      expect(p.categoria).toBe('UTILITY');
      expect(variablesDe(p.cuerpo)).toBe(4);
      expect(p.ejemplos).toHaveLength(4);
      expect(p.boton?.url).toMatch(/\?vista=panico&panico=\{\{1\}\}$/);
      // Nada sensible: ni celular, ni ubicación, ni montos.
      expect(p.cuerpo).not.toMatch(/\+\d|lat|ubicaci|location|\$|Bs/i);
    }
  });
});
