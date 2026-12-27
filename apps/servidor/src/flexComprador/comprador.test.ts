import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { B, empresa, llamar, rutaEnCurso } from '../pruebas/flex';
import { avisarEtapasComprador } from './avisosEtapas';

/**
 * C-FLEX-COMPRADOR (21 dic 2026, orden de Richard): el comprador de un paquete de Flex lo ve en la
 * app Divoox de punta a punta (línea de tiempo, fotos, mapa) y se escribe y se llama con su
 * conductor sin ver números, solo mientras el paquete va en camino.
 */
const C = `${B}/comprador`;
/** Valores de mentira (no son de ninguna cuenta). */
const LLAVE_DE_MENTIRA = 'APIprueba123';
const LIVEKIT = {
  LIVEKIT_URL: 'wss://divoox-prueba.livekit.cloud',
  LIVEKIT_API_KEY: LLAVE_DE_MENTIRA,
  LIVEKIT_API_SECRET: 'x'.repeat(32),
};
type M = ReturnType<typeof mundo>;

type Push = { to: string; title: string; body: string; data: Record<string, string> };
function simularExpo() {
  const avisos: Push[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const cuerpo = JSON.parse(String(init?.body)) as Push | Push[];
      avisos.push(...(Array.isArray(cuerpo) ? cuerpo : [cuerpo]));
      return new Response(JSON.stringify({ data: [{ status: 'ok', id: 't-1' }] }));
    }
    return new Response('{}');
  });
  return avisos;
}
afterEach(() => vi.unstubAllGlobals());

async function conCelular(m: M, id: string, tel: string, verificado: boolean) {
  await m.DB.prepare(
    `UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_verificado_en = ${verificado ? "datetime('now')" : 'NULL'} WHERE id = ?`,
  )
    .bind(tel, id)
    .run();
}

async function envioPara(m: M, telefono: string) {
  const e = await empresa(m);
  const r = await llamar(
    m,
    'POST',
    `${B}/empresas/${e.id}/envios`,
    {
      centroId: e.centroId,
      destinatarioNombre: 'Quien Compra',
      destinatarioTelefono: telefono,
      direccion: '10 Main St, Novi',
      lat: 42.48,
      lng: -83.47,
      paquetes: [{ descripcion: 'Audífonos' }],
    },
    e.dueno.token,
  );
  expect(r.estado).toBe(201);
  return {
    e,
    envioId: r.datos.envio.id as string,
    paqueteId: r.datos.envio.paquetes[0].id as string,
    codigo: r.datos.envio.paquetes[0].codigoSeguimiento as string,
  };
}

let n = 0;
async function evento(m: M, paqueteId: string, tipo: string, meta: unknown = null) {
  const p = await m.DB.prepare('SELECT empresa_id FROM paquetes WHERE id = ?')
    .bind(paqueteId)
    .first<{ empresa_id: string }>();
  await m.DB.prepare(
    `INSERT INTO paquete_eventos (paquete_id, empresa_id, tipo, actor_tipo, idempotencia, metadatos_json)
     VALUES (?, ?, ?, 'sistema', ?, ?)`,
  )
    .bind(paqueteId, p!.empresa_id, tipo, `prueba:${tipo}:${n++}`, JSON.stringify(meta))
    .run();
}

/** Una ruta en la calle con el comprador de la primera parada vinculado a su cuenta. */
async function rutaConComprador(m: M) {
  const r = await rutaEnCurso(m, 2);
  const cli = await m.cuenta('cliente', 'Rosa Compra');
  const envioId = r.paradas[0].envioId as string;
  await m.DB.prepare('UPDATE envios SET destinatario_usuario_id = ? WHERE id = ?')
    .bind(cli.id, envioId)
    .run();
  await m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(cli.id).run();
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app) VALUES ('ExponentPushToken[rosa]', ?, 'android', 1, 'cliente')",
  )
    .bind(cli.id)
    .run();
  const paradaId = r.paradas[0].id as string;
  return { ...r, cli, envioId, paradaId };
}

