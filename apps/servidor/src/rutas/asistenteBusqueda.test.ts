import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { ASISTENTE_TOPE_MICRO, revisarRedaccion } from '../asistenteBusquedaIa';
import { hoy, usarModeloCamila } from '../camila/modelo';

/**
 * C-ASISTENTE-BUSQUEDA (14 dic 2026, Richard por Gerencia) — todos los países. El caso real de
 * Valencia: un viaje en CARRO, un solo carro conectado que lo rechaza a los 20 segundos y veinte motos
 * conectadas. El pasajero estuvo más de seis minutos «buscando» sin que nadie le dijera nada. Ahora, en
 * menos de un minuto, Camila le dice que no hay carros libres y le ofrece pedir una moto con el precio
 * que da el SERVIDOR; con un toque, el viaje nuevo sale con ese precio exacto. Si el modelo falla o no
 * hay llave, el mensaje fijo sale igual: el pasajero nunca se queda sin aviso.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const CERCA = { lat: 25.7627, lng: -80.1908 };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const ES = { 'x-idioma': 'es' };

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
});

async function ciudad(conModelo = false) {
  const m = mundo(conModelo ? { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' } : {}, {
    host: 'staging.tumbite.com',
  });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero Uno');
  for (const [servicio, tarifa] of [
    ['moto', { base: 150, porKm: 60, porMinuto: 12, minimo: 400 }],
    ['carro', { base: 300, porKm: 120, porMinuto: 25, minimo: 800 }],
  ] as const) {
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${servicio}`,
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'PUT',
      `/datos/admin/servicios/${servicio}/zonas/${ZONA}`,
      { estado: 'disponible' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/admin/viajes/tarifas',
      { servicio, zona: ZONA, tarifa, motivo: 'Tarifa de prueba' },
      admin.token,
    );
  }
  return { m, admin, cliente };
}

/** El viaje lleva `segundos` buscando (el reloj de la prueba no avanza solo). */
async function buscandoHace(m: ReturnType<typeof mundo>, op: string, segundos: number) {
  await m.DB.prepare(
    "UPDATE eventos_operacion SET creado_en = datetime('now', ?) WHERE operacion_id = ? AND estado_nuevo = 'buscando'",
  )
    .bind(`-${segundos} seconds`, op)
    .run();
  await m.DB.prepare("UPDATE operaciones SET creado_en = datetime('now', ?) WHERE id = ?")
    .bind(`-${segundos} seconds`, op)
    .run();
  // Lo que se midió antes ya no vale (en la vida real, pasan los 25 segundos).
  await m.DB.prepare(
    "UPDATE asistente_busqueda SET medido_en = datetime('now', '-1 hour') WHERE operacion_id = ?",
  )
    .bind(op)
    .run();
}

type Asistente = {
  id: string;
  mensaje: string;
  motivo: string;
  acciones: {
    accion: string;
    texto: string;
    cotizacionId?: string;
    servicio?: string;
    total?: number;
  }[];
};

