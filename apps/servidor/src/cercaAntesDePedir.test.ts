import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CUADRO_GRADOS,
  CUADRO_GRUESO_GRADOS,
  type CercaRespuesta,
  PUNTOS_MAXIMOS_CERCA,
  leerCerca,
  minutosCerca,
  redondearPuntoCerca,
} from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { vueltaAvisame } from './sinConductoresCerca';
import { SQL_LIBRES_CERCA, ajustesCercaDeValor } from './cercaAntesDePedir';
import { olvidarPorBase } from './recordarPorBase';

/**
 * C-CERCA-ANTES-DE-PEDIR (30 dic 2026, diseño aprobado por Richard) — todos los países. Las motos y los
 * carros libres cerca, antes de pedir. Comprobado en ROJO quitando cada cosa por separado: la exclusión
 * de ocupados (contaba al que lleva un viaje), la de quien tiene una oferta sonando, el redondeo (salía
 * la posición exacta) y el identificador (con `id` en la respuesta falla «nada personal»).
 */
afterEach(() => vi.unstubAllGlobals());
type M = ReturnType<typeof mundo>;

const AQUI = { lat: 25.7617, lng: -80.1918 };
const alNorte = (km: number) => ({ lat: AQUI.lat + km / 111, lng: AQUI.lng });
const RUTA = `/datos/viajes/cerca?lat=${AQUI.lat}&lng=${AQUI.lng}`;

async function escenario() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const s of ['moto', 'carro']) {
    await m.llamar('PUT', `/datos/admin/servicios/${s}`, { estado: 'disponible' }, admin.token);
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${s}/zonas/US-FL-MIAMI`,
      { estado: 'disponible' },
      admin.token,
    );
  }
  const mirar = async (ruta = RUTA, token?: string) => {
    olvidarPorBase(m.DB);
    const r = await m.llamar('GET', ruta, undefined, token);
    expect(r.estado).toBe(200);
    return r.datos as CercaRespuesta;
  };
  const persona = await m.cuenta('cliente', 'Vera Visitante');
  /** Lo mismo con una cuenta (con sesión llegan los puntos), exigiendo que haya datos. */
  const ver = async (ruta?: string, token = persona.token) => {
    const c = leerCerca(await mirar(ruta, token));
    expect(c).not.toBeNull();
    return c!;
  };
  return { m, admin, persona, mirar, ver };
}
const moto = (m: M, km: number) => conductorDeMoto(m, alNorte(km), 'US-FL-MIAMI', 'moto');
const carro = (m: M, km: number) => conductorDeMoto(m, alNorte(km), 'US-FL-MIAMI', 'carro');

/** Donde rige el prepago: Divoox cobra el 10 % y el viaje más barato cuesta 8 dólares. */
async function conPrepago() {
  const e = await escenario();
  const { m, admin } = e;
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  await m.DB.prepare(
    `INSERT INTO politicas_financieras (id, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
     VALUES ('pol-cerca', 'ride', 'conductor', 'US', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', datetime('now', '-1 day'), 1)`,
  ).run();
  let n = 0;
  const recargar = (id: string, monto: number) =>
    m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?1, ?2, 'prepago', 'US', 'USD', ?3, 'recarga', ?1)",
    )
      .bind(`cerca-rec-${++n}`, id, monto)
      .run();
  // Sin crédito en esta ciudad: aquí se mira el saldo.
  await m.DB.prepare(
    "INSERT INTO credito_conductor_ciudad (zona_id, limite) VALUES ('US-FL-MIAMI', 0)",
  ).run();
  return { ...e, recargar };
}

