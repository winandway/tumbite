import { afterEach, describe, expect, it, vi } from 'vitest';
import { conPermisoIaDelChat, mundo } from '../pruebas/ayuda';
import { comprobarCiudades, comprobarConMapa, sinDato } from './ciudadComprobada';
import { type MapaDeCiudades, dondeFunciona, nombreConLoQueHay } from './dondeFunciona';
import { usarModeloCamila } from './modelo';

/**
 * C-CAMILA-CIUDAD-COMPROBADA (27 dic 2026) — todos los países. Con Valencia abierta desde el 7 dic, Camila
 * siguió diciendo que allá no había servicio, también después de recibir la lista de la base: repetía su
 * propia frase vieja del hilo. Las frases son las que envió, sin nombres ni datos de nadie.
 */
const S = {
  moto: { id: 'moto', es: 'Moto', en: 'Moto' },
  carro: { id: 'carro', es: 'Carro', en: 'Car' },
  envios: { id: 'envios', es: 'Envíos', en: 'Deliveries' },
  camiones: { id: 'camiones', es: 'Camiones', en: 'Trucks' },
  ambulancia: { id: 'ambulancia', es: 'Ambulancia', en: 'Ambulance' },
};
const zona = (id: string, nombre: string, region: string | null = null, pais = 'VE') => ({
  id,
  nombre,
  pais,
  region,
  activa: 1,
});
const abierta = (nombre: string, servicios: (typeof S)[keyof typeof S][], pais = 'VE') => ({
  pais,
  clave: nombre.toLowerCase(),
  nombre,
  servicios,
});
const MAPA: MapaDeCiudades = {
  zonas: [
    zona('VE-CAR-VALENCIA', 'Valencia', 'CAR'),
    zona('VE-ARA-MARACAY', 'Maracay', 'ARA'),
    zona('VE-MER-ELVIGIA', 'El Vigía', 'MER'),
    zona('VE-MER-TUCANI', 'Tucaní', 'MER'),
    zona('VE-MERIDA', 'Mérida', 'L'),
    zona('VE-BOL-GUAYANA', 'Puerto Ordaz y San Félix (Ciudad Guayana)', ''),
    zona('VE-CARACAS', 'Caracas', 'A'),
    zona('VE-MARIARA', 'Mariara', 'CAR'),
    zona('VE-GUACARA', 'Guacara', 'CAR'),
    zona('VE-CORO', 'Coro', 'I'),
    zona('US-MI', 'Miami', '', 'US'),
  ],
  abiertas: [
    abierta('Valencia', [S.moto, S.carro]),
    abierta('Maracay', [S.moto, S.carro]),
    abierta('El Vigía', [S.moto, S.carro, S.envios]),
    abierta('Tucaní', [S.moto, S.carro, S.envios]),
    abierta('Mérida', [S.moto, S.carro, S.envios]),
    abierta('Puerto Ordaz y San Félix (Ciudad Guayana)', [S.moto, S.carro]),
    abierta('Caracas', [S.camiones]),
    abierta('Mariara', [S.ambulancia, S.camiones]),
    // Moto y Carro se abrieron en Guacara el 27 dic 2026.
    abierta('Guacara', [S.moto, S.carro, S.ambulancia, S.camiones]),
  ],
};
const SITIO = { SITIO_URL: 'https://staging.tumbite.com' };
const VAL = 'VE-CAR-VALENCIA';
const dice = (t: string, zonaId: string | null = VAL, idioma: 'es' | 'en' = 'es') =>
  comprobarConMapa(t, MAPA, idioma, zonaId).texto;
const VERDAD = 'En Valencia ya funcionan Moto y Carro.';

afterEach(() => {
  usarModeloCamila(null);
  vi.restoreAllMocks();
});