describe('el paquete aparece solo en la cuenta del comprador', () => {
  it('con el celular confirmado por código aparece; sin confirmar, no', async () => {
    const m = mundo();
    const confirmado = await m.cuenta('cliente', 'Ana Confirmada');
    await conCelular(m, confirmado.id, '+13135550144', true);
    const { envioId } = await envioPara(m, '(313) 555-0144');
    const r = await llamar(m, 'GET', `${C}/resumen`, undefined, confirmado.token);
    expect(r.estado).toBe(200);
    expect(r.datos.paquetes.map((p: any) => p.envioId)).toEqual([envioId]);

    const m2 = mundo();
    const sinCodigo = await m2.cuenta('cliente', 'Beto Sin Codigo');
    await conCelular(m2, sinCodigo.id, '+13135550155', false);
    await envioPara(m2, '(313) 555-0155');
    const r2 = await llamar(m2, 'GET', `${C}/resumen`, undefined, sinCodigo.token);
    expect(r2.datos.paquetes).toEqual([]);
  });

  it('si dos cuentas comparten el número, no se adivina', async () => {
    const m = mundo();
    const a = await m.cuenta('cliente', 'Uno Prueba');
    const b = await m.cuenta('cliente', 'Dos Prueba');
    await conCelular(m, a.id, '+13135550166', true);
    await conCelular(m, b.id, '+13135550166', true);
    await envioPara(m, '(313) 555-0166');
    expect((await llamar(m, 'GET', `${C}/resumen`, undefined, a.token)).datos.paquetes).toEqual([]);
  });
});

