import { afterEach, describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { datosContratoNuevo, type DatosContratoZona } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';
import { sha256 } from '../cripto';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Los contratos de
 * zona se firman en línea con un enlace único y privado. Estas pruebas fijan los candados:
 * enlace inválido = 404, una sola firma, la huella detecta un texto alterado, el panel exige sesión
 * del equipo y lo firmado no se edita ni se borra (ni por el servidor ni por la base).
 */

afterEach(() => usarTransporteCorreo(null));

/** Datos neutros de ejemplo (nunca datos reales de una persona). */
const DATOS: DatosContratoZona = {
  ...datosContratoNuevo(new Date('2026-12-06T12:00:00Z')),
  gerenteNombre: 'Gerente Ejemplo',
  ciudad: 'Ciudad Ejemplo',
  estado: 'Estado Ejemplo',
  pais: 'Venezuela',
  paisIso: 'VE',
  aporteSemanal: 100_000,
  aporteTotal: 500_000,
  regalo: 500,
  regaloClientes: 200,
  regaloMotos: 500,
  regaloAutos: 500,
};

/** Una firma dibujada de verdad: PNG con trazos (ruido), como la que manda el lienzo. */
function firmaPng(): string {
  const png = new PNG({ width: 240, height: 80 });
  for (let i = 0; i < png.data.length; i += 4) {
    const tinta = Math.random() < 0.15;
    png.data[i] = tinta ? 16 : 255;
    png.data[i + 1] = tinta ? 16 : 255;
    png.data[i + 2] = tinta ? 16 : 255;
    png.data[i + 3] = 255;
  }
  return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`;
}

const FIRMANTE = {
  nombre: 'Gerente Ejemplo',
  cedula: 'V-12345678',
  correo: 'gerente@ejemplo.com',
  celular: '+584121234567',
  acepta: true,
};

async function preparar() {
  const m = mundo({ YAD_TOKEN: 'token-de-prueba' });
  const admin = await m.cuenta('admin', 'Equipo Ejemplo');
  const r = await m.llamar(
    'POST',
    '/datos/admin/contratos',
    { plantilla: 'gerente-zona', datos: DATOS },
    admin.token,
  );
  expect(r.estado).toBe(201);
  const enlace = String(r.datos.enlace);
  const token = enlace.split('/contract/')[1] ?? '';
  return { m, admin, id: String(r.datos.contrato.id), enlace, token };
}

const fila = (m: ReturnType<typeof mundo>, id: string) =>
  m.DB.prepare('SELECT * FROM contratos WHERE id = ?').bind(id).first<Record<string, unknown>>();

async function firmar(m: ReturnType<typeof mundo>, token: string) {
  const vista = await m.llamar('GET', `/datos/contratos/${token}`);
  return m.llamar(
    'POST',
    `/datos/contratos/${token}/firmar`,
    { ...FIRMANTE, huella: vista.datos.contrato.huella, firma: firmaPng() },
    undefined,
    { 'user-agent': 'Navegador de prueba' },
  );
}

describe('C-CONTRATO-FIRMA: contratos de zona firmados en línea', () => {
  it('el enlace es privado: 32 bytes al azar en la dirección y solo su huella en la base', async () => {
    const { m, id, enlace, token } = await preparar();
    expect(enlace).toMatch(/\/es\/contract\/[A-Za-z0-9_-]{43}$/);
    const f = await fila(m, id);
    expect(f?.token_hash).toBe(await sha256(token));
    expect(JSON.stringify(f)).not.toContain(token);
  });

  it('un enlace inválido da 404 (mal formado o que no existe)', async () => {
    const { m } = await preparar();
    expect((await m.llamar('GET', '/datos/contratos/no-existe')).estado).toBe(404);
    const otro = 'A'.repeat(43);
    expect((await m.llamar('GET', `/datos/contratos/${otro}`)).estado).toBe(404);
    expect((await m.llamar('POST', `/datos/contratos/${otro}/firmar`, {})).estado).toBe(404);
    expect((await m.llamar('GET', `/datos/contratos/${otro}/pdf-a-mano`)).estado).toBe(404);
  });

  it('abrir el enlace muestra el contrato completo con el nombre y lo marca «visto» una sola vez', async () => {
    const { m, id, token } = await preparar();
    const r = await m.llamar('GET', `/datos/contratos/${token}`);
    expect(r.estado).toBe(200);
    expect(r.datos.contrato.texto).toContain('Gerente Ejemplo');
    expect(r.datos.contrato.texto).toContain('1.000 USD');
    expect(r.datos.contrato.estado).toBe('visto');
    const visto = (await fila(m, id))?.visto_en;
    expect(visto).toBeTruthy();
    await m.llamar('GET', `/datos/contratos/${token}`);
    expect((await fila(m, id))?.visto_en).toBe(visto);
  });

  it('firmar guarda fecha y hora, IP, aparato, la firma y la huella del texto mostrado', async () => {
    const { m, id, token } = await preparar();
    const r = await firmar(m, token);
    expect(r.estado).toBe(200);
    expect(r.datos.contrato.estado).toBe('firmado');
    const f = await fila(m, id);
    expect(f?.estado).toBe('firmado');
    expect(f?.firmado_en).toBeTruthy();
    expect(f?.firma_ip).toMatch(/^10\./);
    expect(f?.firma_aparato).toBe('Navegador de prueba');
    expect(f?.firma_cedula).toBe('V-12345678');
    expect(f?.huella).toBe(await sha256(String(f?.texto_final)));
    const imagen = await m.extra.BUCKET.get(String(f?.firma_imagen));
    expect(imagen).not.toBeNull();
    const pdf = await m.crudo(`/datos/contratos/${token}/pdf`, {});
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe('%PDF-');
  });

  it('firma con la empresa que designa el Gerente: nombre y RIF guardados; empresa sin RIF se rechaza', async () => {
    const { m, id, token } = await preparar();
    const vista = await m.llamar('GET', `/datos/contratos/${token}`);
    const base = { ...FIRMANTE, huella: vista.datos.contrato.huella, firma: firmaPng() };
    const sinRif = await m.llamar('POST', `/datos/contratos/${token}/firmar`, {
      ...base,
      empresa: 'Empresa Ejemplo',
    });
    expect(sinRif.estado).toBe(400);
    expect(sinRif.datos.campo).toBe('rif');
    expect((await fila(m, id))?.estado).toBe('visto');
    const r = await m.llamar('POST', `/datos/contratos/${token}/firmar`, {
      ...base,
      empresa: 'Empresa Ejemplo',
      rif: 'j-12345678-9',
    });
    expect(r.estado).toBe(200);
    const f = await fila(m, id);
    expect(f?.firma_empresa).toBe('Empresa Ejemplo');
    expect(f?.firma_rif).toBe('J-12345678-9');
    // Lo firmado no cambia: la empresa queda protegida igual que el resto de la firma.
    await expect(
      m.DB.prepare("UPDATE contratos SET firma_empresa = 'Otra' WHERE id = ?").bind(id).run(),
    ).rejects.toThrow(/contrato_firmado_no_se_edita/);
  });

  it('crea el contrato con los ejemplos de ganancia en tabla, y el PDF los pinta', async () => {
    const m = mundo({ YAD_TOKEN: 'token-de-prueba' });
    const admin = await m.cuenta('admin', 'Equipo Ejemplo');
    const ejemplos = [
      {
        nombre: 'Ciudad grande',
        motos: 1000,
        recargaMoto: 1500,
        autos: 500,
        recargaAuto: 2000,
        carreras: 20,
      },
    ];
    const r = await m.llamar(
      'POST',
      '/datos/admin/contratos',
      {
        plantilla: 'gerente-zona',
        datos: { ...DATOS, pctComision: 10, ciudadGrande: true, ejemplos },
      },
      admin.token,
    );
    expect(r.estado).toBe(201);
    const f = await fila(m, String(r.datos.contrato.id));
    expect(String(f?.texto_final)).toContain(
      '| Saldo vendido en la zona | 25.000 USD | 750.000 USD |',
    );
    const token = String(r.datos.enlace).split('/contract/')[1] ?? '';
    const pdf = await m.crudo(`/datos/contratos/${token}/pdf-a-mano`, {});
    expect(pdf.status).toBe(200);
    const malo = await m.llamar(
      'POST',
      '/datos/admin/contratos',
      {
        plantilla: 'gerente-zona',
        datos: { ...DATOS, ejemplos: [{ ...ejemplos[0], nombre: 'A | B' }] },
      },
      admin.token,
    );
    expect(malo.estado).toBe(400);
  });

  it('firmar dos veces da un error claro y no cambia nada', async () => {
    const { m, id, token } = await preparar();
    expect((await firmar(m, token)).estado).toBe(200);
    const antes = await fila(m, id);
    const otra = await m.llamar('POST', `/datos/contratos/${token}/firmar`, {
      ...FIRMANTE,
      nombre: 'Otra Persona',
      huella: antes?.huella,
      firma: firmaPng(),
    });
    expect(otra.estado).toBe(409);
    expect(otra.datos.error).toBe('This agreement is already signed. It can’t be signed again.');
    expect(await fila(m, id)).toEqual(antes);
  });

  it('si el contrato cambió después de abrirlo, la firma con la huella vieja no entra', async () => {
    const { m, admin, id, token } = await preparar();
    const vista = await m.llamar('GET', `/datos/contratos/${token}`);
    const cambio = await m.llamar(
      'PUT',
      `/datos/admin/contratos/${id}`,
      { datos: { ...DATOS, aporteSemanal: 120_000, aporteTotal: 600_000 } },
      admin.token,
    );
    expect(cambio.estado).toBe(200);
    const r = await m.llamar('POST', `/datos/contratos/${token}/firmar`, {
      ...FIRMANTE,
      huella: vista.datos.contrato.huella,
      firma: firmaPng(),
    });
    expect(r.estado).toBe(409);
    expect((await fila(m, id))?.estado).toBe('visto');
  });

  it('un texto alterado después de firmar lo detecta la huella: queda «alterado» y no se contrafirma', async () => {
    const { m, admin, id, token } = await preparar();
    expect((await firmar(m, token)).estado).toBe(200);
    // Alguien con acceso directo a la base se salta el freno y cambia el texto firmado.
    await m.DB.prepare('DROP TRIGGER IF EXISTS contratos_firmado_inmutable').run();
    await m.DB.prepare(
      "UPDATE contratos SET texto_final = replace(texto_final, '1.000 USD', '100 USD') WHERE id = ?",
    )
      .bind(id)
      .run();
    const r = await m.llamar('POST', `/datos/admin/contratos/${id}/contrafirmar`, {}, admin.token);
    expect(r.estado).toBe(409);
    expect(r.datos.codigo ?? r.datos.error).toBeTruthy();
    expect((await fila(m, id))?.estado).toBe('alterado');
    expect((await m.crudo(`/datos/contratos/${token}/pdf`, {})).status).toBe(409);
    const lista = await m.llamar('GET', '/datos/admin/contratos', undefined, admin.token);
    expect(lista.datos.contratos[0].integro).toBe(false);
  });

  it('el panel exige sesión del equipo: sin sesión 401 y con una cuenta que no es del equipo 403', async () => {
    const { m, id } = await preparar();
    const cliente = await m.cuenta('cliente', 'Cliente Ejemplo');
    const rutas: [string, string][] = [
      ['GET', '/datos/admin/contratos'],
      ['POST', '/datos/admin/contratos'],
      ['GET', `/datos/admin/contratos/${id}`],
      ['PUT', `/datos/admin/contratos/${id}`],
      ['DELETE', `/datos/admin/contratos/${id}`],
      ['POST', `/datos/admin/contratos/${id}/contrafirmar`],
      ['GET', `/datos/admin/contratos/${id}/pdf-a-mano`],
    ];
    for (const [metodo, ruta] of rutas) {
      const cuerpo = metodo === 'GET' ? undefined : {};
      expect((await m.llamar(metodo, ruta, cuerpo)).estado, `${metodo} ${ruta} sin sesión`).toBe(
        401,
      );
      expect(
        (await m.llamar(metodo, ruta, cuerpo, cliente.token)).estado,
        `${metodo} ${ruta} cliente`,
      ).toBe(403);
    }
  });

  it('un contrato firmado no se edita ni se borra (servidor y base)', async () => {
    const { m, admin, id, token } = await preparar();
    expect((await firmar(m, token)).estado).toBe(200);
    const antes = await fila(m, id);
    const editar = await m.llamar(
      'PUT',
      `/datos/admin/contratos/${id}`,
      { datos: { ...DATOS, aporteSemanal: 1 } },
      admin.token,
    );
    expect(editar.estado).toBe(409);
    expect(
      (await m.llamar('DELETE', `/datos/admin/contratos/${id}`, undefined, admin.token)).estado,
    ).toBe(409);
    await expect(
      m.DB.prepare("UPDATE contratos SET texto_final = 'otro' WHERE id = ?").bind(id).run(),
    ).rejects.toThrow(/contrato_firmado_no_se_edita/);
    await expect(m.DB.prepare('DELETE FROM contratos WHERE id = ?').bind(id).run()).rejects.toThrow(
      /contrato_firmado_no_se_borra/,
    );
    expect(await fila(m, id)).toEqual(antes);
  });

  it('se edita y se borra mientras nadie lo firmó', async () => {
    const { m, admin, id } = await preparar();
    const r = await m.llamar(
      'PUT',
      `/datos/admin/contratos/${id}`,
      { datos: { ...DATOS, regaloClientes: 300 } },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.contrato.texto).toContain('300');
    expect(
      (await m.llamar('DELETE', `/datos/admin/contratos/${id}`, undefined, admin.token)).estado,
    ).toBe(200);
    expect(await fila(m, id)).toBeNull();
  });

  it('no deja palabras prohibidas en los datos (Agente, piloto, marcas de IA)', async () => {
    const { m, admin } = await preparar();
    const r = await m.llamar(
      'POST',
      '/datos/admin/contratos',
      { plantilla: 'gerente-zona', datos: { ...DATOS, ciudad: 'Piloto Norte' } },
      admin.token,
    );
    expect(r.estado).toBe(422);
  });

  it('contrafirmar deja el PDF final y manda a las dos partes su enlace privado por correo', async () => {
    const correos: { para: string; texto: string }[] = [];
    const { m, admin, id, token } = await preparar();
    usarTransporteCorreo(async (_url, init) => {
      const c = JSON.parse(String(init.body)) as { to: { address: string }[]; text: string };
      correos.push({ para: c.to[0]?.address ?? '', texto: c.text });
      return new Response(JSON.stringify({ success: true, message_id: 'x', rebotados: [] }));
    });
    expect((await firmar(m, token)).estado).toBe(200);
    const r = await m.llamar('POST', `/datos/admin/contratos/${id}/contrafirmar`, {}, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.contrato.estado).toBe('contrafirmado');
    expect(r.datos.contrato.contrafirma.nombre).toBe('Equipo Ejemplo');
    expect(correos.map((c) => c.para)).toContain('gerente@ejemplo.com');
    expect(correos).toHaveLength(2);
    const enlace = /\/datos\/contratos\/descarga\/([A-Za-z0-9_-]{43})/.exec(
      correos[0]?.texto ?? '',
    )?.[1];
    expect(enlace).toBeTruthy();
    const pdf = await m.crudo(`/datos/contratos/descarga/${enlace}`, {});
    expect(pdf.status).toBe(200);
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe('%PDF-');
    // Contrafirmar otra vez no repite nada.
    expect(
      (await m.llamar('POST', `/datos/admin/contratos/${id}/contrafirmar`, {}, admin.token)).estado,
    ).toBe(409);
  });

  it('el PDF para firmar a mano sale antes de firmar, en horizontal', async () => {
    const { m, token } = await preparar();
    const pdf = await m.crudo(`/datos/contratos/${token}/pdf-a-mano`, {});
    expect(pdf.status).toBe(200);
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(bytes);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeGreaterThan(height);
  });

  it('el escaneo firmado a mano se sube y se descarga; sin escaneo, 404', async () => {
    const { m, admin, id } = await preparar();
    expect(
      (await m.llamar('GET', `/datos/admin/contratos/${id}/escaneo`, undefined, admin.token))
        .estado,
    ).toBe(404);
    const pdf = new Uint8Array(400).fill(37);
    const sube = await m.crudo(`/datos/admin/contratos/${id}/escaneo`, {
      method: 'POST',
      headers: { authorization: `Bearer ${admin.token}`, 'content-type': 'application/pdf' },
      body: pdf,
    });
    expect(sube.status).toBe(200);
    const baja = await m.crudo(`/datos/admin/contratos/${id}/escaneo`, {
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(baja.status).toBe(200);
    // Con el escaneo en papel ya no se edita.
    expect(
      (await m.llamar('PUT', `/datos/admin/contratos/${id}`, { datos: DATOS }, admin.token)).estado,
    ).toBe(409);
  });
});