describe('C-CAMILA-CIUDAD-COMPROBADA: niega una ciudad abierta', () => {
  it.each([
    'En Valencia todavía no hay servicio, así que la app no te va a mostrar carreras por ahora.',
    'Valencia todavía no tiene servicio de Divoox: la app está arrancando en El Vigía y Tucaní, y abre ciudad por ciudad.',
    'Valencia todavía no está entre las ciudades con servicio: Divoox está arrancando en El Vigía y Tucaní.',
    'Valencia todavía no está abierta, por eso aún no te llegan carreras.',
    'Valencia todavía no es una ciudad con servicio activo, y por eso la app no te manda carreras.',
    'Lo que pasa es que Divoox todavía no está operando en Valencia, Carabobo.',
    'Con la moto ya puedes arrancar cuando el servicio abra en Valencia.',
    'Cuando Divoox llegue a Valencia, vas a poder conectarte.',
    'Si Valencia todavía no aparece como ciudad con servicio, toca «Avísame cuando llegue».',
    'Así es, en Valencia toca esperar a que abramos la ciudad.',
    'El servicio arranca el 18 en Valencia.',
    'Entra a Divoox Driver, elige Valencia y toca «Avísame cuando llegue».',
    '¿Quieres que te diga cómo avisarte cuando llegue a Valencia?',
    'Divoox está arrancando en El Vigía y Tucaní (Mérida), y abre ciudad por ciudad.',
    'En Valencia no estamos todavía.',
    'Todavía no trabajamos en Valencia.',
    'Todavía no prestamos servicio en Valencia.',
    'Valencia, próximamente.',
    'En Valencia todavía no estamos operando.',
    'En Valencia no estamos operando todavía.',
    'En Valencia aún no estamos activos.',
    'Divoox no está en Valencia.',
    'Divoox todavía no está en Valencia.',
    'Aún no hay Divoox en Valencia.',
    'En Valencia no hay carreras todavía.',
    'En Valencia todavía no se han abierto las carreras.',
    'Valencia aún no está habilitada.',
    'Valencia no cuenta con servicio todavía.',
    'Aún no hay conductores ni servicio en Valencia.',
    'Por ahora no estamos en Valencia.',
    'Solo estamos en El Vigía y Tucaní.',
    'Valencia sigue sin estar activa.',
    'Aún estamos por abrir en Valencia.',
    'En Valencia Divoox todavía no tiene servicio.',
    'Valencia y Coro todavía no tienen servicio.',
    'Cuando Divoox abra en tu ciudad, las carreras te van a llegar.',
  ])('«%s» no sale', (frase) => {
    expect(dice(frase)).toBe(VERDAD);
  });

  it('cambia solo la frase falsa y quita lo que colgaba de ella', () => {
    expect(
      dice(
        [
          'Tu cuenta está activada para Moto, así que por papeles no hay nada pendiente.',
          'Lo que falta es la ciudad: Divoox todavía no está operando en Valencia.',
          'Hoy está arrancando en El Vigía y Tucaní, en Mérida, y abre ciudad por ciudad.',
          'Por eso te puedes conectar, pero no te salen carreras.',
          'En la app puedes activar «Avísame cuando llegue» para que te avisemos cuando abramos allá.',
          'Tu saldo sigue ahí, no se pierde.',
        ].join('\n'),
      ),
    ).toBe(
      `Tu cuenta está activada para Moto, así que por papeles no hay nada pendiente.\n${VERDAD}\nTu saldo sigue ahí, no se pierde.`,
    );
    expect(dice('Todavía no, Ana.\nValencia aún no tiene servicio.')).toBe(VERDAD);
  });

  it('un estado con ciudades abiertas, una ciudad con varios nombres y el inglés', () => {
    expect(dice('Carabobo todavía no está entre las ciudades con servicio activo.')).toBe(
      'En Carabobo ya estamos en Valencia y Guacara.',
    );
    expect(dice('En San Félix todavía no hay servicio.', null)).toBe(
      'En Puerto Ordaz y San Félix (Ciudad Guayana) ya funcionan Moto y Carro.',
    );
    expect(dice('Divoox isn’t available in Valencia yet.', null, 'en')).toBe(
      'In Valencia you can already use Moto and Car.',
    );
    for (const t of [
      'We’re not in Valencia yet.',
      'Valencia is coming soon.',
      'There are no rides in Valencia yet.',
      'Divoox is not in Valencia yet.',
      'Rides are not available in Valencia yet.',
    ])
      expect(dice(t, null, 'en'), t).toBe('In Valencia you can already use Moto and Car.');
    for (const t of ['Valencia 目前还没有开通服务。', '我们还没有在 Valencia 提供服务。'])
      expect(dice(t, null, 'en'), t).toMatch(/Valencia 目前可用的服务/);
  });

  it.each([
    [
      'Hola Ana, tu cuenta está aprobada, pero en Valencia todavía no hay servicio.',
      `Hola Ana, tu cuenta está aprobada. ${VERDAD}`,
    ],
    [
      'Claro, tu saldo son 5 dólares, y en Valencia todavía no hay servicio.',
      `Claro, tu saldo son 5 dólares. ${VERDAD}`,
    ],
    [
      'Tu cuenta está aprobada y en Valencia todavía no hay servicio.',
      `Tu cuenta está aprobada. ${VERDAD}`,
    ],
    [
      'En Valencia todavía no hay servicio, pero llama al 0412 para lo de tu choque.',
      `${VERDAD} Llama al 0412 para lo de tu choque.`,
    ],
    [
      'Tu solicitud está aprobada, solo falta que abramos en Valencia.',
      `Tu solicitud está aprobada. ${VERDAD}`,
    ],
    [
      'Aunque tu cuenta está activa, en Valencia todavía no hay servicio.',
      `Tu cuenta está activa. ${VERDAD}`,
    ],
    [
      'Claro, en Valencia todavía no hay carreras porque la ciudad aún no está abierta.',
      'Claro, en Valencia ya funcionan Moto y Carro.',
    ],
    [
      'Si quieres trabajar, en Valencia todavía no hay servicio.',
      'Si quieres trabajar, en Valencia ya funcionan Moto y Carro.',
    ],
    [
      '¿Te aviso cómo funciona el saldo para cuando llegue el servicio a Valencia?',
      `¿Te aviso cómo funciona el saldo? ${VERDAD}`,
    ],
    [
      'Tu cuenta queda aprobada y lista para cuando Divoox arranque en Valencia.',
      `Tu cuenta queda aprobada y lista. ${VERDAD}`,
    ],
    [
      'Tu cuenta queda lista y, cuando Divoox abra en Valencia, podrás recargar tu saldo.',
      `Tu cuenta queda lista. ${VERDAD} Podrás recargar tu saldo.`,
    ],
    ['En Valencia todavía no hay servicio, por eso te conectas y no te sale nada.', VERDAD],
    [
      'En Valencia todavía no hay servicio, y con la cédula vencida no puedes conectarte.',
      `${VERDAD} Con la cédula vencida no puedes conectarte.`,
    ],
    [
      'En Valencia todavía no hay servicio, sube tu certificado médico y vas a poder conectarte.',
      `${VERDAD} Sube tu certificado médico y vas a poder conectarte.`,
    ],
    [
      'En Valencia todavía no hay servicio. Además tu cédula está vencida, por eso no te salen carreras.',
      `${VERDAD} Además tu cédula está vencida, por eso no te salen carreras.`,
    ],
    [
      'En Valencia todavía no hay servicio. Por eso no te salen carreras, aunque tu cédula esté aprobada.',
      VERDAD,
    ],
    [
      'En Valencia todavía no hay servicio. Por eso no te salen carreras, aunque no debas comisión.',
      VERDAD,
    ],
    [
      'En Valencia todavía no hay servicio, así que aunque subas la cédula no te van a llegar carreras.',
      VERDAD,
    ],
    [
      'En Valencia todavía no hay servicio, así que aunque tus papeles estén listos no te van a llegar carreras.',
      VERDAD,
    ],
    ['Aunque tu cédula esté aprobada, en Valencia todavía no hay servicio.', VERDAD],
    [
      'En Valencia todavía no hay servicio, y te falta el certificado, por eso no te salen carreras.',
      `${VERDAD} Te falta el certificado.`,
    ],
    [
      'En Valencia todavía no hay servicio, y debes 3 dólares de comisión.',
      `${VERDAD} Debes 3 dólares de comisión.`,
    ],
    [
      'Eso lo activas tú desde la app: cuando abras Divoox, en Valencia todavía no hay servicio.',
      `Eso lo activas tú desde la app. ${VERDAD}`,
    ],
    [
      'Mañana revisan el choque de las 3, en Valencia todavía no hay servicio, y trae la cédula.',
      `Mañana revisan el choque de las 3. ${VERDAD} Trae la cédula.`,
    ],
  ])('quita solo lo falso: «%s»', (entra, sale) => {
    expect(dice(entra)).toBe(sale);
  });

  it('en chino también se quita solo lo falso', () => {
    const v = 'Valencia 目前可用的服务：Moto、Car。';
    expect(dice('Valencia 还没有开通服务，您还欠 3 美元佣金。', null, 'en')).toBe(
      `${v}您还欠 3 美元佣金。`,
    );
    expect(dice('您的账户没问题，但 Valencia 还没有开通服务。', null, 'en')).toBe(
      `您的账户没问题。${v}`,
    );
  });

  it('lo de su cuenta que venía en la misma frase no se pierde', () => {
    expect(
      dice('Tu cuenta está activada para Moto, pero Divoox todavía no está operando en Valencia.'),
    ).toBe(`Tu cuenta está activada para Moto. ${VERDAD}`);
    expect(dice('Cuando Divoox llegue a Valencia, tu cuenta queda lista para conectarte.')).toBe(
      `${VERDAD} Tu cuenta queda lista para conectarte.`,
    );
    expect(dice('En Valencia todavía no hay servicio, y además te falta la licencia.')).toBe(
      `${VERDAD} Además te falta la licencia.`,
    );
  });
});