describe('C-ASISTENTE-BUSQUEDA: el caso real (un carro que rechaza, veinte motos)', () => {
  it('antes del minuto le ofrece una moto con el precio del servidor, y el toque pide ese viaje', async () => {
    // El modelo «se cae»: el aviso tiene que salir igual, con la plantilla fija.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('caído', { status: 503 })),
    );
    const { m, cliente } = await ciudad();
    for (let i = 0; i < 20; i++) await conductorDeMoto(m, CERCA, ZONA, 'moto');
    const carro = await conductorDeMoto(m, CERCA, ZONA, 'carro');
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    // El único carro lo rechaza a los 20 segundos.
    expect(await carro.paso(op, 'rechazar')).toBe(200);
    await buscandoHace(m, op, 25);
    const r = await m.llamar('GET', `/datos/viajes/${op}`, undefined, cliente.token, ES);
    const a = r.datos.viaje.asistente as Asistente;
    expect(a).toBeTruthy();
    expect(a.motivo).toBe('todos_rechazaron');
    expect(a.mensaje).toMatch(/carro/i);
    const moto = a.acciones.find((x) => x.accion === 'cambiar_servicio');
    expect(moto?.servicio).toBe('moto');
    expect(moto?.texto).toBe('Pedir moto');
    expect(moto?.cotizacionId).toBeTruthy();
    expect(moto?.total).toBeGreaterThanOrEqual(400);
    // El precio que se ve en el mensaje es el de la cotización del servidor.
    expect(a.mensaje).toContain(String(((moto?.total ?? 0) / 100).toFixed(2)));
    expect(a.acciones.some((x) => x.accion === 'seguir_esperando')).toBe(true);
    // Nada de nombres de proveedores ni «asistente virtual».
    expect(a.mensaje).not.toMatch(
      /deepseek|openai|gemini|asistente virtual|inteligencia artificial|\bIA\b|\bbot\b/i,
    );
    // El toque: se cancela el viaje que busca (sin costo) y se pide la moto con ESA cotización.
    expect(
      (
        await m.llamar('POST', `/datos/viajes/${op}/cancelar`, {}, cliente.token, {
          ...ES,
          'idempotency-key': 'asistente-prueba-1',
        })
      ).estado,
    ).toBe(200);
    const nuevo = await m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: moto?.cotizacionId,
        metodoPago: 'efectivo',
        desdeAsistente: { anterior: op, accion: 'cambiar_servicio' },
      },
      cliente.token,
    );
    expect(nuevo.estado).toBe(201);
    const ficha = await m.llamar(
      'GET',
      `/datos/viajes/${nuevo.datos.viaje.id}`,
      undefined,
      cliente.token,
      ES,
    );
    expect(ficha.datos.viaje.servicio).toBe('moto');
    expect(ficha.datos.viaje.total).toBe(moto?.total);
    const cambio = await m.DB.prepare(
      'SELECT accion FROM asistente_busqueda_cambios WHERE operacion_anterior = ? AND operacion_nueva = ?',
    )
      .bind(op, nuevo.datos.viaje.id)
      .first<{ accion: string }>();
    expect(cambio?.accion).toBe('cambiar_servicio');
  });

  it('en inglés el mismo aviso, con «Request a motorcycle»', async () => {
    const { m, cliente } = await ciudad();
    for (let i = 0; i < 3; i++) await conductorDeMoto(m, CERCA, ZONA, 'moto');
    const carro = await conductorDeMoto(m, CERCA, ZONA, 'carro');
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    await carro.paso(op, 'rechazar');
    await buscandoHace(m, op, 30);
    const r = await m.llamar('GET', `/datos/viajes/${op}`, undefined, cliente.token, {
      'x-idioma': 'en',
    });
    const a = r.datos.viaje.asistente as Asistente;
    expect(a.mensaje).toMatch(/car/i);
    expect(a.acciones.find((x) => x.accion === 'cambiar_servicio')?.texto).toBe(
      'Request a motorcycle',
    );
  });

  it('en los primeros segundos no dice nada (todavía se le está ofreciendo a alguien)', async () => {
    const { m, cliente } = await ciudad();
    await conductorDeMoto(m, CERCA, ZONA, 'carro');
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    const r = await m.llamar('GET', `/datos/viajes/${op}`, undefined, cliente.token, ES);
    expect(r.datos.viaje.asistente ?? null).toBeNull();
  });

  it('sin carros conectados y sin motos, avisa igual y ofrece «Avísame»', async () => {
    const { m, cliente } = await ciudad();
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    await buscandoHace(m, op, 130);
    const a = (await m.llamar('GET', `/datos/viajes/${op}`, undefined, cliente.token, ES)).datos
      .viaje.asistente as Asistente;
    expect(a.motivo).toBe('sin_conectados');
    expect(a.acciones.map((x) => x.accion)).toContain('avisame');
    expect(a.acciones.map((x) => x.accion)).not.toContain('cambiar_servicio');
  });

  it('el gerente ve el viaje en «Viajes sin conductor ahora» con su motivo', async () => {
    const { m, admin, cliente } = await ciudad();
    await conductorDeMoto(m, CERCA, ZONA, 'moto');
    const carro = await conductorDeMoto(m, CERCA, ZONA, 'carro');
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    await carro.paso(op, 'rechazar');
    await buscandoHace(m, op, 45);
    const r = await m.llamar('GET', '/datos/admin/viajes-sin-conductor', undefined, admin.token);
    expect(r.estado).toBe(200);
    const v = (
      r.datos.viajes as { id: string; motivo: string; conectados: number; otroCerca: string }[]
    ).find((x) => x.id === op);
    expect(v?.motivo).toBe('todos_rechazaron');
    expect(v?.conectados).toBe(1);
    expect(v?.otroCerca).toBe('moto');
  });

  it('«Reportar esta respuesta» guarda el mensaje tal como se vio', async () => {
    const { m, cliente } = await ciudad();
    const cot = (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        cliente.token,
      )
    ).datos.viaje.id as string;
    await buscandoHace(m, op, 40);
    const a = (await m.llamar('GET', `/datos/viajes/${op}`, undefined, cliente.token, ES)).datos
      .viaje.asistente as Asistente;
    const r = await m.llamar(
      'POST',
      '/datos/viajes/asistente/reportar',
      { id: a.id, motivo: 'incorrecto' },
      cliente.token,
    );
    expect(r.estado).toBe(201);
    const f = await m.DB.prepare(
      'SELECT mensaje, fuente FROM asistente_busqueda_reportes WHERE operacion_id = ?',
    )
      .bind(op)
      .first<{ mensaje: string; fuente: string }>();
    expect(f?.mensaje).toBe(a.mensaje);
    // Otro pasajero no puede reportar un viaje ajeno.
    const otro = await m.cuenta('cliente', 'Pasajero Dos');
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/viajes/asistente/reportar',
          { id: a.id, motivo: 'otro' },
          otro.token,
        )
      ).estado,
    ).toBe(404);
  });
});

