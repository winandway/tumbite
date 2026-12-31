import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { pasarEsperaAlAbrir } from '../lugarEspera';

/**
 * C-ESPERA-LUGAR-REAL, C-ESPERA-TIPO-CLARO y C-ESPERA-APERTURA (2 dic 2026, Richard por Gerencia) —
 * Venezuela y Estados Unidos. La lista de espera da datos claros y sirve el día que se abre la ciudad:
 * la ciudad sale de la ubicación (con su municipio y su estado), cada tipo deja sus datos, «Ciudades
 * por abrir» cuenta clientes, conductores y negocios por ciudad real, y al abrir la zona nadie recibe
 * el aviso hasta que el equipo confirma la apertura.
 */
const ASSETS = {
  fetch: async (url: string) => {
    const ruta = new URL(url).pathname;
    try {
      return new Response(readFileSync(join(__dirname, '../../../panel/public', ruta), 'utf8'));
    } catch {
      return new Response('', { status: 404 });
    }
  },
};
const ENV = {
  ASSETS,
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@ejemplo.com',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};
/** Un punto de Caja Seca (Zulia) y otro de Nueva Bolivia (Mérida), las ciudades que hoy esperan. */
const CAJA_SECA = { lat: 9.149896953730629, lng: -71.0800695978105 };
const NUEVA_BOLIVIA = { lat: 9.1377703, lng: -71.09447 };

type Enviado = { to: { address: string }[]; subject: string; text: string };
function buzon() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(async (_url, init) => {
    enviados.push(JSON.parse(String(init.body)) as Enviado);
    return new Response(JSON.stringify({ success: true, message_id: 'm', rebotados: [] }), {
      status: 200,
    });
  });
  return enviados;
}

const anotar = (m: ReturnType<typeof mundo>, datos: Record<string, unknown>) =>
  m.llamar('POST', '/datos/lista-espera', { nombre: 'Ana Pérez', idioma: 'es', ...datos });