describe('la ficha del paquete', () => {
  it('muestra la línea de tiempo de China a la puerta y nadie más la ve', async () => {
    const m = mundo();
    const cli = await m.cuenta('cliente', 'Rosa Compra');
    await conCelular(m, cli.id, '+13135550177', true);
    const { envioId, paqueteId, codigo } = await envioPara(m, '(313) 555-0177');
    await evento(m, paqueteId, 'origen_recibido', { ciudad: 'Guangzhou' });
    await evento(m, paqueteId, 'manifiesto_salida');
    // Contrato con Somos China: una etapa trae {ciudad?, nota?}.
    await evento(m, paqueteId, 'aduana_entrada', { nota: 'Revisión de rutina' });
    await llamar(m, 'GET', `${C}/resumen`, undefined, cli.token);
    const r = await llamar(m, 'GET', `${C}/envios/${envioId}`, undefined, cli.token);
    expect(r.estado).toBe(200);
    const f = r.datos.paquete;
    expect(f.codigo).toBe(codigo);
    expect(f.descripcion).toBe('Audífonos');
    expect(f.linea.internacional).toBe(true);
    expect(f.titulo).toBe('En aduana');
    expect(f.linea.pasos.map((p: any) => `${p.etapa}:${p.estado}`)).toEqual([
      'registrado:hecha',
      'origen:hecha',
      'internacional:hecha',
      'aduana:actual',
      'pais:pendiente',
      'centro:pendiente',
      'ruta:pendiente',
      'siguiente:pendiente',
      'entregado:pendiente',
    ]);
    expect(f.linea.pasos[1].detalle).toBe('Guangzhou');
    expect(f.linea.pasos[3].detalle).toBe('Revisión de rutina');
    // Sin ruta todavía: ni conductor ni chat.
    expect(f.conductor).toBeNull();
    expect(f.contacto.abierto).toBe(false);

    const otro = await m.cuenta('cliente', 'Curioso Prueba');
    expect((await llamar(m, 'GET', `${C}/envios/${envioId}`, undefined, otro.token)).estado).toBe(
      404,
    );
    // Con el número, quien no es el dueño ve solo la línea pública: sin dirección ni nombres.
    const pub = await llamar(m, 'GET', `${C}/codigo/${codigo}`, undefined, otro.token);
    expect(pub.datos.envioId).toBeNull();
    expect(pub.datos.publico.linea.pasos.length).toBeGreaterThan(3);
    expect(JSON.stringify(pub.datos)).not.toContain('Main St');
    expect(JSON.stringify(pub.datos)).not.toContain('Quien Compra');
    // Al dueño el número lo lleva a su envío.
    expect(
      (await llamar(m, 'GET', `${C}/codigo/${codigo}`, undefined, cli.token)).datos.envioId,
    ).toBe(envioId);
  });

  it('la foto del producto la ve solo el comprador, privada y sin caché', async () => {
    const m = mundo();
    const cli = await m.cuenta('cliente', 'Rosa Compra');
    await conCelular(m, cli.id, '+13135550188', true);
    const { envioId, paqueteId } = await envioPara(m, '(313) 555-0188');
    await (m.extra.BUCKET as R2Bucket).put('flex/prueba/producto.webp', new Uint8Array([1, 2, 3]), {
      httpMetadata: { contentType: 'image/webp' },
    });
    await evento(m, paqueteId, 'foto_producto', { clave: 'flex/prueba/producto.webp' });
    await llamar(m, 'GET', `${C}/resumen`, undefined, cli.token);
    const f = await llamar(m, 'GET', `${C}/envios/${envioId}`, undefined, cli.token);
    expect(f.datos.paquete.fotoProducto).toBe(true);
    const foto = await m.crudo(`${C}/envios/${envioId}/foto/producto`, {
      headers: { authorization: `Bearer ${cli.token}` },
    });
    expect(foto.status).toBe(200);
    expect(foto.headers.get('cache-control')).toBe('private, no-store');
    const otro = await m.cuenta('cliente', 'Curioso Prueba');
    expect(
      (
        await m.crudo(`${C}/envios/${envioId}/foto/producto`, {
          headers: { authorization: `Bearer ${otro.token}` },
        })
      ).status,
    ).toBe(404);
  });

  it('con la ruta en la calle muestra al conductor, su vehículo y el mapa cuando está cerca', async () => {
    const m = mundo();
    const r = await rutaConComprador(m);
    await llamar(m, 'POST', `${r.C}/ubicacion`, { lat: 25.75, lng: -80.19 }, r.cond.token);
    const f = (await llamar(m, 'GET', `${C}/envios/${r.envioId}`, undefined, r.cli.token)).datos
      .paquete;
    expect(f.conductor.nombre).toBe('Conductor');
    expect(f.paradasAntes).toBe(0);
    expect(f.titulo).toBe('Eres la próxima parada');
    expect(f.conductor.ubicacion).toEqual(expect.objectContaining({ lat: 25.75, lng: -80.19 }));
    expect(f.contacto.abierto).toBe(true);
    // Sin la cuenta de LiveKit no hay «Llamar por la app» (el chat sí).
    expect(f.contacto.llamada.disponible).toBe(false);
  });
});