describe('C-CAMILA-CIUDAD-COMPROBADA: el caso contrario', () => {
  const NEUTRA = /la app te muestra lo que hay en tu dirección/i;
  it.each([
    'En Coro ya hay servicio.',
    'Coro ya tiene servicio, puedes pedir cuando quieras.',
    'Ya estamos en Coro.',
    'En Coro ya puedes pedir Moto.',
    'En Coro ya puedes conectarte y recibir carreras.',
    'Sí, en Coro ya estamos operando.',
    'En Coro ya te pueden salir carreras.',
    'Ya llegamos a Coro.',
  ])('ciudad cerrada: «%s» no sale', (frase) => {
    expect(dice(frase, null)).toMatch(NEUTRA);
  });

  it('un servicio que ahí no está, y la ciudad que solo tiene Camiones', () => {
    expect(dice('En Valencia ya puedes pedir Moto, Carro y Envíos.')).toBe(VERDAD);
    expect(dice('En Caracas ya hay servicio.', null)).toBe(
      'Por ahora, en Caracas funciona Camiones.',
    );
    expect(dice('En Caracas ya puedes recibir viajes en Moto.', null)).toBe(
      'Por ahora, en Caracas funciona Camiones.',
    );
  });
});

describe('C-CAMILA-CIUDAD-COMPROBADA: Mariara, solo Ambulancia y Camiones', () => {
  const HAY = 'Por ahora, en Mariara funcionan Ambulancia y Camiones.';
  it.each([
    'En Mariara ya funciona Moto.',
    'Moto ya funciona en Mariara.',
    'En Mariara ya puedes pedir Moto.',
    'En Mariara ya hay servicio de Moto.',
    'En Mariara ya puedes conectarte y recibir carreras.',
    'En Mariara ya funcionan Moto, Ambulancia y Camiones.',
  ])('«%s» no sale', (frase) => {
    expect(dice(frase, 'VE-MARIARA')).toBe(HAY);
  });
  it.each([
    'En Mariara todavía no hay Moto.',
    'En Mariara funcionan Ambulancia y Camiones.',
    'En Mariara puedes pedir una Ambulancia.',
    'En Valencia ya funcionan Moto y Carro, y en Mariara funcionan Ambulancia y Camiones.',
    'En Mariara todavía no hay viajes ni pedidos para tomar.',
  ])('«%s» sale idéntico', (frase) => {
    expect(dice(frase, 'VE-MARIARA')).toBe(frase);
  });
  it('el «sí» de una respuesta se queda, con lo que dice la base', () => {
    expect(dice('Sí, en Mariara ya estamos operando.', 'VE-MARIARA')).toBe(
      'Sí, por ahora, en Mariara funcionan Ambulancia y Camiones.',
    );
  });
  it('la ciudad vecina que sí tiene Moto y Carro lo dice, y negarlo no sale', () => {
    const si = 'En Guacara ya funcionan Moto y Carro.';
    expect(dice(si, 'VE-GUACARA')).toBe(si);
    expect(dice('En Guacara todavía no hay Moto.', 'VE-GUACARA')).toBe(
      'En Guacara ya funcionan Moto, Carro, Ambulancia y Camiones.',
    );
  });
  it('si la base abre Moto ahí, la misma frase ya sale', () => {
    const mapa = {
      ...MAPA,
      abiertas: MAPA.abiertas.map((c) =>
        c.nombre === 'Mariara' ? { ...c, servicios: [S.moto, ...c.servicios] } : c,
      ),
    };
    const frase = 'En Mariara ya funciona Moto.';
    expect(comprobarConMapa(frase, mapa, 'es', 'VE-MARIARA').texto).toBe(frase);
  });
});

