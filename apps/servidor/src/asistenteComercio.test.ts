import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-ASISTENTE-COMERCIO (14 dic 2026, Richard por Gerencia) — todos los países. Desde el celular, un
 * comercio nuevo llega a «Encender mi negocio» con lo mínimo: tipo, nombre, punto en el mapa (el
 * teléfono es el de su cuenta si no escribe otro), un producto con precio, la foto de portada y el
 * horario. Encender pasa el revisor y abre el negocio; si falta algo, lo dice sin abrir.
 */
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 4, 0, 0, 0,
]);
const TODOS = Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '00:00', cierra: '23:59' }));

async function preparar(tipoComercio: 'restaurante' | 'agua', activa = 1) {
  const r2 = crearAlmacenPruebas();
  // C-MERCHANT-SIN-DORMIDOS: el agua se registra solo con su servicio encendido; en la computadora,
  // con TIENDAS_LOCAL (como el recorrido).
  const m = mundo({ BUCKET: r2.bucket, TIENDAS_LOCAL: '1' });
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('VE-ZZ-ASIS', 'Ciudad Ejemplo', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30, ?)",
  )
    .bind(activa)
    .run();
  const dueno = await m.cuenta('restaurante', 'Dueño Ejemplo');
  await m.DB.prepare("UPDATE usuarios SET telefono = '+584125550134' WHERE id = ?")
    .bind(dueno.id)
    .run();
  const alta = await m.llamar(
    'PUT',
    '/datos/mi-restaurante',
    {
      tipoComercio,
      nombre: 'Negocio Ejemplo',
      direccion: 'Calle Principal 100',
      lat: 8.3,
      lng: -62.7,
    },
    dueno.token,
  );
  expect([200, 201]).toContain(alta.estado);
  return { m, r2, dueno, rid: String(alta.datos.restaurante.id) };
}

type Preparado = Awaited<ReturnType<typeof preparar>>;

/** La cuenta de pago móvil del comercio, ya en vigor (C-COMERCIO-LISTA-UNICA: en Venezuela se exige). */
async function conCuentaDeCobro({ m, rid, dueno }: Preparado) {
  await m.DB.prepare(
    `INSERT INTO cuentas_cobro_restaurante (id, restaurante_id, pais, moneda, tipo, banco, telefono, documento, titular, activa, activa_desde, creado_por)
     VALUES (?, ?, 'VE', 'VES', 'pago_movil', '0102', '04125550134', 'V12345678', 'Dueño Ejemplo', 1, datetime('now', '-1 minute'), ?)`,
  )
    .bind(`cta-${rid}`, rid, dueno.id)
    .run();
}

/** El superadmin apaga o enciende el pago directo al comercio en Venezuela. */
async function pagoDirectoVe(m: Preparado['m'], activo: boolean) {
  const admin = await m.cuenta('admin');
  const r = await m.llamar(
    'PUT',
    '/datos/admin/paises/VE',
    { comidaPagoRestaurante: activo },
    admin.token,
  );
  expect(r.estado).toBe(200);
}