describe('C-ASISTENTE-BUSQUEDA: lo que redacta el modelo pasa por un filtro', () => {
  const ok = (mensaje: string, acciones: string[] = ['cambiar_servicio', 'seguir_esperando']) =>
    JSON.stringify({ mensaje, acciones });
  const permitidas = ['cambiar_servicio', 'seguir_esperando'] as const;

  it('acepta un mensaje con sus marcas de precio y llegada', () => {
    const r = revisarRedaccion(
      ok(
        'Ahora no hay {servicio} libres cerca. Puedo pedirte {unOtro}: llega en unos {minutos} minutos y cuesta {precio}.',
      ),
      [...permitidas],
    );
    expect(r?.acciones).toContain('cambiar_servicio');
  });
  it('rechaza números escritos por el modelo (el precio y el tiempo los pone el servidor)', () => {
    expect(revisarRedaccion(ok('Una moto te cuesta 3 dólares.'), [...permitidas])).toBeNull();
  });
  it('rechaza nombres de proveedores y «asistente virtual»', () => {
    expect(
      revisarRedaccion(ok('Soy un asistente virtual y te ayudo.'), [...permitidas]),
    ).toBeNull();
    expect(revisarRedaccion(ok('Te escribe DeepSeek.'), [...permitidas])).toBeNull();
  });
  it('rechaza marcas inventadas y acciones que el servidor no permitió', () => {
    expect(revisarRedaccion(ok('Cuesta {descuento}.'), [...permitidas])).toBeNull();
    const r = revisarRedaccion(ok('Puedo subir la tarifa.', ['subir_tarifa']), [...permitidas]);
    expect(r?.acciones ?? []).not.toContain('subir_tarifa');
  });
  it('rechaza un precio sin el botón que lo cobra', () => {
    expect(
      revisarRedaccion(ok('Cuesta {precio}.', ['seguir_esperando']), [...permitidas]),
    ).toBeNull();
  });
});