describe('chat y llamada entre el comprador y su conductor', () => {
  it('se escriben sin números y el conductor ve cuántos mensajes nuevos tiene', async () => {
    const avisos = simularExpo();
    const m = mundo();
    const r = await rutaConComprador(m);
    const P = `${C}/conductor/paradas/${r.paradaId}`;
    const E = `${C}/envios/${r.envioId}`;
    expect(
      (
        await llamar(
          m,
          'POST',
          `${E}/mensajes`,
          { texto: 'Hola, mi número es 0414 555 1234' },
          r.cli.token,
        )
      ).estado,
    ).toBe(200);
    const lista = await llamar(m, 'GET', `${P}/mensajes`, undefined, r.cond.token);
    expect(lista.datos.abierto).toBe(true);
    expect(lista.datos.mensajes).toHaveLength(1);
    expect(lista.datos.mensajes[0].texto).not.toContain('555');
    expect(lista.datos.mensajes[0].nombre).toBe('Rosa');
    const contacto = await llamar(m, 'GET', `${C}/conductor/contacto`, undefined, r.cond.token);
    expect(contacto.datos.paradas[r.paradaId].noLeidos).toBe(1);
    // La otra parada no tiene comprador con la app: no sale.
    expect(Object.keys(contacto.datos.paradas)).toEqual([r.paradaId]);
    await llamar(m, 'POST', `${P}/mensajes/visto`, {}, r.cond.token);
    expect(
      (await llamar(m, 'GET', `${C}/conductor/contacto`, undefined, r.cond.token)).datos.paradas[
        r.paradaId
      ].noLeidos,
    ).toBe(0);
    // El conductor contesta y al comprador le llega el aviso que abre su paquete.
    await llamar(m, 'POST', `${P}/mensajes`, { texto: 'Voy en 10 minutos' }, r.cond.token);
    expect(
      avisos.some((a) => a.data?.tipo === 'flex_paquete' && a.data.envioId === r.envioId),
    ).toBe(true);
    const ficha = await llamar(m, 'GET', E, undefined, r.cli.token);
    expect(ficha.datos.paquete.contacto.noLeidos).toBe(1);
  });

  it('nadie más entra al chat y se cierra al entregarse', async () => {
    const m = mundo();
    const r = await rutaConComprador(m);
    const otro = await m.cuenta('repartidor', 'Otro Conductor');
    expect(
      (
        await llamar(
          m,
          'GET',
          `${C}/conductor/paradas/${r.paradaId}/mensajes`,
          undefined,
          otro.token,
        )
      ).estado,
    ).toBe(404);
    const curioso = await m.cuenta('cliente', 'Curioso Prueba');
    expect(
      (
        await llamar(
          m,
          'POST',
          `${C}/envios/${r.envioId}/mensajes`,
          { texto: 'hola' },
          curioso.token,
        )
      ).estado,
    ).toBe(404);
    await m.DB.prepare("UPDATE ruta_paradas SET estado = 'entregada' WHERE id = ?")
      .bind(r.paradaId)
      .run();
    const cerrado = await llamar(
      m,
      'POST',
      `${C}/envios/${r.envioId}/mensajes`,
      { texto: 'hola' },
      r.cli.token,
    );
    expect(cerrado.estado).toBe(409);
  });

  it('C-FLEX-NUMERO-VERAZ: al comprador no se le dice «nadie ve tu número»: el conductor ve el de quien recibe', async () => {
    const m = mundo(LIVEKIT);
    const r = await rutaConComprador(m);
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('llamada_app_paises', 'VE,US')",
    ).run();
    const tel = await m.DB.prepare('SELECT destinatario_telefono AS t FROM envios WHERE id = ?')
      .bind(r.envioId)
      .first<{ t: string | null }>();
    expect(tel?.t).toBeTruthy();
    // En la ruta en curso, Driver recibe el teléfono de quien recibe (rutasComun, para la entrega).
    const f = (await llamar(m, 'GET', `${C}/envios/${r.envioId}`, undefined, r.cli.token)).datos
      .paquete;
    expect(f.contacto.llamada.disponible).toBe(true);
    expect(f.contacto.llamada.numerosVisibles).toBe(true);
    expect(f.contacto.llamada.telefonoOtro).toBeNull();
    // El conductor sí puede leer «nadie ve tu número»: el comprador nunca ve el del conductor.
    const c = await llamar(m, 'GET', `${C}/conductor/contacto`, undefined, r.cond.token);
    expect(c.datos.paradas[r.paradaId].llamada.numerosVisibles).toBe(false);
    // Sin teléfono de quien recibe, el conductor no ve ninguno: vuelve a ser cierto para los dos.
    await m.DB.prepare("UPDATE envios SET destinatario_telefono = '' WHERE id = ?")
      .bind(r.envioId)
      .run();
    const g = (await llamar(m, 'GET', `${C}/envios/${r.envioId}`, undefined, r.cli.token)).datos
      .paquete;
    expect(g.contacto.llamada.numerosVisibles).toBe(false);
  });

  it('C-LLAMADA-SUENA: si el comprador cuelga antes, el teléfono del conductor deja de timbrar', async () => {
    const avisos = simularExpo() as unknown as Record<string, unknown>[];
    const m = mundo(LIVEKIT);
    const r = await rutaConComprador(m);
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('llamada_app_paises', 'VE,US')",
    ).run();
    await m.DB.prepare(
      `INSERT INTO dispositivos (token, usuario_id, plataforma, app, capacidades)
       VALUES ('ExponentPushToken[flex-suena]', ?, 'android', 'repartidor', 'canal-llamada,canal-llamada-perdida')`,
    )
      .bind(r.cond.id)
      .run();
    const E = `${C}/envios/${r.envioId}/llamada-app`;
    const { id } = (await llamar(m, 'POST', E, {}, r.cli.token)).datos.llamada;
    await llamar(m, 'POST', `${E}/${id}/terminar`, {}, r.cli.token);
    const suyos = avisos.filter((a) => a.to === 'ExponentPushToken[flex-suena]');
    expect(suyos.map((a) => [a.channelId, a.tag])).toEqual([
      ['llamada', `llamada-${id}`],
      ['llamada_perdida', `llamada-${id}`],
    ]);
  });

  it('la llamada por la app suena en Driver, se contesta y termina, sin números', async () => {
    simularExpo();
    const m = mundo(LIVEKIT);
    const r = await rutaConComprador(m);
    // La llamada por la app se enciende por país en Configuración (la empresa de prueba es de EE. UU.).
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('llamada_app_paises', 'VE,US')",
    ).run();
    const E = `${C}/envios/${r.envioId}`;
    const P = `${C}/conductor/paradas/${r.paradaId}`;
    const sale = await llamar(m, 'POST', `${E}/llamada-app`, {}, r.cli.token);
    expect(sale.estado).toBe(200);
    expect(sale.datos.llamada.estado).toBe('llamando');
    expect(sale.datos.llamada.sala).toContain(r.envioId);
    const c = await llamar(m, 'GET', `${C}/conductor/contacto`, undefined, r.cond.token);
    const ll = c.datos.paradas[r.paradaId].llamada;
    expect(ll.disponible).toBe(true);
    expect(ll.entrante).toEqual({ id: sale.datos.llamada.id, de: 'cliente' });
    expect(ll.telefonoOtro).toBeNull();
    const contesta = await llamar(
      m,
      'POST',
      `${P}/llamada-app/${sale.datos.llamada.id}/contestar`,
      {},
      r.cond.token,
    );
    expect(contesta.datos.llamada.estado).toBe('en_curso');
    // Quien llamó no puede «contestarse» a sí mismo.
    expect(
      (
        await llamar(
          m,
          'POST',
          `${E}/llamada-app/${sale.datos.llamada.id}/contestar`,
          {},
          r.cli.token,
        )
      ).estado,
    ).toBe(404);
    const fin = await llamar(
      m,
      'POST',
      `${E}/llamada-app/${sale.datos.llamada.id}/terminar`,
      {},
      r.cli.token,
    );
    expect(fin.datos.estado).toBe('terminada');
    // Sin números de teléfono. Los identificadores al azar (como «0f68e6f3-…») se quitan antes de
    // mirar: uno con «555» por suerte ponía la prueba en rojo sin ningún fallo.
    const sinIds = JSON.stringify(c.datos).replace(/[0-9a-f-]{20,}/gi, '');
    expect(sinIds).not.toMatch(/\+1|555/);
  });
});

