import { describe, expect, it } from 'vitest';
import { PLANTILLA_QUIEN_PAGA, cuotasDe, repartirPorMeta, resumenAportes } from './aportesGerente';
import { type Mundo, mundo } from './pruebas/agentesMundo';
import { FOTO_PRUEBA } from './pruebas/ayuda';

/**
 * C-APORTES-GERENTE (8 dic 2026, orden de Richard) — todos los países. Lo que el Gerente de Zona aporta a
 * la campaña de su zona: meta por ciudad con sus cuotas, cada aporte con su captura OBLIGATORIA, lo gastado
 * contra el aporte, «Quién paga qué» y la vista del propio Gerente (solo lo suyo).
 */
const subirCaptura = async (m: Mundo) => {
  const res = await m.e.m.crudo('/datos/admin/aportes-gerentes/captura', {
    method: 'POST',
    headers: { authorization: `Bearer ${m.e.admin.token}`, 'content-type': 'image/webp' },
    body: FOTO_PRUEBA as BodyInit,
  });
  const datos = (await res.json()) as { captura: string };
  expect(res.status, JSON.stringify(datos)).toBe(201);
  return datos.captura;
};

/** Un Gerente con las dos ciudades del contrato de José (1.000 por semana, 5.000 por ciudad). */
async function gerenteConMetas(m: Mundo, nombre = 'Gerente de Ejemplo') {
  const a = await m.agente(nombre);
  for (const ciudad of ['Valencia', 'Maracay']) {
    const r = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/metas`, {
      ciudad,
      meta: 500_000,
      cuota: 100_000,
      cadaDias: 7,
      desde: '2026-12-07',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  }
  const ficha = (await m.admin('GET', `aportes-gerentes/${a.usuarioId}`)).datos;
  return { a, ficha };
}

const APORTE = {
  fecha: '2026-12-08 16:08',
  monto: 200_000,
  medio: 'usdt',
  montoOriginal: '2.000 USDT',
  referencia: 'Billetera de destino TEST',
};

describe('C-APORTES-GERENTE: anotar un aporte', () => {
  it('sin captura no se anota; con la captura subida sí, y la captura se ve después', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m);
    const sin = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, APORTE);
    expect(sin.estado).toBe(400);
    expect(sin.datos.error).toBe('Upload the payment screenshot.');
    const inventada = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      captura: 'retiro-pm/otra-cosa',
    });
    expect(inventada.estado).toBe(422);
    const noSubida = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      captura: 'aportes-gerente/no-existe',
    });
    expect(noSubida.estado).toBe(422);
    const captura = await subirCaptura(m);
    const r = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      captura,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.aportes).toHaveLength(1);
    expect(r.datos.aportes[0]).toMatchObject({
      monto: 200_000,
      medio: 'usdt',
      montoOriginal: '2.000 USDT',
      anulado: null,
    });
    const foto = await m.e.m.crudo(
      `/datos/admin/aportes-gerentes/aporte/${r.datos.aportes[0].id}/captura`,
      { headers: { authorization: `Bearer ${m.e.admin.token}` } },
    );
    expect(foto.status).toBe(200);
    expect(foto.headers.get('content-type')).toContain('image/');
    // La misma captura no vale para dos aportes.
    expect(
      (await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, { ...APORTE, captura }))
        .estado,
    ).toBe(409);
  });

  it('cada anotación queda en la auditoría con quién la hizo', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m);
    const r = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      captura: await subirCaptura(m),
    });
    const id = r.datos.aportes[0].id as string;
    const fila = await m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'aportes_gerente_anotar' AND objeto = ?",
    )
      .bind(id)
      .first<{ actor_id: string }>();
    expect(fila?.actor_id).toBe(m.e.admin.id);
    expect(r.datos.aportes[0].anotadoPor).toBeTruthy();
  });

  it('anular no borra: sale de la cuenta, queda con su motivo y no se anula dos veces', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m);
    const r = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      captura: await subirCaptura(m),
    });
    const id = r.datos.aportes[0].id as string;
    expect(r.datos.resumen.total.aportado).toBe(200_000);
    const x = await m.admin('POST', `aportes-gerentes/aporte/${id}/anular`, {
      motivo: 'Monto equivocado',
    });
    expect(x.estado, JSON.stringify(x.datos)).toBe(200);
    expect(x.datos.resumen.total.aportado).toBe(0);
    expect(x.datos.aportes[0].anulado).toMatchObject({ motivo: 'Monto equivocado' });
    expect(
      (await m.admin('POST', `aportes-gerentes/aporte/${id}/anular`, { motivo: 'Otra vez' }))
        .estado,
    ).toBe(409);
  });
});

describe('C-APORTES-GERENTE: meta, cuotas y atraso', () => {
  it('un aporte sin ciudad se reparte según la meta; al día esta semana, atrasado la que viene', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m);
    await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      captura: await subirCaptura(m),
    });
    const hoy = await resumenAportes(m.DB, a.usuarioId, new Date('2026-12-08T22:00:00Z'));
    expect(hoy.total).toMatchObject({
      meta: 1_000_000,
      aportado: 200_000,
      falta: 800_000,
      atrasado: 0,
    });
    expect(hoy.ciudades.map((c) => [c.ciudad, c.aportado, c.atrasado])).toEqual([
      ['Valencia', 100_000, 0],
      ['Maracay', 100_000, 0],
    ]);
    expect(hoy.ciudades[0]?.proxima).toEqual({ fecha: '2026-12-14', acumulado: 200_000 });
    const semanaQueViene = await resumenAportes(
      m.DB,
      a.usuarioId,
      new Date('2026-12-15T15:00:00Z'),
    );
    expect(semanaQueViene.total.atrasado).toBe(200_000);
    expect(semanaQueViene.ciudades[0]?.cuotas.slice(0, 2)).toEqual([
      { fecha: '2026-12-07', acumulado: 100_000, cubierta: true, vencida: true },
      { fecha: '2026-12-14', acumulado: 200_000, cubierta: false, vencida: true },
    ]);
  });

  it('las cuotas llegan justo a la meta y el reparto nunca pierde un centavo', () => {
    expect(
      cuotasDe({ meta: 500_000, cuota: 100_000, cadaDias: 7, desde: '2026-12-07' }),
    ).toHaveLength(5);
    const c = cuotasDe({ meta: 250_000, cuota: 100_000, cadaDias: 7, desde: '2026-12-07' });
    expect(c.map((x) => x.acumulado)).toEqual([100_000, 200_000, 250_000]);
    expect(repartirPorMeta(100_001, [500_000, 500_000])).toEqual([50_000, 50_001]);
    expect(repartirPorMeta(100, [1, 2, 3]).reduce((s, x) => s + x, 0)).toBe(100);
  });

  it('una ciudad nueva (Maracaibo) es una fila más, sin tocar código; no se repite la ciudad', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m);
    const r = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/metas`, {
      ciudad: 'Maracaibo',
      meta: 300_000,
      cuota: 0,
      cadaDias: 7,
      desde: '2027-02-01',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.resumen.ciudades.map((c: { ciudad: string }) => c.ciudad)).toEqual([
      'Valencia',
      'Maracay',
      'Maracaibo',
    ]);
    expect(
      (
        await m.admin('POST', `aportes-gerentes/${a.usuarioId}/metas`, {
          ciudad: 'maracaibo',
          meta: 1,
          cuota: 0,
          cadaDias: 7,
          desde: '2027-02-01',
        })
      ).estado,
    ).toBe(409);
  });
});

