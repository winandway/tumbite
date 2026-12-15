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
  });

  for (const [tipo, activa] of [
    ['restaurante', 1],
    ['agua', 1],
    ['agua', 0],
  ] as const)
    it(`${tipo} en zona ${activa ? 'abierta' : 'sin abrir'}: con un producto, la portada y el horario`, async () => {
      const { m, r2, dueno, rid } = await preparar(tipo, activa);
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