describe('C-CAMILA-CIUDAD-COMPROBADA: lo correcto sale idéntico', () => {
  it.each([
    'En Valencia ya funcionan Moto y Carro.\n\n¿Te ayudo con algo más?',
    'En Coro todavía no hay servicio.',
    'En Valencia todavía no hay Envíos.',
    'En Valencia no estás activado para Carro: falta tu licencia.',
    'Tu cuenta no está activa en Valencia todavía.',
    'Ahora mismo no hay pedidos cerca de ti en Valencia.',
    'El Gerente de Zona de Valencia te contesta por WhatsApp.',
    'Tu saldo ya te sirve para arrancar cuando llegues a Valencia.',
    'En Coro ya puedes registrar tu moto y tu cuenta queda lista.',
    'En Valencia la oficina abre a las 8:00 a. m. y el viaje al Centro cuesta $2.99.',
    'En Tucaní y El Vigía ya funcionan Envíos.',
    'Puedes crear tu cuenta desde cualquier lugar: si tu ciudad todavía no tiene servicio, la app te lo dice y te ofrece «Avísame cuando llegue».',
    '¿Estás en Valencia o en Coro?',
    'En Valencia tu cuenta todavía no está activa porque falta aprobar el RCV.',
    'En Valencia tu documento todavía no está disponible para revisión.',
    'No estás conectado. En Valencia tu solicitud todavía no está activa.',
    'Ana, tu cuenta en Valencia todavía no está activa.\nPor eso no te salen carreras.',
    'Your account in Valencia is not active yet because the insurance is missing.',
    '在 Valencia，您的账户尚未开通，因为缺少保险。',
    'En Valencia el servicio de delivery todavía no está disponible.',
    'En Valencia todavía no hay cobertura de restaurantes.',
    'En Valencia todavía no tenemos el servicio de taxi ejecutivo.',
    'En Valencia Divoox Plus todavía no está disponible.',
    'Esa promoción está funcionando solo en El Vigía y Tucaní.',
    'Cuando abramos comida en Valencia, te avisamos.',
    'En Valencia hoy no hay fallas del servicio.',
    'Valencia 的外卖服务还没有开通。',
    'En Valencia tienes Moto y Carro; en El Vigía además funcionan Envíos.',
    'Estamos en Valencia, Maracay y en Caracas, donde hay Camiones.',
    'Puedes pedir Moto en Valencia y también hay Camiones en Caracas.',
    'En Valencia ya hay servicio, pero en Coro todavía no hay servicio.',
    'En Coro ya puedes enviar tus documentos para que el equipo los revise.',
    'En Coro puedes usar la app para dejar tu cuenta lista.',
    'La app funciona en iPhone y Android; en Coro regístrate desde ya.',
    'En Caracas puedes pedir que te avisen apenas abran los viajes.',
    'En Valencia tu saldo todavía no está disponible.',
    'En Valencia todavía no hay carreras para ti: falta tu certificado médico.',
    'En Valencia todavía no hay carreras para ti, te falta el certificado médico.',
    'En Valencia no está disponible el botón de conectarte mientras debas comisión.',
    'Tu moto no puede recibir carreras: en Valencia la plataforma no está abierta a motos sin placa.',
    'En Valencia tu moto no está activa.',
    'Todavía no hay pedidos a tu nombre en Valencia.',
    'El pago móvil no está disponible en Valencia por ahora.',
    'En Valencia no hay un horario fijo.',
    'Cuando llegue el pasajero en Valencia, pídele el código.',
    'Divoox no llega a Valencia desde Coro en un solo viaje.',
    'The app is not available on iPad in Valencia.',
    'En Valencia hoy hay pocas carreras, pero ya hay servicio.',
    'El servicio no está disponible para menores de edad en Valencia.',
    'En Valencia el conductor no ha llegado todavía.',
    'En Valencia el restaurante no está abierto a esta hora.',
    '1. Abre Divoox Driver.\n2. Toca «Conectarme».\n\nMira https://divoox.com/es/city/valencia/prices',
  ])('«%s»', (frase) => {
    expect(comprobarConMapa(frase, MAPA, 'es', VAL)).toEqual({ texto: frase, cambio: false });
  });

  it('un texto enorme no la frena', () => {
    const t0 = performance.now();
    dice('en valencia todavia si ya no hay '.repeat(1500));
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});

/** Valencia abierta con Moto en la base y una cuenta de conductor de allá. */
async function escenario() {
  const m = mundo(
    { YAD_TOKEN: 'tok', DEEPSEEK_API_KEY: 'llave-de-prueba-de-modelo-1234' },
    { host: 'staging.tumbite.com' },
  );
  await conPermisoIaDelChat(m.DB);
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
    .bind(
      'pasajeros_pais:VE',
      JSON.stringify({
        servicios: ['moto'],
        solicitudMarca: '50218051',
        abiertoPor: admin.id,
        abiertoEn: '2026-11-16',
        nota: '',
      }),
    )
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: VAL,
        nombre: 'Valencia',
        lat: 10.1621,
        lng: -68.0077,
        radioKm: 15,
        zonaHoraria: 'America/Caracas',
      },
      motivo: 'Abrir Moto en la ciudad',
    },
    admin.token,
  );
  expect(r.estado).toBe(201);
  const persona = await m.cuenta('cliente', 'Persona de Prueba');
  await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(VAL, persona.id).run();
  const decir = (texto: string) =>
    m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, persona.token, {
      'x-idioma': 'es',
      'cf-ipcountry': 'VE',
    });
  return { m, persona, decir };
}
const FALSA = 'En Valencia todavía no hay servicio: Divoox está arrancando en El Vigía y Tucaní.';

