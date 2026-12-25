import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';

/**
 * C-CAMBIAR-FOTO-PERFIL (10 dic 2026, Richard) — todos los países. El conductor toma una foto nueva;
 * queda pendiente, sigue trabajando con la vieja, y el equipo la aprueba o la rechaza viendo las dos.
 */
const png = (marca: number) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, marca]);
const txt = (t: string) => [...t].map((x) => x.charCodeAt(0));
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const webp = (marca: number) => {
  const trozo = (tipo: string, datos: number[]) => [
    ...txt(tipo),
    ...le32(datos.length),
    ...datos,
    ...(datos.length % 2 ? [0] : []),
  ];
  const cuerpo = [
    ...txt('WEBP'),
    ...trozo('VP8X', [0, 0, 0, 0, 0xc7, 0, 0, 0x95, 0, 0]),
    ...trozo('VP8 ', [1, 2, 3, 4, marca]),
  ];
  return new Uint8Array([...txt('RIFF'), ...le32(cuerpo.length), ...cuerpo]);
};
const base64 = (b: Uint8Array) => Buffer.from(b).toString('base64');

async function preparar() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const rep = await m.cuenta('repartidor', 'Rafa Repartidor');
  const subir = (ruta: string, bytes: Uint8Array, token: string, tipo = 'image/png') =>
    m.crudo(ruta, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': tipo },
      body: bytes as BodyInit,
    });
  const leer = async (ruta: string, token: string) => {
    const r = await m.crudo(ruta, { headers: { authorization: `Bearer ${token}` } });
    return { estado: r.status, bytes: new Uint8Array(await r.arrayBuffer()) };
  };
  const aprobar = async () => {
    for (const pieza of ['doc_frente', 'selfie'])
      expect((await subir(`/datos/kyc/foto/${pieza}`, png(1), rep.token)).status).toBe(201);
    await m.llamar('POST', '/datos/kyc/enviar', { docTipo: 'pasaporte' }, rep.token);
    const r = await m.llamar(
      'PATCH',
      `/datos/admin/kyc/${rep.id}`,
      { estado: 'aprobado' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(
      (await subir(`/datos/admin/kyc/${rep.id}/miniatura`, webp(1), admin.token, 'image/webp'))
        .status,
    ).toBe(201);
  };
  const pedirCambio = (marca = 2, token = rep.token) =>
    subir('/datos/kyc/foto-perfil/cambio', png(marca), token);
  const miCambio = async () =>
    (await m.llamar('GET', '/datos/kyc/foto-perfil/cambio', undefined, rep.token)).datos.cambio;
  const lista = async () =>
    (await m.llamar('GET', '/datos/admin/cambios-foto', undefined, admin.token)).datos.cambios;
  const decidir = (body: object, token = admin.token) =>
    m.llamar('POST', `/datos/admin/kyc/${rep.id}/cambio-foto`, body, token);
  const kyc = () =>
    m.DB.prepare('SELECT estado, selfie, selfie_miniatura FROM kyc WHERE usuario_id = ?')
      .bind(rep.id)
      .first<{ estado: string; selfie: string; selfie_miniatura: string }>();
  return { m, admin, rep, aprobar, pedirCambio, miCambio, lista, decidir, kyc, leer };
}

describe('C-CAMBIAR-FOTO-PERFIL · servidor', () => {
  it('sin verificación aprobada no se puede pedir el cambio', async () => {
    const p = await preparar();
    expect((await p.pedirCambio()).status).toBe(409);
  });

  it('la nueva queda pendiente y mientras tanto todo sigue con la vieja', async () => {
    const p = await preparar();
    await p.aprobar();
    const antes = await p.kyc();
    expect((await p.pedirCambio()).status).toBe(201);
    expect(await p.kyc()).toEqual(antes);
    expect((await p.leer('/datos/kyc/mi-foto', p.rep.token)).bytes).toEqual(png(1));
    expect((await p.miCambio()).estado).toBe('pendiente');
    // Una sola a la vez.
    expect((await p.pedirCambio(3)).status).toBe(409);
    const cambios = await p.lista();
    expect(cambios).toHaveLength(1);
    const ruta = (cual: string) => `/datos/admin/kyc/${p.rep.id}/cambio-foto/${cual}`;
    expect((await p.leer(ruta('anterior'), p.admin.token)).bytes).toEqual(png(1));
    expect((await p.leer(ruta('nueva'), p.admin.token)).bytes).toEqual(png(2));
    // Ni el conductor ni un cliente ven la ruta del equipo.
    expect((await p.leer(ruta('nueva'), p.rep.token)).estado).toBe(403);
  });

  it('al aprobar, la nueva y su miniatura pasan a ser la de perfil; la vieja se conserva', async () => {
    const p = await preparar();
    await p.aprobar();
    const antes = await p.kyc();
    await p.pedirCambio();
    const [c] = await p.lista();
    // Sin miniatura no se aprueba: el pasajero se quedaría sin foto.
    expect((await p.decidir({ cambioId: c.cambioId, decision: 'aprobar' })).estado).toBe(422);
    const r = await p.decidir({
      cambioId: c.cambioId,
      decision: 'aprobar',
      miniatura: base64(webp(2)),
    });
    expect(r.estado).toBe(200);
    const despues = await p.kyc();
    expect(despues?.estado).toBe('aprobado');
    expect((await p.leer('/datos/kyc/mi-foto', p.rep.token)).bytes).toEqual(png(2));
    expect((await p.leer('/datos/repartidor/perfil/foto', p.rep.token)).bytes).toEqual(webp(2));
    const fila = await p.m.DB.prepare('SELECT * FROM cambios_foto WHERE id = ?')
      .bind(c.cambioId)
      .first<Record<string, string>>();
    expect(fila?.estado).toBe('aprobada');
    expect(fila?.clave_anterior).toBe(antes?.selfie);
    expect(fila?.miniatura_anterior).toBe(antes?.selfie_miniatura);
    // El archivo viejo sigue en el almacén (evidencia).
    await p.m.DB.prepare('UPDATE kyc SET selfie = ? WHERE usuario_id = ?')
      .bind(antes?.selfie, p.rep.id)
      .run();
    expect((await p.leer('/datos/kyc/mi-foto', p.rep.token)).bytes).toEqual(png(1));
    const audit = await p.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'foto_perfil_aprobada'",
    ).first<{ n: number }>();
    expect(audit?.n).toBe(1);
    // Ya decidida: no se decide dos veces.
    expect(
      (await p.decidir({ cambioId: c.cambioId, decision: 'rechazar', motivo: 'No eres tú' }))
        .estado,
    ).toBe(409);
  });

  it('C-PEDIDO-SE-CIERRA: aprobar la foto nueva cierra la cara pedida de nuevo y levanta su pausa', async () => {
    const p = await preparar();
    await p.aprobar();
    const pedido = await p.m.llamar(
      'POST',
      `/datos/admin/conductores/${p.rep.id}/kyc/pedido`,
      { clave: 'cara', motivo: 'La cara salió oscura', bloquear: true },
      p.admin.token,
    );
    expect(pedido.estado).toBe(200);
    const cuenta = async (sql: string) =>
      Number((await p.m.DB.prepare(sql).bind(p.rep.id).first<{ n: number }>())?.n);
    const abiertos = () =>
      cuenta(
        'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
      );
    const pausas = () =>
      cuenta(
        'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
      );
    expect(await pausas()).toBe(1);
    await p.pedirCambio();
    // Pedir el cambio no cierra nada: falta que el equipo vea la foto.
    expect(await abiertos()).toBe(1);
    const [c] = await p.lista();
    const r = await p.decidir({
      cambioId: c.cambioId,
      decision: 'aprobar',
      miniatura: base64(webp(2)),
    });
    expect(r.estado).toBe(200);
    expect(await abiertos()).toBe(0);
    expect(await pausas()).toBe(0);
  });

  it('al rechazar se queda la vieja, el conductor ve el motivo y puede intentar otra', async () => {
    const p = await preparar();
    await p.aprobar();
    const antes = await p.kyc();
    await p.pedirCambio();
    const [c] = await p.lista();
    expect((await p.decidir({ cambioId: c.cambioId, decision: 'rechazar' })).estado).toBe(422);
    expect(
      (
        await p.decidir({
          cambioId: c.cambioId,
          decision: 'rechazar',
          motivo: 'Es otra persona.',
        })
      ).estado,
    ).toBe(200);
    expect(await p.kyc()).toEqual(antes);
    expect(await p.miCambio()).toMatchObject({ estado: 'rechazada', motivo: 'Es otra persona.' });
    expect(await p.lista()).toHaveLength(0);
    expect((await p.pedirCambio(3)).status).toBe(201);
  });

  it('aparece en la campana del equipo y en el número de Verificaciones; el conductor recibe aviso', async () => {
    const p = await preparar();
    await p.aprobar();
    await p.pedirCambio();
    const campana = await p.m.llamar('GET', '/datos/panel/avisos', undefined, p.admin.token);
    expect(JSON.stringify(campana.datos.campana)).toContain('"tipo":"foto"');
    expect(campana.datos.menu).toContainEqual(
      expect.objectContaining({ clave: 'verifications', cantidad: 1 }),
    );
    const [c] = await p.lista();
    await p.decidir({ cambioId: c.cambioId, decision: 'rechazar', motivo: 'Sale sin camisa.' });
    const avisos = await p.m.DB.prepare(
      'SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ?',
    )
      .bind(p.rep.id)
      .all<Record<string, string>>();
    expect(JSON.stringify(avisos.results)).toContain('Sale sin camisa.');
  });

  it('si soporte libera la foto, la solicitud pendiente se cierra sola', async () => {
    const p = await preparar();
    await p.aprobar();
    await p.pedirCambio();
    await p.m.llamar(
      'POST',
      `/datos/admin/kyc/${p.rep.id}/liberar-foto`,
      { motivo: 'La foto quedó mal' },
      p.admin.token,
    );
    expect(await p.lista()).toHaveLength(0);
  });
});