describe('aviso al celular en cada etapa de antes de la ruta', () => {
  it('una vez por etapa, sin repetir y sin avisar la historia vieja', async () => {
    const avisos = simularExpo();
    const m = mundo();
    const cli = await m.cuenta('cliente', 'Rosa Compra');
    await conCelular(m, cli.id, '+13135550199', true);
    const { paqueteId } = await envioPara(m, '(313) 555-0199');
    await evento(m, paqueteId, 'origen_recibido');
    await llamar(m, 'GET', `${C}/resumen`, undefined, cli.token);
    await m.DB.prepare(
      "INSERT INTO dispositivos (usuario_id, token, plataforma, activo, app) VALUES (?, 'ExponentPushToken[prueba]', 'android', 1, 'cliente')",
    )
      .bind(cli.id)
      .run()
      .catch(() => undefined);
    // La primera vuelta solo guarda dónde está: lo de antes no se avisa.
    expect((await avisarEtapasComprador({ DB: m.DB, ...m.extra } as any, m.DB)).avisos).toBe(0);
    await evento(m, paqueteId, 'aduana_entrada');
    await evento(m, paqueteId, 'aduana_entrada');
    await evento(m, paqueteId, 'en_transito');
    const r = await avisarEtapasComprador({ DB: m.DB, ...m.extra } as any, m.DB);
    expect(r.avisos).toBe(1);
    expect((await avisarEtapasComprador({ DB: m.DB, ...m.extra } as any, m.DB)).avisos).toBe(0);
    await evento(m, paqueteId, 'aduana_liberado');
    expect((await avisarEtapasComprador({ DB: m.DB, ...m.extra } as any, m.DB)).avisos).toBe(1);
    const filas = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM flex_avisos WHERE usuario_id = ? AND clave LIKE 'd:etapa:%'",
    )
      .bind(cli.id)
      .first<{ n: number }>();
    expect(filas?.n).toBe(2);
    void avisos;
  });
});