describe('C-CERCA-ANTES-DE-PEDIR: cuántos hay y en cuánto llegan', () => {
  it('cuántas motos y carros libres hay y en cuántos minutos llega el más cercano', async () => {
    const { m, ver } = await escenario();
    await moto(m, 0.5);
    await moto(m, 2);
    await carro(m, 3);
    const c = await ver();
    expect(c.moto).toMatchObject({ abierto: true, cuantos: 2 });
    expect(c.carro).toMatchObject({ abierto: true, cuantos: 1 });
    // 0,5 km en recta son 0,65 km de calle: algo menos de dos minutos a 25 km/h.
    expect(c.moto.minutos).toBe(2);
    expect(c.carro.minutos).toBe(minutosCerca(c.carro.puntos[0]!, AQUI));
    expect(c.carro.minutos).toBeGreaterThanOrEqual(8);
  });

  it('un ocupado no sale: ni con un viaje en curso, ni con una oferta sonando', async () => {
    const { m, admin, ver } = await escenario();
    const conViaje = await moto(m, 0.5);
    const conOferta = await moto(m, 1);
    await moto(m, 2);
    expect((await ver()).moto.cuantos).toBe(3);
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(conViaje.id)
      .run();
    expect((await ver()).moto.cuantos).toBe(2);
    // Una oferta de verdad: pasajero, tarifa, cotización y viaje; el despacho la hace sonar.
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      {
        servicio: 'moto',
        zona: 'US-FL-MIAMI',
        tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
        motivo: 'Tarifa de prueba',
      },
      admin.token,
    );
    const cliente = await m.cuenta('cliente', 'Paula Pasajera');
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: { ...AQUI, direccion: 'Punto de recogida' },
        destino: { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' },
      },
      cliente.token,
    );
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      cliente.token,
    );
    expect(v.estado).toBe(201);
    const sonando = await m.DB.prepare(
      "SELECT conductor_id FROM ofertas_operacion WHERE estado = 'ofrecida'",
    ).all<{ conductor_id: string }>();
    expect(sonando.results.map((x) => x.conductor_id)).toEqual([conOferta.id]);
    expect((await ver()).moto.cuantos).toBe(1);
  });

  it('desconectado, con la ubicación vieja o más lejos que el techo del despacho: no sale', async () => {
    const { m, ver } = await escenario();
    const a = await moto(m, 1);
    const b = await moto(m, 1.5);
    await moto(m, 7.5); // el techo de Moto es 7 km
    await carro(m, 9.5); // el de Carro, 10
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(a.id)
      .run();
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-9 minutes') WHERE usuario_id = ?",
    )
      .bind(b.id)
      .run();
    const c = await ver();
    expect(c.moto).toEqual({ abierto: true, cuantos: 0, minutos: null, puntos: [] });
    expect(c.carro.cuantos).toBe(1);
  });

  it('un conductor que abre la app de pasajero no se cuenta a sí mismo', async () => {
    const { m, ver } = await escenario();
    const yo = await moto(m, 0.3);
    await moto(m, 2);
    expect((await ver()).moto.cuantos).toBe(2);
    expect((await ver(RUTA, yo.token)).moto.cuantos).toBe(1);
  });

  it('un servicio que no está abierto en la ciudad se dice cerrado, no «ninguna libre»', async () => {
    const { m, admin, ver } = await escenario();
    await carro(m, 1);
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
      { estado: 'suspendido' },
      admin.token,
    );
    const c = await ver();
    expect(c.moto).toMatchObject({ abierto: true, cuantos: 0 });
    expect(c.carro).toEqual({ abierto: false, cuantos: 0, minutos: null, puntos: [] });
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: «libre» es a quien el despacho le ofrecería el viaje', () => {
  const vehiculo = (m: M, id: string, campos: string) =>
    m.DB.prepare(`UPDATE vehiculos SET ${campos} WHERE id = ?`).bind(id).run();

  it('una pick-up no cuenta como carro ni una motocarga como moto', async () => {
    const { m, ver } = await escenario();
    await moto(m, 1);
    await carro(m, 1);
    const carga = await moto(m, 0.5);
    const pickup = await carro(m, 0.5);
    await vehiculo(m, carga.vehiculo, "carroceria = 'motocarga'");
    await vehiculo(m, pickup.vehiculo, "carroceria = 'pickup'");
    const c = await ver();
    expect(c.moto.cuantos).toBe(1);
    expect(c.carro.cuantos).toBe(1);
  });

  it('un Comfort o Premium que apagó los viajes estándar no cuenta; encendido, sí', async () => {
    const { m, ver } = await escenario();
    const premium = await carro(m, 0.5);
    await vehiculo(m, premium.vehiculo, "categoria = 'premium', acepta_menores = 0");
    expect((await ver()).carro.cuantos).toBe(0);
    await vehiculo(m, premium.vehiculo, 'acepta_menores = 1');
    expect((await ver()).carro.cuantos).toBe(1);
  });

  it('sin saldo ni crédito para la comisión del viaje más barato no cuenta (igual no recibiría la oferta)', async () => {
    const { m, ver, recargar } = await conPrepago();
    const pobre = await moto(m, 0.5);
    const justo = await moto(m, 1);
    await recargar(pobre.id, 79);
    await recargar(justo.id, 80);
    expect((await ver()).moto.cuantos).toBe(1);
    // Con el crédito de su ciudad le alcanza (la misma regla del despacho).
    await m.DB.prepare('UPDATE credito_conductor_ciudad SET limite = 500').run();
    expect((await ver()).moto.cuantos).toBe(2);
  });

  it('con cotización, la comisión es la de ESE viaje; la cotización de otra persona no vale', async () => {
    const { m, persona, ver, recargar } = await conPrepago();
    const justo = await moto(m, 1);
    await recargar(justo.id, 100);
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: { ...AQUI, direccion: 'Punto de recogida' },
        destino: { lat: 25.9, lng: -80.13, direccion: 'Destino del viaje' },
      },
      persona.token,
    );
    expect(cot.datos.cotizacion.total).toBeGreaterThan(1500);
    const con = `${RUTA}&cotizaciones=${cot.datos.cotizacion.id}`;
    expect((await ver()).moto.cuantos).toBe(1);
    expect((await ver(con)).moto.cuantos).toBe(0);
    const otra = await m.cuenta('cliente', 'Olga Otra');
    expect((await ver(con, otra.token)).moto.cuantos).toBe(1);
  });

  it('«Avísame» espera a que haya uno LIBRE de verdad: ni ocupado, ni sin saldo, ni con la pantalla apagada se calla', async () => {
    const { m, admin, persona, recargar } = await conPrepago();
    const c = await moto(m, 1);
    await m.llamar(
      'POST',
      '/datos/viajes/avisame',
      { servicio: 'moto', origen: AQUI },
      persona.token,
    );
    const vuelta = () => {
      olvidarPorBase(m.DB);
      return vueltaAvisame({} as never, m.DB);
    };
    expect(await vuelta()).toBe(0);
    await recargar(c.id, 5000);
    await m.DB.prepare(
      "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
    )
      .bind(c.id)
      .run();
    expect(await vuelta()).toBe(0);
    await m.DB.prepare('DELETE FROM conductor_ocupacion').run();
    // El interruptor apaga la pantalla, no la promesa que ya se le hizo a la persona.
    await m.llamar(
      'PUT',
      '/datos/admin/cerca-antes-de-pedir',
      { encendido: false, zonasApagadas: [] },
      admin.token,
    );
    expect(await vuelta()).toBe(1);
    expect(await vuelta()).toBe(0);
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: nada que permita saber quién es ni dónde está', () => {
  it('la respuesta solo lleva números y puntos: ni identificador, ni nombre, ni placa, ni celular', async () => {
    const { m, persona } = await escenario();
    const c = await moto(m, 1);
    await moto(m, 2);
    await m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
      .bind('+13055550144', c.id)
      .run();
    const r = await m.crudo(RUTA, { headers: { authorization: `Bearer ${persona.token}` } });
    const texto = await r.text();
    const placa = await m.DB.prepare('SELECT placa FROM vehiculos WHERE id = ?')
      .bind(c.vehiculo)
      .first<{ placa: string }>();
    for (const dato of [c.id, c.vehiculo, 'Conductor', '3055550144', placa!.placa, 'Yamaha'])
      expect(texto).not.toContain(dato);
    const d = JSON.parse(texto) as Record<string, Record<string, unknown>>;
    expect(Object.keys(d).sort()).toEqual(['activo', 'carro', 'moto']);
    expect(Object.keys(d.moto!).sort()).toEqual(['abierto', 'cuantos', 'minutos', 'puntos']);
    expect(d.moto!.puntos).toHaveLength(2);
    for (const p of d.moto!.puntos as object[])
      expect(Object.keys(p).sort()).toEqual(['lat', 'lng']);
  });

  it('el punto es el centro de un cuadro de 100 a 200 metros, nunca la posición exacta', async () => {
    const { m, ver } = await escenario();
    const exacto = { lat: 25.768123, lng: -80.193456 };
    await conductorDeMoto(m, exacto, 'US-FL-MIAMI', 'moto');
    await moto(m, 3);
    const p = (await ver()).moto.puntos.find((x) => x.lng !== redondearPuntoCerca(AQUI).lng)!;
    expect(p).toEqual(redondearPuntoCerca(exacto));
    expect(p).not.toEqual(exacto);
    // Dos posiciones distintas del mismo cuadro dan el mismo punto: moverse una cuadra no se nota.
    expect(redondearPuntoCerca({ lat: p.lat + 0.0006, lng: p.lng - 0.0006 })).toEqual(p);
    const metros = CUADRO_GRADOS * 111_000;
    expect(metros).toBeGreaterThanOrEqual(100);
    expect(metros).toBeLessThanOrEqual(200);
  });

  it('sin sesión: cuántos y en cuántos minutos, ningún punto', async () => {
    const { m, mirar } = await escenario();
    await moto(m, 0.5);
    await moto(m, 2);
    const c = leerCerca(await mirar())!;
    expect(c.moto.cuantos).toBe(2);
    expect(c.moto.minutos).toBeGreaterThanOrEqual(1);
    expect(c.moto.puntos).toEqual([]);
    expect(c.carro.puntos).toEqual([]);
  });

  it('un solo conductor en el área: su punto es el centro de un cuadro de unos 500 metros', async () => {
    const { m, ver } = await escenario();
    const donde = alNorte(1.2);
    await conductorDeMoto(m, donde, 'US-FL-MIAMI', 'moto');
    const grueso = redondearPuntoCerca(donde, CUADRO_GRUESO_GRADOS);
    const c = await ver();
    expect(c.moto.puntos).toEqual([grueso]);
    // Los minutos salen del mismo punto grueso: no dicen más que el dibujo.
    expect(c.moto.minutos).toBe(minutosCerca(grueso, AQUI));
    expect(CUADRO_GRUESO_GRADOS * 111_000).toBeGreaterThanOrEqual(480);
    await moto(m, 2);
    expect((await ver()).moto.puntos).toContainEqual(redondearPuntoCerca(donde));
  });

  it('el límite por minuto es de la cuenta: entrar otra vez no da otras treinta', async () => {
    const { m } = await escenario();
    const correo = 'limite-cerca@ejemplo.com';
    const alta = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Lía Límite',
      correo,
      clave: 'clave-segura-1',
      rol: 'cliente',
    });
    const otra = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo,
      clave: 'clave-segura-1',
    });
    expect(otra.datos.token).toBeTruthy();
    expect(otra.datos.token).not.toBe(alta.datos.token);
    const estados: number[] = [];
    for (let i = 0; i < 31; i++)
      estados.push(
        (await m.llamar('GET', RUTA, undefined, i % 2 ? alta.datos.token : otra.datos.token))
          .estado,
      );
    expect(estados.slice(0, 30).every((e) => e === 200)).toBe(true);
    expect(estados[30]).toBe(429);
  });

  it('los minutos salen del punto redondeado: moverse dentro del cuadro no cambia nada', async () => {
    const { m, persona, mirar } = await escenario();
    const centro = redondearPuntoCerca(alNorte(1.2));
    const c = await conductorDeMoto(m, centro, 'US-FL-MIAMI', 'moto');
    await moto(m, 3);
    const antes = await mirar(RUTA, persona.token);
    await m.DB.prepare('UPDATE repartidores SET lat = ?, lng = ? WHERE usuario_id = ?')
      .bind(centro.lat + 0.0007, centro.lng + 0.0007, c.id)
      .run();
    expect(await mirar(RUTA, persona.token)).toEqual(antes);
  });

  it('como mucho diez puntos, sin repetir y en orden de lugar (no de conductor)', async () => {
    const { m, ver } = await escenario();
    for (let i = 0; i < 13; i++) await moto(m, 0.4 + i * 0.4);
    // Dos más en el mismo cuadro que otra: se cuentan, pero no agregan un punto.
    await moto(m, 0.4);
    const { moto: r } = await ver();
    expect(r.cuantos).toBe(14);
    expect(r.puntos).toHaveLength(PUNTOS_MAXIMOS_CERCA);
    expect(new Set(r.puntos.map((p) => `${p.lat},${p.lng}`)).size).toBe(PUNTOS_MAXIMOS_CERCA);
    expect([...r.puntos].sort((a, b) => a.lat - b.lat || a.lng - b.lng)).toEqual(r.puntos);
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: barato y sin estorbar', () => {
  it('sin punto, con un punto raro o sin cobertura: apagado, nunca un error', async () => {
    const { mirar } = await escenario();
    for (const q of ['', '?lat=25.7', '?lat=abc&lng=1', '?lat=95&lng=1', '?lat=0.1&lng=-140'])
      expect(await mirar(`/datos/viajes/cerca${q}`)).toEqual({ activo: false });
  });

  it('un solo viaje a la base para los dos servicios, y los vecinos del cuadro comparten la lectura', async () => {
    const { m, ver } = await escenario();
    await moto(m, 1);
    await ver();
    olvidarPorBase(m.DB);
    const lotes = vi.spyOn(m.DB, 'batch');
    const sueltas = vi.spyOn(m.DB, 'prepare');
    const pedir = async (lat: number) =>
      (await m.crudo(`/datos/viajes/cerca?lat=${lat}&lng=${AQUI.lng}`, {})).text();
    await pedir(25.7617);
    const conductores = () =>
      sueltas.mock.calls.filter(([s]) => String(s).includes('conductores_elegibles')).length;
    expect(conductores()).toBe(1);
    expect(lotes.mock.calls.length).toBeLessThanOrEqual(1);
    await pedir(25.7655);
    expect(conductores()).toBe(1);
    const escrituras = sueltas.mock.calls.filter(([s]) =>
      /^\s*(INSERT|UPDATE|DELETE|REPLACE)/i.test(String(s)),
    );
    expect(escrituras).toEqual([]);
  });

  it('el saldo de un conductor se lee una vez por minuto, aunque lo miren desde varios sitios', async () => {
    const { m, ver, recargar } = await conPrepago();
    const c = await moto(m, 1);
    await recargar(c.id, 5000);
    await ver();
    olvidarPorBase(m.DB);
    const sueltas = vi.spyOn(m.DB, 'prepare');
    const desde = (lat: number) => m.crudo(`/datos/viajes/cerca?lat=${lat}&lng=${AQUI.lng}`, {});
    await desde(25.7617);
    await desde(25.7117);
    const leyo = (que: string) =>
      sueltas.mock.calls.filter(([s]) => String(s).includes(que)).length;
    expect(leyo('conductores_elegibles')).toBe(2);
    expect(leyo('FROM json_each(?1) pg')).toBe(1);
  });

  it('la lectura entra por un índice de los conductores, no recorre la tabla', async () => {
    const { m } = await escenario();
    const { results } = await m.DB.prepare(`EXPLAIN QUERY PLAN ${SQL_LIBRES_CERCA}`)
      .bind('US-FL-MIAMI', '-3 minutes', 25, 26, -81, -80, 6, 0, 25.7, 25.7, -80.1, -80.1)
      .all<{ detail: string }>();
    const plan = results.map((r) => r.detail);
    expect(plan.some((d) => /SEARCH d USING (COVERING )?INDEX repartidores_/.test(d))).toBe(true);
    expect(plan.filter((d) => /SCAN (d|u|v|h|tv|c|o|f)\b/.test(d))).toEqual([]);
    // `p` es el renglón constante de la categoría pedida en `reglasDeVehiculo`, no una tabla.
    expect(plan.filter((d) => /SCAN p\b/.test(d)).length).toBeLessThanOrEqual(1);
  });

  it('el equipo lo apaga al momento, del todo o en una ciudad, y queda anotado', async () => {
    const { m, admin, mirar } = await escenario();
    await moto(m, 1);
    expect((await mirar()).activo).toBe(true);
    const poner = (cuerpo: unknown, token = admin.token) =>
      m.llamar('PUT', '/datos/admin/cerca-antes-de-pedir', cuerpo, token);
    expect((await poner({ encendido: false, zonasApagadas: [] })).estado).toBe(200);
    expect(await mirar()).toEqual({ activo: false });
    await poner({ encendido: true, zonasApagadas: ['US-FL-MIAMI'] });
    expect(await mirar()).toEqual({ activo: false });
    await poner({ encendido: true, zonasApagadas: [] });
    expect((await mirar()).activo).toBe(true);
    const leido = await m.llamar(
      'GET',
      '/datos/admin/cerca-antes-de-pedir',
      undefined,
      admin.token,
    );
    expect(leido.datos).toMatchObject({ encendido: true, zonasApagadas: [] });
    const f = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'cerca_antes_de_pedir.cambiar'",
    ).first<{ n: number }>();
    expect(Number(f?.n)).toBe(3);
    const cliente = await m.cuenta('cliente', 'Paula Pasajera');
    expect((await poner({ encendido: false, zonasApagadas: [] }, cliente.token)).estado).toBe(403);
  });

  it('de fábrica está encendido; un ajuste ilegible no lo apaga', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(ajustesCercaDeValor(null).encendido).toBe(true);
    expect(ajustesCercaDeValor('{mal').encendido).toBe(true);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it('lleva límite de consultas por cuenta y por red, y lee en la base del lugar que se mira', () => {
    const app = readFileSync(join(import.meta.dirname, 'app.ts'), 'utf8');
    expect(app).toMatch(/app\.use\('\/datos\/viajes\/cerca', limiteIntentos\(/);
    expect(app.indexOf("app.route('/datos', cercaRutas)")).toBeLessThan(
      app.indexOf("app.route('/datos', viajesPasajero)"),
    );
    const celdas = readFileSync(join(import.meta.dirname, 'celdas.ts'), 'utf8');
    expect(celdas).toMatch(/CATALOGO_POR_PUNTO = new Set\(\[[^\]]*'\/datos\/viajes\/cerca'/);
  });
});
