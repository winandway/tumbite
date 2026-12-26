import { describe, expect, it } from 'vitest';
import { PERMISO_CORREGIR_NOMBRE, PERMISO_KYC_REVISAR, permisoGerente } from '@tumbite/compartido';
import { mundo } from '../pruebas/agentesMundo';
import { TOPE_CORRECCIONES_NOMBRE_DIA } from './corregirNombre';

/**
 * C-CORREGIR-NOMBRE (26 dic 2026, Richard por Gerencia: un conductor de El Vigía se registró con una
 * letra cambiada en el apellido y nadie tenía cómo corregirlo antes de aprobarlo) — todos los países y
 * todo tipo de cuenta. El equipo de verificaciones corrige el nombre desde la ficha, con motivo; queda
 * quién lo cambió, el nombre de antes y el nuevo; la persona recibe un aviso sin palabras técnicas, y el
 * cruce «el nombre no es el del documento» se vuelve a comprobar en el mismo paso. El Gerente de Zona
 * solo con su permiso propio (nace cerrado) y solo con conductores de su ciudad.
 */
const OTRA = 'VE-CAR-VALENCIA';
const MAL = 'Rijkaard Yoshitaka Pimentwl Salcedo';
const BIEN = 'Rijkaard Yoshitaka Pimentel Salcedo';
const MOTIVO = 'Una letra cambiada: su documento dice Pimentel';

async function escenario() {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
  )
    .bind(OTRA)
    .run();
  const suyo = await m.conductor(MAL);
  const ajeno = await m.conductor('Conductor De Ejemplo Tres', 0, OTRA);
  const leer = (id: string, nombre: string) =>
    m.DB.prepare('INSERT OR REPLACE INTO datos_documento (usuario_id, nombre) VALUES (?, ?)')
      .bind(id, nombre)
      .run();
  const nombreDe = async (id: string) =>
    (
      await m.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ nombre: string }>()
    )?.nombre;
  return { m, suyo, ajeno, leer, nombreDe };
}

/** Deja su identidad aprobada por una persona del equipo (con o sin lectura del documento). */
async function aprobar(m: Awaited<ReturnType<typeof mundo>>, id: string) {
  await m.DB.prepare(
    `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_por)
     VALUES (?, 'aprobado', 'identificacion', 'kyc/doc', 'kyc/cara', datetime('now'), ?)`,
  )
    .bind(id, m.e.admin.id)
    .run();
}