/**
 * C-FLEX-MODERACION (22 dic 2026). La política de contenido de usuarios de Google Play pide, en todo
 * chat entre dos personas, bloquear y reportar dentro de la app. El chat y la llamada del paquete los
 * tienen como el chat del viaje (C-MODERACION): reportar cada mensaje del otro va a la bandeja
 * «Reportes»; bloquear esconde sus mensajes, apaga sus avisos y corta la llamada por la app.
 */
describe('bloquear y reportar en el chat del paquete', () => {
  it('el comprador reporta un mensaje del conductor y entra a la bandeja como chat del paquete', async () => {
    simularExpo();
    const m = mundo();
    const r = await rutaConComprador(m);
    const P = `${C}/conductor/paradas/${r.paradaId}`;
    const E = `${C}/envios/${r.envioId}`;
    await llamar(m, 'POST', `${P}/mensajes`, { texto: 'Mensaje feo de prueba' }, r.cond.token);
    const lista = await llamar(m, 'GET', `${E}/mensajes`, undefined, r.cli.token);
    const id = lista.datos.mensajes[0].id;
    // Su propio mensaje no se reporta; el del otro, sí.
    expect(
      (
        await llamar(
          m,
          'POST',
          '/datos/reportes',
          { tipo: 'mensaje_flex', id, motivo: 'acoso' },
          r.cond.token,
        )
      ).estado,
    ).toBe(404);
    const rep = await llamar(
      m,
      'POST',
      '/datos/reportes',
      { tipo: 'mensaje_flex', id, motivo: 'acoso', nota: 'me escribió feo' },
      r.cli.token,
    );
    expect(rep.estado).toBe(201);
    const curioso = await m.cuenta('cliente', 'Curioso Reporta');
    expect(
      (
        await llamar(
          m,
          'POST',
          '/datos/reportes',
          { tipo: 'mensaje_flex', id, motivo: 'spam' },
          curioso.token,
        )
      ).estado,
    ).toBe(404);
    const admin = await m.cuenta('admin', 'Equipo Reportes');
    const bandeja = await llamar(m, 'GET', '/datos/admin/reportes', undefined, admin.token);
    const fila = bandeja.datos.reportes.find((x: any) => x.tipo === 'mensaje_flex');
    expect(fila).toMatchObject({
      objeto: 'paquete',
      objetoId: r.envioId,
      texto: 'Mensaje feo de prueba',
      motivo: 'acoso',
    });
    // Ocultarlo lo saca del chat del comprador.
    const acc = await llamar(
      m,
      'POST',
      `/datos/admin/reportes/${fila.id}/accion`,
      { accion: 'ocultar' },
      admin.token,
    );
    expect(acc.estado).toBe(200);
    expect(
      (await llamar(m, 'GET', `${E}/mensajes`, undefined, r.cli.token)).datos.mensajes,
    ).toEqual([]);
  });

  it('bloquear esconde sus mensajes, apaga sus avisos y corta la llamada, y se desbloquea', async () => {
    const avisos = simularExpo();
    const m = mundo(LIVEKIT);
    const r = await rutaConComprador(m);
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('llamada_app_paises', 'VE,US')",
    ).run();
    const P = `${C}/conductor/paradas/${r.paradaId}`;
    const E = `${C}/envios/${r.envioId}`;
    await llamar(m, 'POST', `${E}/mensajes`, { texto: 'Hola conductor' }, r.cli.token);
    // El conductor bloquea al comprador desde la parada.
    const b = await llamar(m, 'POST', `${P}/bloquear`, {}, r.cond.token);
    expect(b.estado).toBe(201);
    // Un toque de más no duplica nada.
    expect((await llamar(m, 'POST', `${P}/bloquear`, {}, r.cond.token)).estado).toBe(201);
    const lista = await llamar(m, 'GET', `${P}/mensajes`, undefined, r.cond.token);
    expect(lista.datos.bloqueaste).toBe(true);
    expect(lista.datos.mensajes).toEqual([]);
    // Lo nuevo del comprador no le llega al conductor ni le cuenta como no leído.
    const antes = avisos.length;
    await llamar(m, 'POST', `${E}/mensajes`, { texto: 'Sigo esperando' }, r.cli.token);
    expect(avisos.length).toBe(antes);
    const contacto = await llamar(m, 'GET', `${C}/conductor/contacto`, undefined, r.cond.token);
    expect(contacto.datos.paradas[r.paradaId].noLeidos).toBe(0);
    expect(contacto.datos.paradas[r.paradaId].llamada.disponible).toBe(false);
    // Ninguno de los dos puede llamar por la app mientras dure el bloqueo.
    expect((await llamar(m, 'POST', `${E}/llamada-app`, {}, r.cli.token)).estado).toBe(409);
    expect((await llamar(m, 'POST', `${P}/llamada-app`, {}, r.cond.token)).estado).toBe(409);
    // El comprador no se entera: su chat sigue igual.
    expect((await llamar(m, 'GET', `${E}/mensajes`, undefined, r.cli.token)).datos.bloqueaste).toBe(
      false,
    );
    // En su cuenta, el conductor ve a quién bloqueó (solo el nombre de pila) y lo desbloquea.
    const suyos = await llamar(m, 'GET', '/datos/bloqueos', undefined, r.cond.token);
    expect(suyos.datos.bloqueos.map((x: any) => x.nombre)).toEqual(['Rosa']);
    await llamar(
      m,
      'DELETE',
      `/datos/bloqueos/${suyos.datos.bloqueos[0].id}`,
      undefined,
      r.cond.token,
    );
    expect(
      (await llamar(m, 'GET', `${P}/mensajes`, undefined, r.cond.token)).datos.mensajes,
    ).toHaveLength(2);
    expect((await llamar(m, 'POST', `${E}/llamada-app`, {}, r.cli.token)).estado).toBe(200);
  });

  it('el comprador bloquea al conductor desde su paquete; nadie más bloquea por ese paquete', async () => {
    simularExpo();
    const m = mundo();
    const r = await rutaConComprador(m);
    const E = `${C}/envios/${r.envioId}`;
    const curioso = await m.cuenta('cliente', 'Curioso Bloquea');
    expect((await llamar(m, 'POST', `${E}/bloquear`, {}, curioso.token)).estado).toBe(404);
    expect((await llamar(m, 'POST', `${E}/bloquear`, {}, r.cli.token)).estado).toBe(201);
    const fila = await m.DB.prepare(
      'SELECT bloqueado_id FROM bloqueos_usuario WHERE usuario_id = ?',
    )
      .bind(r.cli.id)
      .first<{ bloqueado_id: string }>();
    expect(fila?.bloqueado_id).toBe(r.cond.id);
  });
});