describe('C-ASISTENTE-BUSQUEDA: la redacción con el modelo barato', () => {
  async function caso(m: Awaited<ReturnType<typeof ciudad>>) {
    for (let i = 0; i < 2; i++) await conductorDeMoto(m.m, CERCA, ZONA, 'moto');
    const carro = await conductorDeMoto(m.m, CERCA, ZONA, 'carro');
    const cot = (
      await m.m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
        m.cliente.token,
      )
    ).datos.cotizacion;
    const op = (
      await m.m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.id, metodoPago: 'efectivo' },
        m.cliente.token,
      )
    ).datos.viaje.id as string;
    await carro.paso(op, 'rechazar');
    await buscandoHace(m.m, op, 25);
    return op;
  }
  const ver = async (m: Awaited<ReturnType<typeof ciudad>>, op: string) =>
    (await m.m.llamar('GET', `/datos/viajes/${op}`, undefined, m.cliente.token, ES)).datos.viaje
      .asistente as Asistente;
  const esperar = () => new Promise((r) => setTimeout(r, 60));

  it('si el modelo responde bien, el mensaje pasa a su redacción con los datos del servidor', async () => {
    const vistas: unknown[] = [];
    usarModeloCamila(async (_env, p) => {
      vistas.push(p);
      return {
        partes: [
          {
            text: JSON.stringify({
              mensaje:
                'Ahora mismo no hay {servicio} libres. Te consigo {unOtro} en unos {minutos} minutos por {precio}.',
              acciones: ['cambiar_servicio', 'seguir_esperando'],
            }),
          },
        ],
        entrada: 400,
        salida: 40,
      };
    });
    const e = await ciudad(true);
    const op = await caso(e);
    const fijo = await ver(e, op);
    await esperar();
    const nuevo = await ver(e, op);
    expect(vistas).toHaveLength(1);
    expect(nuevo.id).not.toBe(fijo.id);
    expect(nuevo.mensaje).toMatch(
      /^Ahora mismo no hay carros libres\. Te consigo una moto en unos \d+ minutos por /,
    );
    expect(nuevo.mensaje).not.toContain('{');
    // Lo que se le manda al modelo no lleva datos de la persona.
    expect(JSON.stringify(vistas)).not.toContain('Pasajero Uno');
    expect(JSON.stringify(vistas)).not.toContain('Punto de recogida');
    const g = await e.m.DB.prepare(
      'SELECT microdolares, llamadas FROM asistente_busqueda_gasto WHERE dia = ?',
    )
      .bind(hoy())
      .first<{ microdolares: number; llamadas: number }>();
    expect(g?.llamadas).toBe(1);
    expect(g?.microdolares).toBeGreaterThan(0);
  });

  it('si el modelo escribe un precio o algo prohibido, se queda el mensaje fijo', async () => {
    usarModeloCamila(async () => ({
      partes: [
        {
          text: JSON.stringify({
            mensaje: 'Soy un asistente virtual: la moto cuesta 2 dólares.',
            acciones: [],
          }),
        },
      ],
      entrada: 400,
      salida: 40,
    }));
    const e = await ciudad(true);
    const op = await caso(e);
    const fijo = await ver(e, op);
    await esperar();
    const despues = await ver(e, op);
    expect(despues.mensaje).toBe(fijo.mensaje);
    expect(despues.mensaje).not.toMatch(/asistente virtual/i);
  });

  it('con el tope del día alcanzado no llama al modelo y el pasajero recibe el aviso igual', async () => {
    const vistas: unknown[] = [];
    usarModeloCamila(async (_env, p) => {
      vistas.push(p);
      throw new Error('no debía llamarse');
    });
    const e = await ciudad(true);
    await e.m.DB.prepare('INSERT INTO asistente_busqueda_gasto (dia, microdolares) VALUES (?, ?)')
      .bind(hoy(), ASISTENTE_TOPE_MICRO)
      .run();
    const op = await caso(e);
    const a = await ver(e, op);
    await esperar();
    expect(vistas).toHaveLength(0);
    expect(a.mensaje).toMatch(/carro/i);
    expect(a.acciones.some((x) => x.accion === 'cambiar_servicio')).toBe(true);
    const s = await e.m.llamar('GET', '/datos/salud');
    expect(s.datos.piezas.asistenteBusqueda).toBe('tope');
  });
});