describe('la ciudad de la lista de espera sale de la ubicación (C-ESPERA-LUGAR-REAL)', () => {
  afterEach(() => {
    usarTransporteCorreo(null);
    vi.unstubAllGlobals();
  });

  it('con su ubicación queda su ciudad, municipio y estado reales, aunque escriba «Zulia Venezuela»', async () => {
    buzon();
    const m = mundo(ENV);
    const r = await anotar(m, {
      tipo: 'comensal',
      correo: 'ana@ejemplo.com',
      ciudad: 'Zulia Venezuela',
      ...CAJA_SECA,
      origen: 'app',
    });
    expect(r.estado).toBe(201);
    expect(r.datos.lugar).toMatchObject({
      ciudad: 'Caja Seca',
      estado: 'V',
      escrito: 'Caja Seca, Zulia',
      origen: 'ubicacion',
    });
    const f = await m.DB.prepare(
      'SELECT ciudad, pais, lugar_ciudad, lugar_estado, lugar_municipio, lugar_origen FROM lista_espera',
    ).first();
    expect(f).toMatchObject({
      ciudad: 'Caja Seca',
      pais: 'VE',
      lugar_ciudad: 'Caja Seca',
      lugar_estado: 'V',
      lugar_origen: 'ubicacion',
    });
    expect(String(f?.lugar_municipio)).toBeTruthy();
    const t = await m.DB.prepare('SELECT asunto FROM tickets').first<{ asunto: string }>();
    expect(t?.asunto).toBe('Lista de espera en Caja Seca, Zulia');
  });

  it('sin ubicación, lo escrito tiene que decir una ciudad: un estado o un país solos no valen', async () => {
    buzon();
    const m = mundo(ENV);
    const mal = await anotar(m, {
      tipo: 'comensal',
      correo: 'a@ejemplo.com',
      ciudad: 'Zulia Venezuela',
    });
    expect(mal.estado).toBe(400);
    expect(mal.datos.campo).toBe('ciudad');
    const bien = await anotar(m, {
      tipo: 'comensal',
      correo: 'b@ejemplo.com',
      ciudad: 'Venezuela caja seca estado Zulia',
    });
    expect(bien.estado).toBe(201);
    expect(bien.datos.lugar).toBeNull();
  });

  it('el negocio deja su nombre, rubro, dirección y teléfono; el conductor, su vehículo', async () => {
    buzon();
    const m = mundo(ENV);
    const base = { correo: 'n@ejemplo.com', telefono: '+58 414 000 0001', ...CAJA_SECA };
    const sinRubro = await anotar(m, { ...base, tipo: 'restaurante', negocio: 'Pizzería Ejemplo' });
    expect(sinRubro.datos.campo).toBe('rubro');
    const ok = await anotar(m, {
      ...base,
      tipo: 'restaurante',
      negocio: 'Pizzería Ejemplo',
      rubro: 'restaurante',
      direccionNegocio: 'Avenida Principal, local 3',
      telefonoNegocio: '+58 414 000 0002',
    });
    expect(ok.estado).toBe(201);
    const sinVehiculo = await anotar(m, {
      tipo: 'repartidor',
      correo: 'c@ejemplo.com',
      telefono: '+58 414 000 0003',
      ...CAJA_SECA,
    });
    expect(sinVehiculo.datos.campo).toBe('vehiculo');
    const t = await m.DB.prepare("SELECT id FROM tickets WHERE tipo = 'espera_restaurante'").first<{
      id: string;
    }>();
    const msg = await m.DB.prepare('SELECT texto FROM ticket_mensajes WHERE ticket_id = ?')
      .bind(t?.id)
      .first<{ texto: string }>();
    expect(msg?.texto).toContain('Rubro: Restaurante');
    expect(msg?.texto).toContain('Dirección del negocio: Avenida Principal, local 3');
    expect(msg?.texto).toContain('Teléfono del negocio: +58 414 000 0002');
  });
});

