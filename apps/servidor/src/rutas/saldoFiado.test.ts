import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { saldoLibro } from '../internacional/libro';
import { EL_VIGIA, abrirComida, escenarioVe } from '../pruebas/comidaVe';
import { DINERO_DE_LA_CUENTA } from '../dineroDeLaCuenta';
import { RUTAS_CON_ENLACE_SECRETO } from '../seguridad';

/**
 * C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6) — todos los países. Las reglas del recibo de cada
 * carga, del «Abono» y del «Fiado» del saldo de conductores, una prueba por regla.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

async function mundo() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const conductor = async (nombre: string) => {
    const c = await e.m.cuenta('repartidor', nombre);
    await e.m.DB.prepare(
      'INSERT INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, ?, ?, ?)',
    )
      .bind(c.id, EL_VIGIA.lat, EL_VIGIA.lng, EL_VIGIA.id)
      .run();
    return c;
  };
  const admin = e.admin.token;
  const cargar = (id: string, cuerpo: Record<string, unknown>, token = admin) =>
    e.m.llamar('POST', `/datos/admin/conductores-ciudad/${id}/saldo`, cuerpo, token);
  const subir = async (id: string, token = admin) => {
    const r = await e.m.crudo(`/datos/admin/conductores-ciudad/${id}/fiado/captura`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
    return { estado: r.status, datos: (await r.json()) as { captura: string } };
  };
  const pagar = (id: string, cuerpo: Record<string, unknown>, token = admin) =>
    e.m.llamar('POST', `/datos/admin/conductores-ciudad/${id}/fiado/pagos`, cuerpo, token);
  const fiado = async (id: string) =>
    (await e.m.llamar('GET', `/datos/admin/conductores-ciudad/${id}/fiado`, undefined, admin))
      .datos;
  const saldo = (id: string) => saldoLibro(e.m.DB, id, 'prepago', 'VE', 'USD');
  const cuenta = async (tabla: string) =>
    Number(
      (await e.m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>())?.n ?? 0,
    );
  return { e, admin, conductor, cargar, subir, pagar, fiado, saldo, cuenta };
}

describe('C-FIADO-RECIBO: cada carga deja su recibo', () => {
  it('una carga deja un recibo con número corto, y el número sube de uno en uno', async () => {
    const { conductor, cargar, cuenta } = await mundo();
    const a = await conductor('Carlos Mendoza Prueba');
    const r1 = await cargar(a.id, { monto: 500, clase: 'pago_movil', comprobante: '0042' });
    expect(r1.estado).toBe(200);
    expect(r1.datos.recibo).toMatchObject({ numero: 1 });
    expect(r1.datos.fiado).toBe(false);
    const r2 = await cargar(a.id, { monto: 300, clase: 'abono' });
    expect(r2.datos.recibo.numero).toBe(2);
    expect(await cuenta('recibos_saldo')).toBe(2);
    // El abono no deja deuda.
    expect(r2.datos.debe).toBe(0);
    expect(await cuenta('fiados_conductor')).toBe(0);
  });

  it('las pantallas anteriores (motivo escrito, sin lista) siguen cargando y también dejan recibo', async () => {
    const { conductor, cargar, saldo } = await mundo();
    const a = await conductor('Ana Vieja');
    const r = await cargar(a.id, { monto: 400, motivo: 'Corrección del equipo' });
    expect(r.estado).toBe(200);
    expect(await saldo(a.id)).toBe(400);
    expect(r.datos.recibo.numero).toBe(1);
  });

  it('el mismo toque dos veces (misma clave) es UNA carga y UN recibo', async () => {
    const { conductor, cargar, saldo, cuenta } = await mundo();
    const a = await conductor('Doble Toque');
    const cuerpo = { monto: 500, clase: 'fiado', clave: 'clave-de-prueba-1' };
    const r1 = await cargar(a.id, cuerpo);
    const r2 = await cargar(a.id, cuerpo);
    expect(r1.estado).toBe(200);
    expect(r2.estado).toBe(200);
    expect(r2.datos.id).toBe(r1.datos.id);
    expect(r2.datos.recibo.numero).toBe(r1.datos.recibo.numero);
    expect(await saldo(a.id)).toBe(500);
    expect(await cuenta('cargas_saldo_conductor')).toBe(1);
    expect(await cuenta('fiados_conductor')).toBe(1);
    expect(await cuenta('recibos_saldo')).toBe(1);
    expect(r2.datos.debe).toBe(500);
  });

  it('el equipo reabre el recibo completo; el enlace público solo dice lo mínimo', async () => {
    const { e, admin, conductor, cargar } = await mundo();
    const a = await conductor('Carlos Mendoza Prueba');
    const r = await cargar(a.id, { monto: 500, clase: 'fiado' });
    const interno = await e.m.llamar(
      'GET',
      `/datos/admin/recibos-saldo/${r.datos.recibo.id}`,
      undefined,
      admin,
    );
    expect(interno.estado).toBe(200);
    expect(interno.datos.recibo).toMatchObject({
      numero: 'R-000001',
      conductor: 'Carlos Mendoza Prueba',
      monto: 500,
      moneda: 'USD',
      motivo: 'fiado',
      debeDespues: 500,
      estado: 'vigente',
    });
    expect(interno.datos.recibo.autor).toBeTruthy();
    const llave = String(interno.datos.recibo.llave);
    // Llave de 256 bits al azar (43 letras en base64 de dirección).
    expect(llave).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(interno.datos.recibo.url).toContain(`/balance-receipt/${llave}`);
    const pub = await e.m.crudo(`/datos/publico/recibo-saldo/${llave}`, {});
    expect(pub.status).toBe(200);
    expect(pub.headers.get('x-robots-tag')).toContain('noindex');
    const cuerpo = (await pub.json()) as { recibo: Record<string, unknown> };
    expect(Object.keys(cuerpo.recibo).sort()).toEqual(
      ['estado', 'fecha', 'moneda', 'monto', 'motivo', 'nombre', 'numero'].sort(),
    );
    // Solo el nombre de pila: ni apellido, ni quién cargó, ni lo que debe.
    expect(cuerpo.recibo.nombre).toBe('Carlos');
    expect(JSON.stringify(cuerpo)).not.toContain('Mendoza');
  });

  it('el recibo público no se abre por su número ni con una llave inventada', async () => {
    const { e, conductor, cargar } = await mundo();
    const a = await conductor('Sin Llave');
    await cargar(a.id, { monto: 500, clase: 'abono' });
    for (const intento of ['1', 'R-000001', 'a'.repeat(43)])
      expect((await e.m.crudo(`/datos/publico/recibo-saldo/${intento}`, {})).status).toBe(404);
    expect(RUTAS_CON_ENLACE_SECRETO).toContain('/balance-receipt/');
  });

  it('el PDF del recibo sale por el mismo enlace, sin indexar', async () => {
    const { e, admin, conductor, cargar } = await mundo();
    const a = await conductor('Con Pdf');
    const r = await cargar(a.id, { monto: 500, clase: 'abono' });
    const interno = await e.m.llamar(
      'GET',
      `/datos/admin/recibos-saldo/${r.datos.recibo.id}`,
      undefined,
      admin,
    );
    const pdf = await e.m.crudo(
      `/datos/publico/recibo-saldo/${String(interno.datos.recibo.llave)}/pdf`,
      {},
    );
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('x-robots-tag')).toContain('noindex');
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    // Hoja vertical: más alta que ancha, y una sola hoja.
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(height).toBeGreaterThan(width);
  });
});

describe('C-FIADO-RECIBO: el fiado es deuda y se decide por la lista fija', () => {
  it('un fiado carga el saldo y deja la deuda en el mismo movimiento', async () => {
    const { e, admin, conductor, cargar, saldo, fiado } = await mundo();
    const a = await conductor('Fia Do');
    const r = await cargar(a.id, { monto: 1_000, clase: 'fiado', nota: 'para la semana' });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ fiado: true, debe: 1_000 });
    expect(await saldo(a.id)).toBe(1_000);
    const f = await fiado(a.id);
    expect(f).toMatchObject({ debe: 1_000, moneda: 'USD' });
    expect(f.movimientos[0]).toMatchObject({ que: 'fiado', monto: 1_000, debe: 1_000 });
    // En la lista de la ciudad sale lo que debe.
    const lista = await e.m.llamar(
      'GET',
      `/datos/admin/conductores-ciudad?zona=${EL_VIGIA.id}`,
      undefined,
      admin,
    );
    expect(lista.datos.ciudad).toMatchObject({ debenFiado: 1, totalFiado: 1_000 });
    expect(lista.datos.ciudad.conductores.find((x: { id: string }) => x.id === a.id).debe).toBe(
      1_000,
    );
  });

  it('un texto que dice «fiado» NO crea deuda: solo el motivo de la lista', async () => {
    const { conductor, cargar, cuenta } = await mundo();
    const a = await conductor('Texto Libre');
    const r = await cargar(a.id, { monto: 500, motivo: 'Fiado' });
    expect(r.estado).toBe(200);
    expect(r.datos.fiado).toBe(false);
    expect(await cuenta('fiados_conductor')).toBe(0);
    const n = await cargar(a.id, { monto: 500, clase: 'abono', nota: 'fiado fiado' });
    expect(n.datos.debe).toBe(0);
  });

  it('un motivo fuera de la lista se rechaza', async () => {
    const { conductor, cargar } = await mundo();
    const a = await conductor('Fuera De Lista');
    expect((await cargar(a.id, { monto: 500, clase: 'prestamo' })).estado).toBe(400);
  });

  it('el regalo de arranque nunca es fiado, y el fiado nunca cuenta como regalo', async () => {
    const { e, conductor, cargar } = await mundo();
    const a = await conductor('Regalo Uno');
    const regalo = await cargar(a.id, { monto: 500, clase: 'regalo_arranque' });
    expect(regalo.estado).toBe(200);
    expect(regalo.datos.fiado).toBe(false);
    const f = await cargar(a.id, { monto: 500, clase: 'fiado', nota: 'Regalo de arranque' });
    expect(f.estado).toBe(200);
    const tipos = await e.m.DB.prepare(
      'SELECT tipo FROM cargas_saldo_conductor WHERE conductor_id = ? ORDER BY creado_en, rowid',
    )
      .bind(a.id)
      .all<{ tipo: string }>();
    expect(tipos.results.map((x) => x.tipo)).toEqual(['regalo_nuevo', 'manual']);
  });

  it('la deuda abierta no pasa de 50 USD por persona: el fiado que la pasaría no carga nada', async () => {
    const { conductor, cargar, saldo, cuenta } = await mundo();
    const a = await conductor('Con Tope');
    expect((await cargar(a.id, { monto: 3_000, clase: 'fiado' })).estado).toBe(200);
    const pasa = await cargar(a.id, { monto: 2_500, clase: 'fiado' });
    expect(pasa.estado).toBe(422);
    expect(String(pasa.datos.error)).toMatch(/already owes/);
    expect(await saldo(a.id)).toBe(3_000);
    expect(await cuenta('recibos_saldo')).toBe(1);
    // Justo hasta el tope sí.
    expect((await cargar(a.id, { monto: 2_000, clase: 'fiado' })).estado).toBe(200);
    // Y el abono no tiene que ver con ese tope.
    expect((await cargar(a.id, { monto: 1_000, clase: 'abono' })).estado).toBe(200);
  });

  it('el tope se cumple dentro de la misma orden (aunque la comprobación de antes se salte)', async () => {
    const { e, conductor, cuenta } = await mundo();
    const a = await conductor('Tope En La Orden');
    const { cargarSaldoConductor } = await import('../saldoConductores');
    const base = { conductorId: a.id, motivo: '', comprobante: '', autorId: e.admin.id };
    await cargarSaldoConductor(e.m.DB, { ...base, monto: 4_000, clase: 'fiado' });
    await expect(
      cargarSaldoConductor(e.m.DB, { ...base, monto: 1_500, clase: 'fiado' }),
    ).rejects.toThrow(/ya debe/);
    expect(await cuenta('fiados_conductor')).toBe(1);
    expect(await cuenta('cargas_saldo_conductor')).toBe(1);
  });
});

describe('C-FIADO-RECIBO: pagar el fiado', () => {
  async function conDeuda(monto = 2_000) {
    const m = await mundo();
    const a = await m.conductor('Debe Fiado');
    expect((await m.cargar(a.id, { monto, clase: 'fiado' })).estado).toBe(200);
    const { datos } = await m.subir(a.id);
    return { ...m, a, captura: datos.captura };
  }

  it('sin captura no se registra el pago', async () => {
    const { a, pagar, fiado } = await conDeuda();
    expect((await pagar(a.id, { monto: 500, clave: 'pago-sin-captura' })).estado).toBe(400);
    // Una captura que no se subió para esta persona tampoco vale.
    expect(
      (await pagar(a.id, { monto: 500, captura: 'inventada-1234', clave: 'pago-inventado' }))
        .estado,
    ).toBe(422);
    expect((await fiado(a.id)).debe).toBe(2_000);
  });

  it('un pago baja la deuda, deja su recibo y NO toca el saldo', async () => {
    const { a, pagar, fiado, saldo, captura } = await conDeuda();
    const r = await pagar(a.id, { monto: 500, captura, referencia: 'REF-1', clave: 'pago-uno-1' });
    expect(r.estado).toBe(201);
    expect(r.datos).toMatchObject({ debe: 1_500 });
    expect(r.datos.recibo.numero).toBe(2);
    expect(await saldo(a.id)).toBe(2_000);
    const f = await fiado(a.id);
    expect(f.debe).toBe(1_500);
    expect(f.movimientos[0]).toMatchObject({ que: 'pago', monto: 500, debe: 1_500 });
    expect(f.movimientos[0].captura).toBe(captura);
  });

  it('pagar todo deja la deuda en cero y a la persona fuera de la lista de quien debe', async () => {
    const { e, admin, a, pagar, captura } = await conDeuda();
    expect((await pagar(a.id, { monto: 2_000, captura, clave: 'pago-completo' })).datos.debe).toBe(
      0,
    );
    const lista = await e.m.llamar(
      'GET',
      '/datos/admin/conductores-ciudad/fiados',
      undefined,
      admin,
    );
    expect(lista.datos.deudores).toEqual([]);
  });

  it('con dos personas que deben, cada tarjeta dice lo de ESA persona, no la suma de todas', async () => {
    const { e, admin, a, conductor, cargar } = await conDeuda(2_500);
    const b = await conductor('Otra Deuda');
    expect((await cargar(b.id, { monto: 800, clase: 'fiado' })).estado).toBe(200);
    const lista = await e.m.llamar(
      'GET',
      '/datos/admin/conductores-ciudad/fiados',
      undefined,
      admin,
    );
    const deudores = lista.datos.deudores as { id: string; debe: number }[];
    expect(deudores.map((d) => [d.id, d.debe])).toEqual([
      [a.id, 2_500],
      [b.id, 800],
    ]);
  });

  it('lo que debe OTRA persona no deja anular un fiado que ya se pagó en parte', async () => {
    const { e, admin, a, conductor, cargar, pagar, fiado, captura } = await conDeuda(2_000);
    const b = await conductor('Otra Deuda');
    expect((await cargar(b.id, { monto: 3_000, clase: 'fiado' })).estado).toBe(200);
    expect((await pagar(a.id, { monto: 500, captura, clave: 'pago-parcial' })).estado).toBe(201);
    const elFiado = (await fiado(a.id)).movimientos.find((m: { que: string }) => m.que === 'fiado');
    // Debe 15 y el fiado es de 20: anularlo dejaría la deuda bajo cero. La deuda de la otra
    // persona (30) no cuenta.
    expect((await fiado(a.id)).debe).toBe(1_500);
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/conductores-ciudad/fiados/${elFiado.id}/anular`,
      { motivo: 'Se anotó por error' },
      admin,
    );
    expect(r.estado).toBeGreaterThanOrEqual(400);
    expect((await fiado(a.id)).debe).toBe(1_500);
  });

  it('un pago mayor que la deuda se rechaza diciendo cuánto debe', async () => {
    const { a, pagar, fiado, captura } = await conDeuda();
    const r = await pagar(a.id, { monto: 2_500, captura, clave: 'pago-de-mas' });
    expect(r.estado).toBe(422);
    expect(String(r.datos.error)).toMatch(/owes/);
    expect(String(r.datos.error)).toContain('20');
    expect((await fiado(a.id)).debe).toBe(2_000);
  });

  it('el mismo pago dos veces (misma clave) es un solo pago', async () => {
    const { a, pagar, fiado, captura, cuenta } = await conDeuda();
    const cuerpo = { monto: 500, captura, clave: 'pago-repetido' };
    const r1 = await pagar(a.id, cuerpo);
    const r2 = await pagar(a.id, cuerpo);
    expect(r2.estado).toBe(201);
    expect(r2.datos.recibo.numero).toBe(r1.datos.recibo.numero);
    expect((await fiado(a.id)).debe).toBe(1_500);
    expect(await cuenta('pagos_fiado')).toBe(1);
  });

  it('una referencia ya usada avisa antes de guardar; confirmando, guarda', async () => {
    const { a, pagar, fiado, captura, subir } = await conDeuda();
    expect(
      (await pagar(a.id, { monto: 500, captura, referencia: 'REF-9', clave: 'pago-ref-uno' }))
        .estado,
    ).toBe(201);
    // Cada pago con SU captura (una captura sirve para un solo pago).
    const otra = (await subir(a.id)).datos.captura;
    const repetida = { monto: 500, captura: otra, referencia: 'REF-9', clave: 'pago-ref-dos' };
    const aviso = await pagar(a.id, repetida);
    expect(aviso.estado).toBe(409);
    expect(aviso.datos.campo).toBe('referencia_usada');
    expect((await fiado(a.id)).debe).toBe(1_500);
    expect((await pagar(a.id, { ...repetida, confirmarReferencia: true })).estado).toBe(201);
    expect((await fiado(a.id)).debe).toBe(1_000);
  });

  it('la captura es privada: sin sesión del equipo no se ve', async () => {
    const { e, admin, a, captura } = await conDeuda();
    const ruta = `/datos/admin/conductores-ciudad/${a.id}/fiado/captura/${captura}`;
    expect((await e.m.crudo(ruta, {})).status).toBe(401);
    const con = await e.m.crudo(ruta, { headers: { authorization: `Bearer ${admin}` } });
    expect(con.status).toBe(200);
    expect(con.headers.get('cache-control')).toContain('private');
  });

  it('quien no es del equipo no registra pagos ni ve deudas', async () => {
    const { e, a, pagar, captura } = await conDeuda();
    const otro = await e.m.cuenta('repartidor', 'Otro Conductor');
    expect(
      (await pagar(a.id, { monto: 500, captura, clave: 'pago-ajeno-1' }, otro.token)).estado,
    ).toBe(403);
    expect(
      (await e.m.llamar('GET', `/datos/admin/conductores-ciudad/${a.id}/fiado`, undefined, a.token))
        .estado,
    ).toBe(403);
    expect(
      (await e.m.llamar('GET', '/datos/admin/conductores-ciudad/fiados', undefined, otro.token))
        .estado,
    ).toBe(403);
  });
});

describe('C-FIADO-RECIBO: corregir sin borrar', () => {
  it('anular un fiado pide motivo, conserva la fila con quién y por qué, y baja la deuda', async () => {
    const { e, admin, conductor, cargar, fiado, saldo } = await mundo();
    const a = await conductor('Anula Fiado');
    const r = await cargar(a.id, { monto: 1_000, clase: 'fiado' });
    const ruta = `/datos/admin/conductores-ciudad/fiados/${r.datos.id}/anular`;
    expect((await e.m.llamar('POST', ruta, { motivo: '' }, admin)).estado).toBe(400);
    const hecho = await e.m.llamar('POST', ruta, { motivo: 'Se anotó por error' }, admin);
    expect(hecho.estado).toBe(200);
    expect(hecho.datos.debe).toBe(0);
    const fila = await e.m.DB.prepare('SELECT * FROM fiados_conductor WHERE id = ?')
      .bind(r.datos.id)
      .first<Record<string, unknown>>();
    expect(fila).toMatchObject({ anulado_motivo: 'Se anotó por error', anulado_por: e.admin.id });
    expect(fila?.anulado_en).toBeTruthy();
    // El saldo cargado se queda: anular la deuda no saca saldo.
    expect(await saldo(a.id)).toBe(1_000);
    expect((await e.m.llamar('POST', ruta, { motivo: 'Otra vez más' }, admin)).estado).toBe(409);
    const f = await fiado(a.id);
    expect(f.movimientos.map((x: { que: string }) => x.que)).toEqual(['anulacion_fiado', 'fiado']);
    // Su recibo dice «anulado».
    const rec = await e.m.llamar(
      'GET',
      `/datos/admin/recibos-saldo/${r.datos.recibo.id}`,
      undefined,
      admin,
    );
    expect(rec.datos.recibo.estado).toBe('anulado');
  });

  it('anular un pago vuelve a subir la deuda y conserva el pago', async () => {
    const { e, admin, conductor, cargar, subir, pagar, fiado, cuenta } = await mundo();
    const a = await conductor('Anula Pago');
    await cargar(a.id, { monto: 1_000, clase: 'fiado' });
    const { datos } = await subir(a.id);
    const p = await pagar(a.id, { monto: 400, captura: datos.captura, clave: 'pago-a-anular' });
    const hecho = await e.m.llamar(
      'POST',
      `/datos/admin/conductores-ciudad/pagos-fiado/${p.datos.id}/anular`,
      { motivo: 'La captura era de otra persona' },
      admin,
    );
    expect(hecho.estado).toBe(200);
    expect(hecho.datos.debe).toBe(1_000);
    expect(await cuenta('pagos_fiado')).toBe(1);
    expect((await fiado(a.id)).debe).toBe(1_000);
  });

  it('un fiado ya pagado en parte no se anula entero', async () => {
    const { e, admin, conductor, cargar, subir, pagar, fiado } = await mundo();
    const a = await conductor('Pagado En Parte');
    const r = await cargar(a.id, { monto: 1_000, clase: 'fiado' });
    const { datos } = await subir(a.id);
    await pagar(a.id, { monto: 400, captura: datos.captura, clave: 'pago-en-parte' });
    const hecho = await e.m.llamar(
      'POST',
      `/datos/admin/conductores-ciudad/fiados/${r.datos.id}/anular`,
      { motivo: 'Se quiere perdonar todo' },
      admin,
    );
    expect(hecho.estado).toBe(409);
    expect((await fiado(a.id)).debe).toBe(600);
  });

  it('pasar a fiado: solo una carga del equipo, una sola vez, con motivo y sin pasar el tope', async () => {
    const { e, admin, conductor, cargar, fiado } = await mundo();
    const a = await conductor('Pasa A Fiado');
    const regalo = await cargar(a.id, { monto: 500, clase: 'regalo_arranque' });
    const carga = await cargar(a.id, { monto: 800, clase: 'correccion' });
    const pasar = (id: string, motivo = 'Era un fiado, no una corrección') =>
      e.m.llamar(
        'POST',
        `/datos/admin/conductores-ciudad/cargas/${id}/pasar-a-fiado`,
        { motivo },
        admin,
      );
    expect((await pasar(regalo.datos.id)).estado).toBe(409);
    expect((await pasar(carga.datos.id, '')).estado).toBe(400);
    const hecho = await pasar(carga.datos.id);
    expect(hecho.estado).toBe(200);
    expect(hecho.datos.debe).toBe(800);
    expect((await pasar(carga.datos.id)).estado).toBe(409);
    expect((await fiado(a.id)).debe).toBe(800);
    // Con el tope: otra carga que al pasarla dejaría la deuda sobre 50 USD no pasa.
    const grande = await cargar(a.id, { monto: 4_500, clase: 'abono' });
    expect((await pasar(grande.datos.id)).estado).toBe(422);
    expect((await fiado(a.id)).debe).toBe(800);
  });
});

describe('C-FIADO-RECIBO: lo que encontró el revisor de calidad (26 dic 2026)', () => {
  it('un abono esperando segunda firma no se traga el fiado del mismo monto: son dos solicitudes', async () => {
    const { e, conductor, cargar } = await mundo();
    const a = await conductor('Dos Solicitudes');
    for (const clave of ['primera-carga', 'segunda-carga'])
      expect((await cargar(a.id, { monto: 4_000, clase: 'correccion', clave })).estado).toBe(200);
    // Ya pasó el límite del día: lo siguiente queda para aprobar.
    const abono = await cargar(a.id, { monto: 3_000, clase: 'abono', clave: 'abono-espera' });
    const fiado = await cargar(a.id, { monto: 3_000, clase: 'fiado', clave: 'fiado-espera' });
    expect([abono.estado, fiado.estado]).toEqual([202, 202]);
    const { results } = await e.m.DB.prepare(
      "SELECT motivo FROM aprobaciones_dinero WHERE objeto = ? AND estado = 'pendiente' ORDER BY motivo",
    )
      .bind(a.id)
      .all<{ motivo: string }>();
    expect(results.map((r) => r.motivo)).toEqual(['Abono', 'Fiado']);
    // La nota escrita no cuenta: el mismo fiado con otra nota sigue siendo la misma solicitud.
    await cargar(a.id, { monto: 3_000, clase: 'fiado', nota: 'otra nota', clave: 'fiado-nota' });
    // El mismo pedido repetido sigue siendo una sola solicitud.
    await cargar(a.id, { monto: 3_000, clase: 'fiado', clave: 'fiado-espera' });
    expect(
      (
        await e.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM aprobaciones_dinero WHERE objeto = ? AND estado = 'pendiente'",
        )
          .bind(a.id)
          .first<{ n: number }>()
      )?.n,
    ).toBe(2);
  });

  it('la misma clave con otro monto u otro motivo NO contesta éxito: dice lo que ya se guardó', async () => {
    const { conductor, cargar, saldo, fiado } = await mundo();
    const a = await conductor('Clave Repetida');
    const clave = 'carga-corregida';
    expect((await cargar(a.id, { monto: 500, clase: 'abono', clave })).estado).toBe(200);
    const otroMonto = await cargar(a.id, { monto: 2_000, clase: 'abono', clave });
    expect(otroMonto.estado).toBe(409);
    expect(otroMonto.datos.error).toMatch(/already saved/i);
    const otroMotivo = await cargar(a.id, { monto: 500, clase: 'fiado', clave });
    expect(otroMotivo.estado).toBe(409);
    expect(await saldo(a.id)).toBe(500);
    expect((await fiado(a.id)).debe).toBe(0);
    // El mismo pedido, tal cual, sí devuelve lo hecho (también con su nota).
    expect((await cargar(a.id, { monto: 500, clase: 'abono', clave })).estado).toBe(200);
    const conNota = { monto: 300, clase: 'abono', nota: 'cuenta nueva', clave: 'con-nota' };
    expect((await cargar(a.id, conNota)).estado).toBe(200);
    expect((await cargar(a.id, conNota)).estado).toBe(200);
    expect(await saldo(a.id)).toBe(800);
  });

  it('la misma clave de pago con otro monto NO contesta éxito', async () => {
    const m = await mundo();
    const a = await m.conductor('Pago Corregido');
    await m.cargar(a.id, { monto: 1_000, clase: 'fiado' });
    const { datos } = await m.subir(a.id);
    const clave = 'pago-corregido';
    expect((await m.pagar(a.id, { monto: 300, captura: datos.captura, clave })).estado).toBe(201);
    const otro = await m.pagar(a.id, { monto: 1_000, captura: datos.captura, clave });
    expect(otro.estado).toBe(409);
    expect((await m.fiado(a.id)).debe).toBe(700);
  });

  it('una captura sirve para un solo pago', async () => {
    const m = await mundo();
    const a = await m.conductor('Captura Repetida');
    await m.cargar(a.id, { monto: 1_000, clase: 'fiado' });
    const { datos } = await m.subir(a.id);
    expect(
      (await m.pagar(a.id, { monto: 300, captura: datos.captura, clave: 'pago-uno-a' })).estado,
    ).toBe(201);
    const otro = await m.pagar(a.id, { monto: 300, captura: datos.captura, clave: 'pago-dos-b' });
    expect(otro.estado).toBe(409);
    expect((await m.fiado(a.id)).debe).toBe(700);
  });

  it('anular un fiado que nació de pasar una carga NO anula el recibo de esa carga', async () => {
    const { e, admin, conductor, cargar, saldo } = await mundo();
    const a = await conductor('Recibo Vigente');
    const carga = await cargar(a.id, { monto: 800, clase: 'pago_movil', comprobante: '0077' });
    await e.m.llamar(
      'POST',
      `/datos/admin/conductores-ciudad/cargas/${carga.datos.id}/pasar-a-fiado`,
      { motivo: 'Era un fiado, no un pago' },
      admin,
    );
    const anular = await e.m.llamar(
      'POST',
      `/datos/admin/conductores-ciudad/fiados/${carga.datos.id}/anular`,
      { motivo: 'Me equivoqué de persona' },
      admin,
    );
    expect(anular.estado, JSON.stringify(anular.datos)).toBe(200);
    // El saldo sigue cargado: el recibo de la carga sigue vigente, por dentro y por su enlace.
    expect(await saldo(a.id)).toBe(800);
    const r = await e.m.llamar(
      'GET',
      `/datos/admin/recibos-saldo/${carga.datos.recibo.id}`,
      undefined,
      admin,
    );
    expect(r.datos.recibo.estado).toBe('vigente');
    const publico = await e.m.llamar('GET', `/datos/publico/recibo-saldo/${r.datos.recibo.llave}`);
    expect(publico.datos.recibo.estado).toBe('vigente');
  });
});

describe('C-FIADO-RECIBO: lo que no cambia', () => {
  it('el fiado no se puede retirar: no entra en ganancias', async () => {
    const { e, conductor, cargar } = await mundo();
    const a = await conductor('No Retira');
    await cargar(a.id, { monto: 1_000, clase: 'fiado' });
    const g = await e.m.DB.prepare(
      'SELECT COALESCE(SUM(monto), 0) AS n FROM movimientos WHERE usuario_id = ?',
    )
      .bind(a.id)
      .first<{ n: number }>();
    expect(Number(g?.n)).toBe(0);
  });

  it('las tablas del fiado viajan con el dinero de la cuenta', () => {
    const tablas = new Map(DINERO_DE_LA_CUENTA);
    for (const t of ['fiados_conductor', 'pagos_fiado', 'recibos_saldo'])
      expect(tablas.get(t)).toBe('conductor_id');
  });
});