describe('C-APORTES-GERENTE: lo gastado contra el aporte', () => {
  it('gastos con captura y regalos de campaña de su zona bajan lo disponible', async () => {
    const m = await mundo();
    const { a, ficha } = await gerenteConMetas(m);
    const valencia = ficha.resumen.ciudades[0];
    // Valencia es la zona del Gerente: los regalos de campaña entregados ahí salen del aporte.
    const zona = (
      await m.DB.prepare('SELECT zona_id FROM gerentes_zona WHERE usuario_id = ?')
        .bind(a.usuarioId)
        .first<{ zona_id: string }>()
    )?.zona_id as string;
    await m.admin('POST', `aportes-gerentes/${a.usuarioId}/metas`, {
      id: valencia.id,
      ciudad: 'Valencia',
      zonaId: zona,
      meta: 500_000,
      cuota: 100_000,
      cadaDias: 7,
      desde: '2026-12-07',
    });
    await m.DB.prepare(
      "INSERT INTO campana_regalos_dados (id, zona_id, tipo, usuario_id, monto) VALUES ('rg1', ?, 'motos', 'u-x', 500)",
    )
      .bind(zona)
      .run();
    await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      metaId: valencia.id,
      captura: await subirCaptura(m),
    });
    const sinCaptura = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/gastos`, {
      metaId: valencia.id,
      fecha: '2026-12-09',
      concepto: 'publicidad',
      descripcion: 'Anuncios en Meta',
      monto: 30_000,
    });
    expect(sinCaptura.estado).toBe(400);
    expect(sinCaptura.datos.error).toBe('Upload the expense screenshot.');
    const g = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/gastos`, {
      metaId: valencia.id,
      fecha: '2026-12-09',
      concepto: 'publicidad',
      descripcion: 'Anuncios en Meta',
      monto: 30_000,
      captura: await subirCaptura(m),
    });
    expect(g.estado, JSON.stringify(g.datos)).toBe(201);
    const v = g.datos.resumen.ciudades[0];
    expect(v).toMatchObject({
      aportado: 200_000,
      gastado: 30_000,
      regalos: 500,
      regalosPersonas: 1,
      usado: 30_500,
      disponible: 169_500,
    });
  });
});