describe('C-CAMILA-CIUDAD-COMPROBADA: las dos barreras, por la puerta real', () => {
  it('a la salida: lo que escribe el modelo se corrige antes de guardarse y enviarse', async () => {
    const e = await escenario();
    usarModeloCamila(async () => ({ partes: [{ text: FALSA }], entrada: 1, salida: 1 }));
    const r = (await e.decir('necesito saber si trabajan por donde vivo')).datos
      .respuesta as string;
    expect(r).toMatch(/En Valencia ya funciona Moto/);
    expect(r).not.toMatch(/no hay servicio|Tucaní/);
    const guardado = await e.m.DB.prepare(
      "SELECT texto FROM camila_mensajes WHERE autor = 'camila' ORDER BY rowid DESC LIMIT 1",
    ).first<{ texto: string }>();
    expect(guardado?.texto).toBe(r);
  });

  it('a la entrada: su frase vieja no vuelve al modelo, y en el hilo queda como estaba', async () => {
    const e = await escenario();
    const llamadas: { turnos: unknown }[] = [];
    usarModeloCamila(async (_env, p) => {
      llamadas.push(p);
      return { partes: [{ text: 'Con gusto te ayudo.' }], entrada: 1, salida: 1 };
    });
    await e.decir('necesito saber si trabajan por donde vivo');
    await e.m.DB.prepare("UPDATE camila_mensajes SET texto = ? WHERE autor = 'camila'")
      .bind(FALSA)
      .run();
    await e.m.DB.prepare('UPDATE camila_personas SET resumen = ?').bind(FALSA).run();
    llamadas.length = 0;
    await e.decir('entonces qué hago para empezar con ustedes');
    const recibido = JSON.stringify(llamadas[0]?.turnos);
    expect(recibido).toMatch(/En Valencia ya funciona Moto/);
    expect(recibido).not.toMatch(/todavía no hay servicio/);
    const viejo = await e.m.DB.prepare(
      "SELECT texto FROM camila_mensajes WHERE autor = 'camila' ORDER BY rowid LIMIT 1",
    ).first<{ texto: string }>();
    expect(viejo?.texto).toBe(FALSA);
  });

  it('donde solo hay Camiones, la lista lo dice y no se lee como ciudad con viajes', () => {
    const de = (nombre: string) => MAPA.abiertas.find((c) => c.nombre === nombre)!;
    expect(nombreConLoQueHay(de('Caracas'), 'es')).toBe('Caracas (solo Camiones)');
    expect(nombreConLoQueHay(de('Caracas'), 'en')).toBe('Caracas (only Trucks)');
    expect(nombreConLoQueHay(de('Valencia'), 'es')).toBe('Valencia');
  });

  it('lo que el propio código dice de las ciudades sale idéntico', async () => {
    const e = await escenario();
    const d = await dondeFunciona(e.m.DB, SITIO, VAL, 'es');
    expect(d.paraLaPersona).toMatch(/En tu ciudad, Valencia, ya funcionan Moto/);
    expect(await comprobarCiudades(e.m.DB, SITIO, d.paraLaPersona, 'es', VAL)).toBe(
      d.paraLaPersona,
    );
  });

  it('si la base no se puede leer, no niega ni afirma, y queda en el registro', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const falla = () => Promise.reject(new Error('base caída'));
    const sentencia = { bind: () => sentencia, all: falla, first: falla, run: falla };
    const rota = { prepare: () => sentencia, batch: falla } as unknown as D1Database;
    const r = await comprobarCiudades(rota, {}, FALSA, 'es', null);
    expect(r).toMatch(/La app te muestra lo que hay en tu dirección/);
    expect(r).not.toMatch(/no hay servicio/);
    expect(error).toHaveBeenCalled();
    for (const t of [
      'Hola, ¿en qué te ayudo?',
      'En Valencia tu cuenta todavía no está activa porque falta el RCV.',
    ])
      expect(sinDato(t, 'es')).toBe(t);
    expect(
      sinDato('Tu cuenta está lista, pero en Valencia todavía no hay servicio.', 'es'),
    ).toMatch(/^Tu cuenta está lista\. La app te muestra/);
  });
});