describe('C-CORREGIR-NOMBRE: el equipo corrige el nombre de una cuenta desde la ficha', () => {
  it('corrige el nombre, deja quién, el de antes, el nuevo y el motivo, y avisa a la persona sin palabras técnicas', async () => {
    const { m, suyo, nombreDe } = await escenario();
    const r = await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre: BIEN, motivo: MOTIVO });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.nombre).toBe(BIEN);
    expect(await nombreDe(suyo.id)).toBe(BIEN);
    const fila = await m.DB.prepare(
      "SELECT actor_id, antes_json, despues_json FROM auditoria_admin WHERE accion = 'nombre_corregido' AND objeto = ?",
    )
      .bind(`usuario:${suyo.id}`)
      .first<{ actor_id: string; antes_json: string; despues_json: string }>();
    expect(fila?.actor_id).toBe(m.e.admin.id);
    expect(JSON.parse(fila?.antes_json ?? '{}')).toEqual({ nombre: MAL });
    expect(JSON.parse(fila?.despues_json ?? '{}')).toEqual({ nombre: BIEN, motivo: MOTIVO });
    const aviso = await m.DB.prepare(
      'SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid DESC',
    )
      .bind(suyo.id)
      .first<Record<string, string>>();
    expect(aviso?.cuerpo_es).toContain(BIEN);
    expect(aviso?.cuerpo_en).toContain(BIEN);
    const todo = Object.values(aviso ?? {}).join(' ');
    expect(todo).not.toMatch(/kyc|admin|auditor|base de datos|database|panel|sistema|system/i);
    // La ficha la cuenta: quién, cuándo, de cuál a cuál y por qué.
    const h = await m.admin('GET', `kyc/${suyo.id}/nombre`);
    expect(h.estado, JSON.stringify(h.datos)).toBe(200);
    expect(h.datos.nombre).toBe(BIEN);
    expect(h.datos.historial).toHaveLength(1);
    expect(h.datos.historial[0]).toMatchObject({ antes: MAL, despues: BIEN, motivo: MOTIVO });
    expect(h.datos.historial[0].quien).toBeTruthy();
  });

  it('pide motivo y un nombre de verdad; el mismo nombre no cuenta como corrección', async () => {
    const { m, suyo, nombreDe } = await escenario();
    const sinMotivo = await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre: BIEN });
    expect(sinMotivo.estado).toBeGreaterThanOrEqual(400);
    expect(sinMotivo.estado).toBeLessThan(500);
    for (const nombre of ['Rijkaard', 'Rijkaard 123 Pimentel', 'correo@ejemplo.com Pimentel']) {
      const r = await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre, motivo: MOTIVO });
      expect(r.estado, nombre).toBeGreaterThanOrEqual(400);
      expect(r.estado, nombre).toBeLessThan(500);
    }
    expect(
      (await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre: MAL, motivo: MOTIVO })).estado,
    ).toBe(409);
    expect(await nombreDe(suyo.id)).toBe(MAL);
    expect(
      (
        await m.DB.prepare(
          "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'nombre_corregido'",
        ).first<{ n: number }>()
      )?.n,
    ).toBe(0);
  });

  it('vale para todo tipo de cuenta (cliente y comercio), nunca para una cuenta del equipo', async () => {
    const { m, nombreDe } = await escenario();
    const cliente = await m.e.m.cuenta('cliente', 'Valentina Ejenplo Uno');
    const comercio = await m.e.m.cuenta('restaurante', 'Comercio De Ejenplo');
    for (const [c, nombre] of [
      [cliente, 'Valentina Ejemplo Uno'],
      [comercio, 'Comercio De Ejemplo'],
    ] as const) {
      const r = await m.admin('POST', `kyc/${c.id}/nombre`, { nombre, motivo: MOTIVO });
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      expect(await nombreDe(c.id)).toBe(nombre);
    }
    const r = await m.admin('POST', `kyc/${m.e.admin.id}/nombre`, {
      nombre: 'Otra Persona Cualquiera',
      motivo: MOTIVO,
    });
    expect(r.estado).toBe(404);
  });

  it('vuelve a comprobar el nombre contra el documento: antes no cuadraba, después sí', async () => {
    const { m, suyo, leer } = await escenario();
    await leer(suyo.id, 'PIMENTEL SALCEDO RIJKAARD YOSHITAKA');
    const antes = await m.admin('GET', `kyc/${suyo.id}/nombre`);
    expect(antes.estado, JSON.stringify(antes.datos)).toBe(200);
    expect(antes.datos.documento).toEqual({
      leido: 'PIMENTEL SALCEDO RIJKAARD YOSHITAKA',
      cuadra: false,
    });
    const r = await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre: BIEN, motivo: MOTIVO });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.documento).toEqual({
      leido: 'PIMENTEL SALCEDO RIJKAARD YOSHITAKA',
      cuadra: true,
    });
  });

  it('con la identidad ya aprobada, el nombre nuevo tiene que ser el de su documento', async () => {
    const { m, suyo, leer, nombreDe } = await escenario();
    await leer(suyo.id, 'PIMENTEL SALCEDO RIJKAARD YOSHITAKA');
    await m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en)
       VALUES (?, 'pendiente', 'identificacion', 'kyc/doc', 'kyc/cara', datetime('now'))`,
    )
      .bind(suyo.id)
      .run();
    await m.DB.prepare("UPDATE kyc SET estado = 'aprobado', revisado_por = ? WHERE usuario_id = ?")
      .bind(m.e.admin.id, suyo.id)
      .run();
    const otro = await m.admin('POST', `kyc/${suyo.id}/nombre`, {
      nombre: 'Persona Distinta Del Documento',
      motivo: MOTIVO,
    });
    expect(otro.estado, JSON.stringify(otro.datos)).toBe(409);
    expect(await nombreDe(suyo.id)).toBe(MAL);
    const bien = await m.admin('POST', `kyc/${suyo.id}/nombre`, {
      nombre: BIEN,
      motivo: MOTIVO,
    });
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
  });

  it('con la identidad aprobada no se le agregan palabras que su documento no trae', async () => {
    const { m, suyo, leer, nombreDe } = await escenario();
    await leer(suyo.id, 'PIMENTEL SALCEDO RIJKAARD YOSHITAKA');
    await aprobar(m, suyo.id);
    const r = await m.admin('POST', `kyc/${suyo.id}/nombre`, {
      nombre: `${BIEN} Persona Ajena`,
      motivo: MOTIVO,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(409);
    expect(await nombreDe(suyo.id)).toBe(MAL);
  });

  it('no deja corregir la misma cuenta más veces al día que el tope', async () => {
    const { m, suyo, nombreDe } = await escenario();
    const nombres = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis'].map(
      (n) => `Rijkaard Pimentel ${n}`,
    );
    for (const [i, nombre] of nombres.entries()) {
      const r = await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre, motivo: MOTIVO });
      expect(r.estado, `${i}: ${JSON.stringify(r.datos)}`).toBe(
        i < TOPE_CORRECCIONES_NOMBRE_DIA ? 200 : 429,
      );
    }
    expect(await nombreDe(suyo.id)).toBe(nombres[TOPE_CORRECCIONES_NOMBRE_DIA - 1]);
  });

  it('una cuenta suspendida no se toca', async () => {
    const { m, suyo, nombreDe } = await escenario();
    await m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(suyo.id).run();
    const r = await m.admin('POST', `kyc/${suyo.id}/nombre`, { nombre: BIEN, motivo: MOTIVO });
    expect(r.estado).toBe(404);
    expect(await nombreDe(suyo.id)).toBe(MAL);
  });
});

describe('C-CORREGIR-NOMBRE: el Gerente de Zona, solo con su permiso y solo en su ciudad', () => {
  const encender = async (
    m: Awaited<ReturnType<typeof mundo>>,
    id: string,
    permiso: string,
    activo = true,
  ) => {
    const r = await m.admin('PUT', 'permisos-gerentes', { tipo: 'gerente', id, permiso, activo });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  };

  it('el permiso está construido, depende de revisar verificaciones, no se delega y nace cerrado', async () => {
    const p = permisoGerente(PERMISO_CORREGIR_NOMBRE);
    expect(p?.construido).toBe(true);
    expect(p?.requiere).toBe(PERMISO_KYC_REVISAR);
    expect(p?.delegable).not.toBe(true);
    const { m, suyo, nombreDe } = await escenario();
    const a = await m.agente('Gerente De Ejemplo');
    // Ni sin nada, ni con solo «revisar verificaciones»: corregir nombres se enciende aparte.
    const cuerpo = { nombre: BIEN, motivo: MOTIVO };
    expect((await m.como(a.cookie, 'POST', `admin/kyc/${suyo.id}/nombre`, cuerpo)).estado).toBe(
      403,
    );
    await encender(m, a.id, PERMISO_KYC_REVISAR);
    expect((await m.como(a.cookie, 'POST', `admin/kyc/${suyo.id}/nombre`, cuerpo)).estado).toBe(
      403,
    );
    expect((await m.como(a.cookie, 'GET', `admin/kyc/${suyo.id}/nombre`)).estado).toBe(403);
    expect(await nombreDe(suyo.id)).toBe(MAL);
  });

  it('con el permiso corrige al conductor de su ciudad y queda a su nombre; otra ciudad, un comercio o un cliente, no', async () => {
    const { m, suyo, ajeno, nombreDe } = await escenario();
    const a = await m.agente('Gerente De Ejemplo');
    const comercio = await m.e.m.cuenta('restaurante', 'Comercio De Ejemplo');
    const cliente = await m.e.m.cuenta('cliente', 'Cliente De Ejemplo');
    await encender(m, a.id, PERMISO_KYC_REVISAR);
    await encender(m, a.id, PERMISO_CORREGIR_NOMBRE);
    const cuerpo = { nombre: BIEN, motivo: MOTIVO };
    for (const otra of [ajeno, comercio, cliente]) {
      const r = await m.como(a.cookie, 'POST', `admin/kyc/${otra.id}/nombre`, cuerpo);
      expect(r.estado, JSON.stringify(r.datos)).not.toBe(200);
      expect(await nombreDe(otra.id)).not.toBe(BIEN);
    }
    const r = await m.como(a.cookie, 'POST', `admin/kyc/${suyo.id}/nombre`, cuerpo);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await nombreDe(suyo.id)).toBe(BIEN);
    const fila = await m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'nombre_corregido' AND objeto = ?",
    )
      .bind(`usuario:${suyo.id}`)
      .first<{ actor_id: string }>();
    expect(fila?.actor_id).toBe(`gerencia-gz-${a.id}`);
    // Ya aprobado y sin lectura del documento: no hay contra qué comparar. Solo el equipo de Divoox.
    await aprobar(m, suyo.id);
    const aprobado = await m.como(a.cookie, 'POST', `admin/kyc/${suyo.id}/nombre`, {
      nombre: 'Persona Distinta Del Documento',
      motivo: MOTIVO,
    });
    expect(aprobado.estado, JSON.stringify(aprobado.datos)).toBe(409);
    expect(await nombreDe(suyo.id)).toBe(BIEN);
    const equipo = await m.admin('POST', `kyc/${suyo.id}/nombre`, {
      nombre: 'Rijkaard Pimentel Salcedo',
      motivo: MOTIVO,
    });
    expect(equipo.estado, JSON.stringify(equipo.datos)).toBe(200);
    // Apagarlo lo cierra otra vez.
    await encender(m, a.id, PERMISO_CORREGIR_NOMBRE, false);
    expect(
      (
        await m.como(a.cookie, 'POST', `admin/kyc/${suyo.id}/nombre`, {
          nombre: MAL,
          motivo: MOTIVO,
        })
      ).estado,
    ).toBe(403);
  });
});
