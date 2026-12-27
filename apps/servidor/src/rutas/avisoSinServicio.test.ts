import { describe, expect, it } from 'vitest';
import { SERVICIOS_QUE_ABREN_LA_CIUDAD, otroServicioAbreLaCiudad } from '../ciudadSinAbrir';
import { type Afectado, consultar } from '../casosSoporte/consultas';
import { fichaKyc } from '../kycSimple';
import { darCarta, mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { veredictoTrabajo } from '../puedeTrabajar';
import { SERVICIOS_AL_MOMENTO, olvidarCatalogos } from './servicios';

/**
 * C-AVISO-SIN-SERVICIO (27 dic 2026, encargo de Gerencia: un conductor aprobado que se conecta donde su
 * servicio está cerrado se queda sin la barra y Driver le dice «Desliza y te conectas») — todos los
 * países. Cada caso mira LAS DOS respuestas que pinta Driver: el aviso (`que-te-falta`) y las tarjetas
 * con su barra (`panel-servicios`). Nunca salen el aviso y la barra a la vez.
 */
const GUACARA = { id: 'VE-GUACARA', nombre: 'Guacara', pais: 'VE', lat: 10.2264, lng: -67.8771 };
const VALENCIA = {
  id: 'VE-CAR-VALENCIA',
  nombre: 'Valencia',
  pais: 'VE',
  lat: 10.162,
  lng: -68.0077,
};
const NOVI = { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US', lat: 42.4806, lng: -83.4755 };
type Ciudad = typeof GUACARA;

async function escenario(ciudad: Ciudad, servicio: 'moto' | 'carro' = 'moto') {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  await m.cuenta('cliente', 'Cuenta que arranca la base');
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const crear = (z: Ciudad) =>
    q(
      `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, ?, 'USD', 'America/Caracas', ?, ?, 8, 1) ON CONFLICT(id) DO UPDATE SET activa = 1`,
      z.id,
      z.nombre,
      z.pais,
      z.lat,
      z.lng,
    );
  /** Solo estos servicios quedan abiertos en esa ciudad. */
  const abrir = async (z: Ciudad, ...abiertos: string[]) => {
    await crear(z);
    await q("UPDATE servicios_zona SET estado = 'proximamente' WHERE zona_id = ?", z.id);
    // La base no abre un servicio de pasajeros sin sus requisitos mínimos; aquí se prueba la ciudad, no
    // el alta del conductor: se ponen para abrir y se quitan después.
    for (const s of ['moto', 'carro'])
      for (const r of [
        'identidad',
        'antecedentes_pasajeros',
        'historial_manejo',
        'seguro_pasajeros',
      ])
        await q(
          'INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES (?, ?, 1)',
          s,
          r,
        );
    for (const s of abiertos) {
      await q("UPDATE servicios SET estado = 'disponible' WHERE id = ?", s);
      await q(
        `INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, ?, 'disponible')
         ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = 'disponible'`,
        z.id,
        s,
      );
    }
    await q("DELETE FROM servicio_requisitos WHERE servicio_id IN ('moto', 'carro')");
  };
  await crear(ciudad);
  const cond = await conductorDeMoto(m, ciudad, ciudad.id, servicio);
  await q('UPDATE usuarios SET zona_id = ? WHERE id = ?', ciudad.id, cond.id);
  await q('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', cond.id);
  const pedir = async (ruta: string) => (await m.llamar('GET', ruta, undefined, cond.token)).datos;
  /** Lo que ve en su inicio: ¿sale el aviso?, ¿qué tarjetas hay?, ¿se dibuja la barra? */
  const inicio = async () => {
    // Los servicios de cada ciudad se recuerdan un minuto; aquí cambian por debajo entre dos miradas (el
    // panel del equipo olvida esa memoria al guardar).
    olvidarCatalogos();
    const f = (await pedir('/datos/conductor/que-te-falta')) as {
      enEspera: boolean;
      recibeViajes: boolean;
      faltas: { clave: string }[];
    };
    const p = (await pedir('/datos/conductor/panel-servicios')) as {
      servicios: { servicioId: string; estado: string }[];
    };
    return {
      aviso: f.enEspera,
      recibe: f.recibeViajes,
      faltas: f.faltas.map((x) => x.clave),
      tarjetas: p.servicios.map((s) => s.servicioId),
      barra: p.servicios.some((s) => s.estado === 'desconectado'),
    };
  };
  const comercio = async (z: Ciudad, conCarta: boolean) => {
    const dueno = await m.cuenta('restaurante', 'Dueño de ejemplo');
    await q(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id) VALUES ('rest-ej', ?, 'Restaurante de ejemplo', 'aprobado', ?)",
      dueno.id,
      z.id,
    );
    if (conCarta) await darCarta(m.DB);
  };
  const vehiculo = (carroceria: string) =>
    q('UPDATE vehiculos SET carroceria = ? WHERE id = ?', carroceria, cond.vehiculo);
  return { m, q, cond, abrir, inicio, comercio, vehiculo };
}

describe('C-AVISO-SIN-SERVICIO', () => {
  it('moto en Guacara con Comida sin carta, Ambulancia y Camiones: no hay barra y sale el aviso', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(GUACARA, 'comida', 'ambulancia', 'camiones');
    await e.comercio(GUACARA, false);
    const i = await e.inicio();
    expect(i).toMatchObject({ aviso: true, recibe: false, tarjetas: [], barra: false });
    // Ningún paso de «trabajar hoy»: ni saldo, ni conectarse, ni un servicio por encender.
    for (const k of ['sin_saldo', 'desconectado', 'sin_servicio_encendido', 'sin_restaurantes'])
      expect(i.faltas).not.toContain(k);
  });

  it('con todo cerrado en su ciudad, también sale', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(GUACARA);
    expect(await e.inicio()).toMatchObject({ aviso: true, tarjetas: [], barra: false });
  });

  it.each([
    ['con todo cerrado', []],
    ['con Comida sin carta', ['comida']],
    ['con solo Ambulancia', ['ambulancia']],
  ])(
    'el equipo no pierde su tarea %s: a quien espera su ciudad sin habilitar, la ficha y la lista se lo siguen diciendo',
    async (_como, abiertos) => {
      const e = await escenario(NOVI);
      await e.abrir(NOVI, ...abiertos);
      const admin = await e.m.cuenta('admin', 'Soporte Divoox');
      const luces = async () => {
        const id = e.cond.id;
        const lista = (
          await e.m.llamar(
            'GET',
            `/datos/admin/conductores/luces?ids=${id}`,
            undefined,
            admin.token,
          )
        ).datos.luces[id] as { enEspera: boolean; faltan: { clave: string; quien: string }[] };
        const ficha = (await fichaKyc(e.m.DB, id)).luz;
        expect(lista.faltan).toEqual(ficha.faltan);
        return lista;
      };
      // Ya habilitado: por ese lado solo espera su ciudad.
      const tarea = { clave: 'servicio', quien: 'equipo' };
      const antes = await luces();
      expect(antes.enEspera).toBe(true);
      expect(antes.faltan).not.toContainEqual(tarea);
      await e.q("UPDATE habilitaciones SET estado = 'pendiente' WHERE conductor_id = ?", e.cond.id);
      const despues = await luces();
      expect(despues.enEspera).toBe(true);
      expect(despues.faltan).toEqual(expect.arrayContaining([...antes.faltan, tarea]));
      // A él no se le enseña: no es un paso suyo, y su ciudad todavía no abre.
      const suyo = await e.inicio();
      expect(suyo.aviso).toBe(true);
      expect(suyo.faltas).not.toContain('sin_habilitacion');
    },
  );

  it('al Gerente que pregunta por él se le dice el motivo: su ciudad no abre y, si falta, habilitarlo', async () => {
    const e = await escenario(NOVI);
    await e.abrir(NOVI);
    const p = { id: e.cond.id, rol: 'repartidor', zonaId: NOVI.id } as Afectado;
    const dice = async (i: 'es' | 'en') => JSON.stringify(await consultar(e.m.DB, p, ['saldo'], i));
    expect(await dice('es')).toContain('su ciudad todavía no abre');
    expect(await dice('en')).toContain('their city is not open yet');
    expect(await dice('es')).not.toContain('no está habilitado');
    await e.q("UPDATE habilitaciones SET estado = 'pendiente' WHERE conductor_id = ?", e.cond.id);
    expect(await dice('es')).toMatch(
      /su ciudad todavía no abre; no está habilitado para el servicio/,
    );
  });

  it('camionero donde solo está abierto Camiones: NO sale el aviso (él sí tiene su servicio)', async () => {
    const e = await escenario(GUACARA, 'carro');
    await e.vehiculo('camion_350');
    await e.abrir(GUACARA, 'comida', 'camiones');
    expect((await e.inicio()).aviso).toBe(false);
    // Con Camiones cerrado ahí, tampoco tiene nada: sí sale.
    await e.abrir(GUACARA, 'comida');
    expect((await e.inicio()).aviso).toBe(true);
  });

  it('un carro común donde solo está abierto Camiones sí ve el aviso', async () => {
    const e = await escenario(GUACARA, 'carro');
    await e.abrir(GUACARA, 'camiones');
    expect(await e.inicio()).toMatchObject({ aviso: true, barra: false });
  });

  it('el dueño de una ambulancia donde Ambulancia está abierta no lo ve', async () => {
    const e = await escenario(GUACARA, 'carro');
    await e.vehiculo('ambulancia');
    await e.abrir(GUACARA, 'ambulancia');
    expect((await e.inicio()).aviso).toBe(false);
  });

  it('ciudad con Comida y carta de verdad: tiene su tarjeta y no sale el aviso', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(GUACARA, 'comida');
    await e.comercio(GUACARA, true);
    const i = await e.inicio();
    expect(i.aviso).toBe(false);
    expect(i.tarjetas).toContain('comida');
  });

  it('con Moto abierta en su ciudad tiene la barra, nunca el aviso', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(GUACARA, 'comida', 'moto', 'camiones');
    expect(await e.inicio()).toMatchObject({ aviso: false, barra: true });
  });

  it('Novi: con Carro abierto, la barra; solo para pruebas, la cuenta de prueba la conserva y la real ve el aviso', async () => {
    const e = await escenario(NOVI, 'carro');
    await e.abrir(NOVI, 'comida', 'carro');
    expect(await e.inicio()).toMatchObject({ aviso: false, barra: true });
    await e.abrir(NOVI, 'comida');
    await e.q("INSERT INTO servicios_prueba (servicio_id, zona_id) VALUES ('carro', ?)", NOVI.id);
    await e.q('UPDATE usuarios SET es_prueba = 1 WHERE id = ?', e.cond.id);
    expect(await e.inicio()).toMatchObject({ aviso: false });
    await e.q('UPDATE usuarios SET es_prueba = 0 WHERE id = ?', e.cond.id);
    expect((await e.inicio()).aviso).toBe(true);
  });

  it('de Guacara a Valencia: el aviso es de su ciudad; con Valencia como su ciudad tiene la barra', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(VALENCIA, 'comida', 'moto');
    await e.abrir(GUACARA, 'comida', 'camiones');
    // Se acercó con la app abierta, sin haber cambiado de ciudad: su ciudad sigue siendo Guacara.
    await e.q(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      VALENCIA.lat,
      VALENCIA.lng,
      e.cond.id,
    );
    expect(await e.inicio()).toMatchObject({ aviso: true, barra: false });
    // Cambia su ciudad desde Driver (la ruta de siempre): el aviso se va y vuelve la barra.
    const r = await e.m.llamar(
      'PUT',
      '/datos/conductor/ciudad',
      { zonaId: VALENCIA.id },
      e.cond.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await e.inicio()).toMatchObject({ aviso: false, barra: true });
  });

  it('un servicio programado para más tarde o que ya terminó no abre la ciudad', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(GUACARA, 'moto');
    await e.q(
      "UPDATE servicios_zona SET activo_desde = datetime('now', '+1 day') WHERE zona_id = ? AND servicio_id = 'moto'",
      GUACARA.id,
    );
    expect(await e.inicio()).toMatchObject({ aviso: true, barra: false });
  });

  it('con la ficha en la ciudad de fábrica y su cuenta en otra, el aviso mira la misma ciudad que sus tarjetas', async () => {
    const MIAMI = { id: 'US-FL-MIAMI', nombre: 'Miami', pais: 'US', lat: 25.7617, lng: -80.1918 };
    const e = await escenario(GUACARA);
    await e.q(
      'UPDATE repartidores SET zona_id = ?, ciudad_elegida_en = NULL, lat = ?, lng = ? WHERE usuario_id = ?',
      MIAMI.id,
      GUACARA.lat,
      GUACARA.lng,
      e.cond.id,
    );
    // Su ciudad (Guacara) abierta y Miami cerrada: tiene su barra, nunca el aviso encima.
    await e.abrir(MIAMI);
    await e.abrir(GUACARA, 'moto');
    expect(await e.inicio()).toMatchObject({ aviso: false, barra: true });
    // Al revés: Miami abierta no le sirve de nada, en su ciudad no hay nada que conectar.
    await e.abrir(GUACARA);
    await e.abrir(MIAMI, 'moto');
    expect(await e.inicio()).toMatchObject({ aviso: true, barra: false });
  });

  it('un servicio oculto y marcado solo para pruebas no quita el aviso: tampoco tiene tarjeta', async () => {
    const e = await escenario(NOVI, 'carro');
    await e.abrir(NOVI, 'comida');
    await e.q("INSERT INTO servicios_prueba (servicio_id, zona_id) VALUES ('carro', ?)", NOVI.id);
    await e.q('UPDATE usuarios SET es_prueba = 1 WHERE id = ?', e.cond.id);
    expect((await e.inicio()).aviso).toBe(false);
    await e.q("UPDATE servicios SET estado = 'oculto' WHERE id = 'carro'");
    expect(await e.inicio()).toMatchObject({ aviso: true, barra: false });
  });

  it('un servicio abierto solo para pruebas no le cuenta al revisor de la tienda, igual que en sus tarjetas', async () => {
    const e = await escenario(NOVI, 'carro');
    await e.abrir(NOVI, 'comida');
    await e.q("INSERT INTO servicios_prueba (servicio_id, zona_id) VALUES ('carro', ?)", NOVI.id);
    await e.q('UPDATE usuarios SET es_prueba = 1 WHERE id = ?', e.cond.id);
    expect((await e.inicio()).aviso).toBe(false);
    await e.q(
      "INSERT INTO revisores (correo, rol) SELECT correo, 'repartidor' FROM usuarios WHERE id = ?",
      e.cond.id,
    );
    expect(await e.inicio()).toMatchObject({ aviso: true, barra: false });
  });

  it('al abrir Moto se avisa aunque la ciudad tenga otro servicio que ya no funciona (horario vencido o apagado en general)', async () => {
    for (const caso of ['vencido', 'apagado', 'abierto'] as const) {
      const e = await escenario(GUACARA);
      await e.abrir(GUACARA, 'envios', 'moto');
      await e.q(
        "UPDATE servicios_zona SET estado = 'proximamente' WHERE zona_id = ? AND servicio_id = 'moto'",
        GUACARA.id,
      );
      if (caso === 'vencido')
        await e.q(
          "UPDATE servicios_zona SET activo_hasta = datetime('now', '-1 day') WHERE zona_id = ? AND servicio_id = 'envios'",
          GUACARA.id,
        );
      if (caso === 'apagado')
        await e.q("UPDATE servicios SET estado = 'proximamente' WHERE id = 'envios'");
      expect(await otroServicioAbreLaCiudad(e.m.DB, GUACARA.id, 'moto'), caso).toBe(
        caso === 'abierto',
      );
    }
  });

  it('un comercio sin carta no cuenta como trabajo de Comida en la regla de «puede trabajar»', async () => {
    const e = await escenario(GUACARA);
    await e.abrir(GUACARA, 'comida');
    await e.q(
      "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'comida', 'aprobada', '')",
      e.cond.id,
    );
    await e.q('DELETE FROM servicio_vehiculo_requisitos');
    await e.comercio(GUACARA, false);
    const sin = await veredictoTrabajo(e.m.DB, e.cond.id);
    expect(sin).toMatchObject({ aptos: ['comida'], servicios: [], sinComercios: true });
    await darCarta(e.m.DB);
    expect(await veredictoTrabajo(e.m.DB, e.cond.id)).toMatchObject({
      servicios: ['comida'],
      sinComercios: false,
    });
  });

  it('lo que abre una ciudad son los servicios de la barra de Driver, sin Comida: una sola lista', () => {
    expect([...SERVICIOS_QUE_ABREN_LA_CIUDAD].sort()).toEqual(
      SERVICIOS_AL_MOMENTO.filter((s) => s !== 'comida').sort(),
    );
  });
});