describe('«Ciudades por abrir» y completar a los de antes (C-ESPERA-LUGAR-REAL)', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('cuenta clientes, conductores y negocios por ciudad real, ordenadas por demanda, sin contar dos veces', async () => {
    buzon();
    const m = mundo(ENV);
    for (const [i, punto] of [CAJA_SECA, CAJA_SECA].entries())
      await anotar(m, { tipo: 'comensal', correo: `cs${i}@ejemplo.com`, ...punto });
    await anotar(m, {
      tipo: 'repartidor',
      correo: 'moto@ejemplo.com',
      telefono: '+58 414 000 0004',
      vehiculo: 'moto',
      ...CAJA_SECA,
    });
    await anotar(m, {
      tipo: 'restaurante',
      correo: 'pizza@ejemplo.com',
      telefono: '+58 414 000 0005',
      negocio: 'Pizzería Ejemplo',
      rubro: 'restaurante',
      direccionNegocio: 'Avenida Principal, local 3',
      telefonoNegocio: '+58 414 000 0006',
      ...CAJA_SECA,
    });
    await anotar(m, { tipo: 'comensal', correo: 'nb@ejemplo.com', ...NUEVA_BOLIVIA });
    // Quien ya tiene cuenta lo cuenta su cuenta, no su anotación.
    await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Ana Pérez',
      correo: 'cs0@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'cliente',
    });
    const admin = await m.cuenta('admin');
    const r = await m.llamar('GET', '/datos/admin/espera-ciudades', undefined, admin.token);
    const [primera, segunda] = r.datos.ciudades;
    expect(primera).toMatchObject({
      ciudad: 'Caja Seca',
      clientes: 1,
      conductores: 1,
      negocios: 1,
    });
    expect(segunda).toMatchObject({ ciudad: 'Nueva Bolivia', estado: 'L', clientes: 1 });
    const lista = await m.llamar(
      'GET',
      `/datos/admin/espera-ciudades/personas?lugarId=${encodeURIComponent(primera.lugarId)}`,
      undefined,
      admin.token,
    );
    expect(lista.datos.anotados.map((a: { tipo: string }) => a.tipo).sort()).toEqual([
      'comensal',
      'repartidor',
      'restaurante',
    ]);
    expect(
      lista.datos.anotados.find((a: { tipo: string }) => a.tipo === 'restaurante'),
    ).toMatchObject({
      negocio: 'Pizzería Ejemplo',
      rubro: 'restaurante',
      direccionNegocio: 'Avenida Principal, local 3',
    });
  });

  it('completa la ciudad de los anotados de antes con su ubicación o con su cuenta; mirar no escribe', async () => {
    buzon();
    const m = mundo(ENV);
    await m.DB.prepare(
      `INSERT INTO lista_espera (id, tipo, nombre, correo, ciudad, lat, lng)
       VALUES ('viejo-1', 'comensal', 'Guiomara', 'g@ejemplo.com', 'Zulia Venezuela', 8.8472957, -71.6518713),
              ('viejo-2', 'comensal', 'Ender', 'e@ejemplo.com', 'Caja seca', NULL, NULL),
              ('viejo-3', 'comensal', 'Sin dato', 's@ejemplo.com', 'Algún lugar', NULL, NULL)`,
    ).run();
    const ender = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Ender Ejemplo',
      correo: 'e@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'cliente',
      lugar: {
        pais: 'VE',
        estado: 'V',
        municipio: 'Sucre',
        ciudad: 'Caja Seca',
        lugarId: 'gn:3646451',
        lat: 9.144,
        lng: -71.08,
      },
    });
    expect(ender.estado).toBe(201);
    const admin = await m.cuenta('admin');
    await m.llamar('GET', '/datos/admin/espera-ciudades', undefined, admin.token);
    expect(
      await m.DB.prepare('SELECT 1 FROM lista_espera WHERE lugar_id IS NOT NULL').first(),
    ).toBeNull();
    const r = await m.llamar('POST', '/datos/admin/lista-espera/completar', {}, admin.token);
    expect(r.datos).toMatchObject({ revisados: 3, porUbicacion: 1, porCuenta: 1, sinDato: 1 });
    const filas = await m.DB.prepare(
      'SELECT id, lugar_estado, lugar_ciudad, lugar_origen FROM lista_espera ORDER BY id',
    ).all();
    expect(filas.results[0]).toMatchObject({ lugar_estado: 'V', lugar_origen: 'ubicacion' });
    expect(filas.results[1]).toMatchObject({ lugar_ciudad: 'Caja Seca', lugar_origen: 'cuenta' });
    expect(filas.results[2]).toMatchObject({ lugar_estado: null });
  });
});