describe('C-ASISTENTE-COMERCIO: del alta a «Encender» desde el celular', () => {
  it('el teléfono del negocio es el celular de la cuenta si no se escribe otro', async () => {
    const { m, rid } = await preparar('restaurante');
    const f = await m.DB.prepare('SELECT telefono FROM restaurantes WHERE id = ?')
      .bind(rid)
      .first<{ telefono: string }>();
    expect(f?.telefono).toBe('+584125550134');
  });

  it('sin producto ni horario no enciende y dice qué falta', async () => {
    const { m, dueno } = await preparar('restaurante');
    const r = await m.llamar('POST', '/datos/mi-restaurante/encender', {}, dueno.token);
    expect(r.estado).toBe(200);
    expect(r.datos.encendido).toBe(false);
    expect(r.datos.faltan).toEqual(expect.arrayContaining(['foto', 'horario', 'platos']));
    // C-COMERCIO-LISTA-UNICA: cada cosa sale una sola vez (la portada no va también como «portada»).
    expect(r.datos.faltan).not.toContain('portada');
    expect(r.datos.pendientes).toEqual(expect.arrayContaining(['foto', 'horario', 'platos']));
    expect(r.datos.pendientes).not.toContain('portada');
    expect(new Set(r.datos.pendientes).size).toBe(r.datos.pendientes.length);
  });

  for (const [tipo, activa] of [
    ['restaurante', 1],
    ['agua', 1],
    ['agua', 0],
  ] as const)
    it(`${tipo} en zona ${activa ? 'abierta' : 'sin abrir'}: con un producto, la portada y el horario`, async () => {
      const x = await preparar(tipo, activa);
      const { m, r2, dueno, rid } = x;
      await conCuentaDeCobro(x);
      await r2.bucket.put(`fotos/${rid}/portada.webp`, WEBP);
      await m.llamar(
        'POST',
        '/datos/mi-restaurante/platos',
        { nombreEs: tipo === 'agua' ? 'Botellón 5 galones' : 'Arepa', precioCentavos: 300 },
        dueno.token,
      );
      await m.llamar('PUT', '/datos/mi-restaurante/horarios', { turnos: TODOS }, dueno.token);
      const actual = (await m.llamar('GET', '/datos/mi-restaurante', undefined, dueno.token)).datos
        .restaurante;
      await m.llamar(
        'PUT',
        '/datos/mi-restaurante',
        {
          nombre: actual.nombre,
          direccion: actual.direccion,
          telefono: actual.telefono,
          lat: actual.lat,
          lng: actual.lng,
          imagen: `/media/fotos/${rid}/portada.webp`,
        },
        dueno.token,
      );
      const r = await m.llamar('POST', '/datos/mi-restaurante/encender', {}, dueno.token);
      const f = await m.DB.prepare('SELECT abierto, tipo_comercio FROM restaurantes WHERE id = ?')
        .bind(rid)
        .first<{ abierto: number; tipo_comercio: string }>();
      if (activa) {
        expect(r.datos).toMatchObject({ encendido: true, estado: 'aprobado' });
        expect(f).toEqual({ abierto: 1, tipo_comercio: tipo });
      } else {
        // Nunca se enciende una zona: el negocio queda completo y lo revisa una persona.
        expect(r.datos).toMatchObject({ encendido: false, enRevision: true, faltan: [] });
        expect(f?.abierto).toBe(0);
      }
    });

  /** Todo lo demás completo: un producto, la portada y el horario. */
  async function completar(x: Preparado, conPortada = true) {
    const { m, r2, dueno, rid } = x;
    await r2.bucket.put(`fotos/${rid}/portada.webp`, WEBP);
    await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Arepa', precioCentavos: 300 },
      dueno.token,
    );
    await m.llamar('PUT', '/datos/mi-restaurante/horarios', { turnos: TODOS }, dueno.token);
    if (!conPortada) return;
    const actual = (await m.llamar('GET', '/datos/mi-restaurante', undefined, dueno.token)).datos
      .restaurante;
    await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      {
        nombre: actual.nombre,
        direccion: actual.direccion,
        telefono: actual.telefono,
        lat: actual.lat,
        lng: actual.lng,
        imagen: `/media/fotos/${rid}/portada.webp`,
      },
      dueno.token,
    );
  }
  const pendientes = async (x: Preparado) => {
    const a = (await x.m.llamar('GET', '/datos/mi-restaurante', undefined, x.dueno.token)).datos
      .restaurante.activacion as {
      lista: boolean;
      puntos: { clave: string; listo: boolean; obligatorio: boolean }[];
    };
    return {
      lista: a.lista,
      faltan: a.puntos.filter((i) => i.obligatorio && !i.listo).map((i) => i.clave),
    };
  };

  it('C-COMERCIO-LISTA-UNICA: la lista nombra la foto de portada, que el revisor ya exigía', async () => {
    const x = await preparar('restaurante');
    await conCuentaDeCobro(x);
    await completar(x, false);
    expect(await pendientes(x)).toEqual({ lista: false, faltan: ['portada'] });
  });

  it('C-COMERCIO-LISTA-UNICA: con pago directo al comercio, sin cuenta de cobro NO enciende y lo dice', async () => {
    const x = await preparar('restaurante');
    const { m, dueno, rid } = x;
    await pagoDirectoVe(m, true);
    await completar(x);
    expect(await pendientes(x)).toEqual({ lista: false, faltan: ['cobro'] });
    const r = await m.llamar('POST', '/datos/mi-restaurante/encender', {}, dueno.token);
    expect(r.datos.encendido).toBe(false);
    expect(r.datos.pendientes).toEqual(['cobro']);
    // Una app Merchant ya instalada no conoce la clave «cobro»: recibe la frase, nunca la palabra cruda.
    expect(r.datos.faltan).toHaveLength(1);
    expect(r.datos.faltan[0]).toMatch(
      /^(Cuenta donde recibes tu dinero|Account where you get paid)$/,
    );
    const f = await m.DB.prepare('SELECT abierto FROM restaurantes WHERE id = ?')
      .bind(rid)
      .first<{ abierto: number }>();
    expect(f?.abierto).toBe(0);
    // Tampoco se abre a mano desde el interruptor.
    const abrir = await m.llamar(
      'PATCH',
      '/datos/mi-restaurante/abierto',
      { abierto: true },
      dueno.token,
    );
    expect(abrir.estado).toBe(409);
    // Con su cuenta vigente, enciende.
    await conCuentaDeCobro(x);
    expect(await pendientes(x)).toEqual({ lista: true, faltan: [] });
    const otra = await m.llamar('POST', '/datos/mi-restaurante/encender', {}, dueno.token);
    expect(otra.datos).toMatchObject({ encendido: true, faltan: [], pendientes: [] });
  });

  it('C-COMERCIO-LISTA-UNICA: sin pago directo al comercio, la cuenta de cobro no bloquea', async () => {
    const x = await preparar('restaurante');
    await pagoDirectoVe(x.m, false);
    await completar(x);
    expect(await pendientes(x)).toEqual({ lista: true, faltan: [] });
  });

  it('C-COMERCIO-LISTA-UNICA: un país sin tarifas cargadas no tumba el alta del comercio', async () => {
    const m = mundo({ BUCKET: crearAlmacenPruebas().bucket });
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('ZZ-SIN-TARIFAS', 'Ciudad Ejemplo', 'ZZ', 'USD', 'America/Caracas', 8.3, -62.7, 30, 1)",
    ).run();
    const dueno = await m.cuenta('restaurante', 'Dueño Ejemplo');
    const alta = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { nombre: 'Negocio Ejemplo', direccion: 'Calle Principal 100', lat: 8.3, lng: -62.7 },
      dueno.token,
    );
    expect([200, 201]).toContain(alta.estado);
  });

  it('C-AGUA-FOTO: la recargadora pone foto y precio a cada botellón y se guardan juntos', async () => {
    const { m, r2, dueno, rid } = await preparar('agua');
    await r2.bucket.put(`fotos/${rid}/botellon.webp`, WEBP);
    const conf = await m.llamar('GET', '/datos/mi-restaurante/agua', undefined, dueno.token);
    expect(conf.datos.modos).toContain('recarga');
    const id = conf.datos.tamanos[0].id as string;
    const r = await m.llamar(
      'PUT',
      '/datos/mi-restaurante/agua',
      {
        modo: 'recarga',
        tamanos: [
          { id, precio: 150, disponible: true, imagen: `/media/fotos/${rid}/botellon.webp` },
        ],
      },
      dueno.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.tamanos[0]).toMatchObject({ id, precio: 150, disponible: true });
    expect(r.datos.tamanos[0].imagen).toBe(`/media/fotos/${rid}/botellon.webp`);
    // Guardar otra vez sin foto no la borra.
    const otra = await m.llamar(
      'PUT',
      '/datos/mi-restaurante/agua',
      { modo: 'recarga', tamanos: [{ id, precio: 200, disponible: true }] },
      dueno.token,
    );
    expect(otra.datos.tamanos[0]).toMatchObject({
      precio: 200,
      imagen: `/media/fotos/${rid}/botellon.webp`,
    });
  });
});