describe('C-APORTES-GERENTE: quién paga qué', () => {
  it('se carga del contrato con un toque, sin inventar lo que no dice, y se edita', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m);
    const r = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/quien-paga/plantilla`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.quienPaga).toHaveLength(PLANTILLA_QUIEN_PAGA.length);
    const fondo = r.datos.quienPaga.find((q: { concepto: string }) =>
      q.concepto.includes('retiros'),
    );
    expect(fondo).toMatchObject({ paga: 'no_dice', detalle: 'No está en el contrato.' });
    const ropa = r.datos.quienPaga.find((q: { concepto: string }) => q.concepto.startsWith('Ropa'));
    expect(ropa).toMatchObject({ paga: 'gerente', estado: 'a_cargo_gerente' });
    expect(
      (await m.admin('POST', `aportes-gerentes/${a.usuarioId}/quien-paga/plantilla`)).estado,
    ).toBe(409);
    const e = await m.admin('POST', `aportes-gerentes/${a.usuarioId}/quien-paga`, {
      ...fondo,
      paga: 'gerente',
      estado: 'a_cargo_gerente',
    });
    expect(e.estado, JSON.stringify(e.datos)).toBe(200);
    expect(e.datos.quienPaga.find((q: { id: string }) => q.id === fondo.id)).toMatchObject({
      paga: 'gerente',
      estado: 'a_cargo_gerente',
    });
  });
});

describe('C-APORTES-GERENTE: el Gerente ve solo lo suyo', () => {
  it('ve su meta, lo aportado y lo que falta; otro Gerente no ve nada de él', async () => {
    const m = await mundo();
    const { a } = await gerenteConMetas(m, 'Gerente Uno');
    await m.admin('POST', `aportes-gerentes/${a.usuarioId}/aportes`, {
      ...APORTE,
      nota: 'Nota interna del equipo',
      captura: await subirCaptura(m),
    });
    const mio = await m.como(a.cookie, 'GET', 'contributions');
    expect(mio.estado, JSON.stringify(mio.datos)).toBe(200);
    expect(mio.datos.aportes.resumen.total).toMatchObject({
      meta: 1_000_000,
      aportado: 200_000,
      falta: 800_000,
    });
    expect(mio.datos.aportes.aportes).toHaveLength(1);
    expect(JSON.stringify(mio.datos)).not.toContain('Nota interna');
    expect(JSON.stringify(mio.datos)).not.toContain('aportes-gerente/');
    const otro = await m.agente('Gerente Dos');
    const suyo = await m.como(otro.cookie, 'GET', 'contributions');
    expect(suyo.datos.aportes).toBeNull();
  });
});