describe('al abrir una zona, el aviso sale solo con la confirmación del equipo (C-ESPERA-APERTURA)', () => {
  afterEach(() => {
    usarTransporteCorreo(null);
    vi.unstubAllGlobals();
  });

  it('abrir no avisa a nadie; quedan por avisar y los negocios y conductores, por contactar', async () => {
    const enviados = buzon();
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const m = mundo(ENV, { host: 'staging.tumbite.com' });
    await anotar(m, { tipo: 'comensal', correo: 'cli@ejemplo.com', ...CAJA_SECA });
    await anotar(m, {
      tipo: 'restaurante',
      correo: 'pizza@ejemplo.com',
      telefono: '+58 414 000 0005',
      negocio: 'Pizzería Ejemplo',
      rubro: 'restaurante',
      direccionNegocio: 'Avenida Principal, local 3',
      telefonoNegocio: '+58 414 000 0006',
      ...CAJA_SECA,
    });
    await anotar(m, {
      tipo: 'repartidor',
      correo: 'moto@ejemplo.com',
      telefono: '+58 414 000 0004',
      vehiculo: 'moto',
      ...CAJA_SECA,
    });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const antes = enviados.length;
    // La zona se abre (como al encenderla en Zonas) y corre el paso de los que esperan.
    await m.DB.prepare(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('VE-ZUL-CAJASECA', 'Caja Seca', 'VE', 'USD', 'America/Caracas', 9.15, -71.08, 10, 1)`,
    ).run();
    const abrir = await pasarEsperaAlAbrir(m.extra as never, m.DB, 'VE-ZUL-CAJASECA', false);
    expect(abrir).toMatchObject({ motivo: null });
    // Nadie recibió el aviso de apertura al abrir la zona.
    expect(enviados.slice(antes).some((x) => /ya llegó/.test(x.subject))).toBe(false);
    const res = await m.llamar('GET', '/datos/admin/aperturas', undefined, admin.token);
    expect(res.datos.aperturas).toEqual([
      expect.objectContaining({ zonaId: 'VE-ZUL-CAJASECA', porAvisar: 3, porContactar: 2 }),
    ]);
    const cont = await m.llamar(
      'GET',
      '/datos/admin/aperturas/VE-ZUL-CAJASECA/contactos',
      undefined,
      admin.token,
    );
    expect(cont.datos.contactos[0]).toMatchObject({
      tipo: 'negocio',
      negocio: 'Pizzería Ejemplo',
      rubro: 'Restaurante',
      direccion: 'Avenida Principal, local 3',
      telefonoNegocio: '+58 414 000 0006',
      contacto: 'pendiente',
    });
    expect(cont.datos.contactos[1]).toMatchObject({ tipo: 'conductor', vehiculo: 'moto' });

    // Sin confirmar no sale nada.
    expect(
      (await m.llamar('POST', '/datos/admin/aperturas/VE-ZUL-CAJASECA/avisar', {}, admin.token))
        .estado,
    ).toBe(400);
    const ok = await m.llamar(
      'POST',
      '/datos/admin/aperturas/VE-ZUL-CAJASECA/avisar',
      { confirmo: true },
      admin.token,
    );
    expect(ok.datos).toMatchObject({ avisados: 3, fallidos: 0, quedan: 0 });
    const aperturas = enviados.filter((x) =>
      /ya llegó a Caja Seca|Prueba piloto de Divoox en Caja Seca/.test(x.subject),
    );
    expect(aperturas.map((x) => x.to[0]?.address).sort()).toEqual([
      'cli@ejemplo.com',
      'moto@ejemplo.com',
      'pizza@ejemplo.com',
    ]);
    // Un segundo toque no manda nada.
    const otra = await m.llamar(
      'POST',
      '/datos/admin/aperturas/VE-ZUL-CAJASECA/avisar',
      { confirmo: true },
      admin.token,
    );
    expect(otra.datos).toMatchObject({ avisados: 0, quedan: 0 });
    expect(
      enviados.filter((x) =>
        /ya llegó a Caja Seca|Prueba piloto de Divoox en Caja Seca/.test(x.subject),
      ),
    ).toHaveLength(3);
    // El negocio se marca contactado.
    const marcar = await m.llamar(
      'PATCH',
      `/datos/admin/aperturas/pendientes/${cont.datos.contactos[0].id}`,
      { contactado: true },
      admin.token,
    );
    expect(marcar.estado).toBe(200);
    const despues = await m.llamar('GET', '/datos/admin/aperturas', undefined, admin.token);
    expect(despues.datos.aperturas[0]).toMatchObject({ porAvisar: 0, porContactar: 1 });
    // Ya con su zona abierta, Caja Seca deja de estar en «Ciudades por abrir».
    const porAbrir = await m.llamar('GET', '/datos/admin/espera-ciudades', undefined, admin.token);
    expect(porAbrir.datos.ciudades.map((x: { ciudad: string }) => x.ciudad)).not.toContain(
      'Caja Seca',
    );
  });
});
