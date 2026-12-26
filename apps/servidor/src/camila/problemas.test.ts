import { marcarSoloPersonas } from './atencionPersonas';
import { afterEach, expect, it } from 'vitest';
import type { Env } from '../env';
import { recibirMensaje } from './cerebro';
import { personaPorId } from './memoria';
import { asegurarEsquema } from '../esquema';
import { mundo } from '../pruebas/ayuda';
import { hoy, usarModeloCamila, type LlamadaModelo } from './modelo';
import { contarFilas } from '../presupuestoFilas';
import {
  analizarProblemas,
  anotarFalloDeSolucion,
  apagarSolucion,
  aprobarSolucion,
  bandejaDeProblemas,
  confirmaCierre,
  encenderProblemas,
  esSensible,
  PRESUPUESTO_PROBLEMAS,
  guionParaElModelo,
  leerVeredicto,
  puntos,
  quedoResuelto,
  sinDatosPersonales,
  solucionAprendida,
  solucionLimpia,
  TAREA_CAMILA_PROBLEMAS,
} from './problemas';

/**
 * C-CAMILA-PROBLEMAS (24 dic 2026) — todos los países, cada uno por separado. Los ejemplos son
 * inventados: aquí no va ningún texto real de nadie.
 */
afterEach(() => usarModeloCamila(null));

const SOLUCION_ES =
  'Abre Ajustes en tu celular, entra a Notificaciones, elige Divoox Driver y activa el sonido. Después toca «Probar timbre» en la app.';
const SOLUCION_EN =
  'Open Settings on your phone, go to Notifications, choose Divoox Driver and turn the sound on. Then tap “Test ring” in the app.';
const veredicto = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    es_problema: true,
    tema: 'no-suena-la-oferta',
    titulo_es: 'La oferta de viaje no suena',
    titulo_en: 'The ride offer does not ring',
    frases: ['no suena la oferta', 'no escucho la oferta', 'oferta sin sonido'],
    solucion_es: SOLUCION_ES,
    solucion_en: SOLUCION_EN,
    ...extra,
  });

/** Un modelo de mentira: guarda lo que le llega y responde lo que se le diga. */
function modelo(responder: (texto: string) => string) {
  const recibido: string[] = [];
  const llamada: LlamadaModelo = async (_env, p) => {
    const t = p.turnos
      .map((x) => x.parts.map((y) => ('text' in y ? y.text : '')).join(''))
      .join('');
    recibido.push(t);
    return { partes: [{ text: responder(t) }], entrada: 900, salida: 200 };
  };
  usarModeloCamila(llamada);
  return recibido;
}

async function escenario() {
  // Un valor cualquiera, solo para que el servidor de pruebas crea que hay proveedor.
  const proveedor = { DEEPSEEK_API_KEY: ['de', 'prueba'].join('-') };
  const m = mundo(proveedor);
  await asegurarEsquema(m.DB);
  const env = m.extra as unknown as Env;
  let n = 0;
  /** Un caso cerrado hace cinco días, con su conversación por WhatsApp. */
  async function caso(o: {
    persona?: string;
    pais?: string;
    rol?: 'cliente' | 'repartidor' | 'restaurante';
    nombre?: string;
    permiso?: number | null;
    motivo?: string;
    lineas: [autor: 'persona' | 'equipo' | 'camila', texto: string][];
    cerradoHace?: string;
  }) {
    n++;
    let persona = o.persona;
    if (!persona) {
      persona = `per-${n}`;
      const cuenta = o.rol ? { id: `usr-${n}` } : null;
      if (cuenta)
        await m.DB.prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, ?, ?, '-')",
        )
          .bind(cuenta.id, `persona${n}@example.invalid`, o.nombre ?? `Persona ${n}`, o.rol)
          .run();
      await m.DB.prepare(
        'INSERT INTO camila_personas (id, usuario_id, telefono, nombre, idioma, pais, permiso_ia) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          persona,
          cuenta?.id ?? null,
          `+58414000${String(1000 + n)}`,
          o.nombre ?? `Persona ${n}`,
          'es',
          o.pais ?? 'VE',
          o.permiso ?? null,
        )
        .run();
    }
    const id = `caso-${n}`;
    const hace = o.cerradoHace ?? '-5 days';
    await m.DB.prepare(
      `INSERT INTO camila_casos (id, persona_id, resumen, motivo, estado, creado_en, cerrado_en, cerrado_por)
       VALUES (?, ?, 'x', ?, 'cerrado', datetime('now', ?, '-3 hours'), datetime('now', ?), 'equipo')`,
    )
      .bind(id, persona, o.motivo ?? 'ayuda', hace, hace)
      .run();
    let i = 0;
    for (const [autor, texto] of o.lineas) {
      i++;
      await m.DB.prepare(
        `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, herramienta, creado_en)
         VALUES (?, ?, 'whatsapp', ?, ?, ?, datetime('now', ?, '-3 hours', ?))`,
      )
        .bind(
          `${id}-m${i}`,
          persona,
          autor === 'camila' ? 'camila' : autor,
          texto,
          null,
          hace,
          `+${i} minutes`,
        )
        .run();
    }
    return { id, persona };
  }
  const sonido = (confirma: string | null, extra: Partial<Parameters<typeof caso>[0]> = {}) =>
    caso({
      rol: 'repartidor',
      lineas: [
        ['persona', 'Hola, no suena la oferta cuando me llega un viaje'],
        ['equipo', 'Entra a los ajustes del celular y activa el sonido de Divoox Driver.'],
        ...(confirma ? [['persona', confirma] as ['persona', string]] : []),
      ],
      ...extra,
    });
  const problema = (tema = 'no-suena-la-oferta', pais = 'VE') =>
    m.DB.prepare('SELECT * FROM camila_problemas WHERE tema = ? AND pais = ?')
      .bind(tema, pais)
      .first<Record<string, string | number>>();
  return { ...m, env, caso, sonido, problema };
}

it('tres cuentas distintas con el mismo problema: lo cuenta, ve la tendencia y propone la solución confirmada', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  await e.sonido('Ya funciona', { nombre: 'Yusmary Contreras' });
  await e.sonido('ya me funcionó gracias');
  await e.sonido(null);
  const r = await analizarProblemas(e.env, e.DB);
  expect(r).toMatchObject({ mirados: 3, problemas: 3, esperando: '' });
  const p = await e.problema();
  expect(p).toMatchObject({
    papel: 'conductor',
    veces: 3,
    cuentas: 3,
    confirmados: 2,
    presuntos: 1,
    estado: 'propuesta',
    sensible: 0,
    respuesta_es: SOLUCION_ES,
  });
  expect(String(p?.fuente)).toMatch(/^whatsapp · \d{4}-\d\d-\d\d$/);
  // Nada de la persona sale al proveedor: ni su nombre ni su celular.
  expect(recibido.join(' ')).not.toMatch(/Yusmary|Contreras|\+58414/);
  // Propuesta: Camila todavía NO la usa.
  const quien = { pais: 'VE', papel: 'conductor' as const };
  expect(await solucionAprendida(e.DB, 'no suena la oferta de viaje', 'es', quien)).toBeNull();
  const b = await bandejaDeProblemas(e.DB);
  expect(b.resumen).toMatchObject({ repetidos: 1, porAprobar: 1, activas: 0, analizados: 3 });
  expect(b.problemas[0]).toMatchObject({ cuentas: 3, tendencia: 'sube', rojo: false });
});

it('cada caso se mira una sola vez: otra pasada no vuelve a contar ni a gastar', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  await analizarProblemas(e.env, e.DB);
  expect(recibido).toHaveLength(1);
  expect((await e.problema())?.veces).toBe(1);
  // Aunque el avance se pierda, la marca del caso manda.
  await e.DB.prepare("DELETE FROM config WHERE clave = 'camila_problemas'").run();
  await analizarProblemas(e.env, e.DB);
  expect((await e.problema())?.veces).toBe(1);
});

it('tres casos de UNA misma persona no hacen un problema repetido', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  const { persona } = await e.sonido('Ya funciona');
  await e.sonido('Ya funciona', { persona, cerradoHace: '-9 days' });
  await e.sonido('Ya funciona', { persona, cerradoHace: '-14 days' });
  await analizarProblemas(e.env, e.DB);
  expect(await e.problema()).toMatchObject({ veces: 3, cuentas: 1, estado: 'sin' });
  expect((await bandejaDeProblemas(e.DB)).problemas).toHaveLength(0);
});

it('el silencio no enseña: sin una confirmación no hay solución propuesta', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  await e.sonido(null);
  await e.sonido('gracias');
  await e.sonido(null);
  await analizarProblemas(e.env, e.DB);
  expect(await e.problema()).toMatchObject({
    cuentas: 3,
    confirmados: 0,
    presuntos: 3,
    estado: 'sin',
    respuesta_es: '',
  });
});

it('un problema de dinero se cuenta y sale en rojo, pero nunca se aprende ni se puede aprobar', async () => {
  const e = await escenario();
  modelo(() =>
    veredicto({
      tema: 'recarga-no-aparece',
      titulo_es: 'La recarga no aparece',
      titulo_en: 'The top up is missing',
      frases: ['recarga no aparece', 'no aparece el saldo'],
      solucion_es: 'Espera unos minutos, cierra la app por completo y vuelve a abrirla.',
      solucion_en: 'Wait a few minutes, close the app completely and open it again.',
    }),
  );
  for (let i = 0; i < 5; i++)
    await e.caso({
      rol: 'repartidor',
      motivo: 'dinero',
      lineas: [
        ['persona', 'Recargué y no me aparece el saldo'],
        ['equipo', 'Ya lo revisamos y quedó acreditado.'],
        ['persona', 'Ya funciona'],
      ],
      cerradoHace: `-${5 + i} days`,
    });
  await analizarProblemas(e.env, e.DB, 10);
  const p = await e.problema('recarga-no-aparece');
  expect(p).toMatchObject({ cuentas: 5, sensible: 1, estado: 'sin', respuesta_es: '' });
  const b = await bandejaDeProblemas(e.DB);
  expect(b.problemas[0]).toMatchObject({ rojo: true, sensible: true });
  await expect(
    aprobarSolucion(e.DB, String(p?.id), {
      tituloEs: 'x',
      tituloEn: 'x',
      respuestaEs: 'Abre la app y mira otra vez.',
      respuestaEn: 'Open the app and look again.',
      frases: 'no aparece, no llega',
      autorId: 'admin',
    }),
  ).rejects.toThrow(/persona del equipo/);
});

it('una solución con un dato de alguien no se guarda', () => {
  const nombres = ['Yusmary Contreras'];
  expect(solucionLimpia(SOLUCION_ES, nombres)).toBe(SOLUCION_ES);
  for (const mala of [
    'Llama al 0414 5551234 y pide que te activen el sonido de las ofertas de viaje.',
    'Escribe a soporte@ejemplo.com para que te activen el sonido de las ofertas de viaje.',
    'Yusmary, entra a los ajustes de tu celular y activa el sonido de Divoox Driver.',
    'Ya te devolvimos el dinero del viaje, revisa tu saldo en la app en unos minutos.',
    'Revisamos tu moto de placa AB123CD y ya quedó activa para recibir ofertas de viaje.',
    'Entra a https://otro-sitio.example/ayuda y sigue los pasos para activar el sonido.',
    'muy corta',
  ])
    expect(solucionLimpia(mala, nombres)).toBe('');
  const v = leerVeredicto(
    veredicto({ titulo_es: 'A Yusmary no le suena la oferta', solucion_en: '' }),
    { nombres },
  );
  // El título con el nombre se cambia por el tema; sin las dos lenguas no hay solución.
  expect(v).toMatchObject({ tituloEs: 'no suena la oferta', solucionEs: '', solucionEn: '' });
  expect(
    sinDatosPersonales('Soy José Pérez, placa AB123CD, pagué $ 12,50 al 04145551234', 400, [
      'José Pérez',
    ]),
  ).toBe('Soy [nombre] [nombre], placa [placa], pagué [monto] al [número]');
  expect(
    guionParaElModelo({
      nombres: ['Yusmary Contreras'],
      lineas: [{ autor: 'persona', canal: 'whatsapp', texto: 'Soy yusmary contreras y no suena' }],
    }),
  ).toBe('PERSONA: Soy [nombre] [nombre] y no suena');
});

it('C-CAMILA-SOPORTE-SIN-PERMISO: un «no» guardado no la saca del análisis', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  await e.sonido('Ya funciona', { permiso: 0 });
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 1, problemas: 1 });
  expect(recibido).toHaveLength(1);
});

it('lo escrito dentro de una app sin su permiso no sale: ni su chat ni su ticket; lo de la web, sí', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  await e.sonido('Ya funciona');
  await e.DB.prepare("UPDATE camila_mensajes SET canal = 'app'").run();
  for (const [i, desde] of ['app', 'web', null].entries()) {
    await ticket(e, { id: `tk-${i}`, usuario: `usr-t${i}`, pais: 'VE', texto: `asunto ${desde}` });
    await e.DB.prepare('UPDATE tickets SET datos_json = ? WHERE id = ?')
      .bind(JSON.stringify(desde ? { desde } : {}), `tk-${i}`)
      .run();
  }
  await analizarProblemas(e.env, e.DB);
  expect(recibido).toHaveLength(1);
  expect(JSON.stringify(recibido)).toContain('asunto web');
});

it('un caso de la web en el que la persona siguió escribiendo no sale: pudo ser desde la app', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  await ticket(e, { id: 'tk', usuario: 'usr-t', pais: 'VE', texto: 'no suena la oferta' });
  await e.DB.prepare(`UPDATE tickets SET datos_json = '{"desde":"web"}'`).run();
  await e.DB.prepare(
    "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto, creado_en) VALUES ('tk-2', 'tk', 'persona', 'sigue igual', datetime('now', '-5 days', '-1 hours'))",
  ).run();
  await analizarProblemas(e.env, e.DB);
  expect(recibido).toHaveLength(0);
});

it('quien pidió que no se usen sus datos con IA nunca sale al proveedor: ni su chat ni su ticket', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  const { persona } = await e.sonido('Ya funciona');
  const id = await e.DB.prepare('SELECT usuario_id FROM camila_personas WHERE id = ?')
    .bind(persona)
    .first<string>('usuario_id');
  await marcarSoloPersonas(e.DB, { id: persona, usuario_id: id });
  await ticket(e, { id: 'tk', usuario: id!, pais: 'VE', texto: 'no suena la oferta' });
  await e.DB.prepare(`UPDATE tickets SET datos_json = '{"desde":"web"}'`).run();
  const r = await analizarProblemas(e.env, e.DB);
  expect(recibido).toHaveLength(0);
  expect(r).toMatchObject({ mirados: 2, problemas: 0 });
});

it('sin IA o con su mitad del tope gastada, espera sin perder el caso; un fallo del modelo no frena la cola', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  await e.sonido('Ya funciona');
  // El tope del día es 100 centavos: con 50 gastados, el análisis ya no llama.
  await e.DB.prepare('INSERT INTO camila_gasto (dia, microdolares, llamadas) VALUES (?, ?, 1)')
    .bind(hoy(), 500_000)
    .run();
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 0, esperando: 'tope' });
  expect(recibido).toHaveLength(0);
  await e.DB.prepare('DELETE FROM camila_gasto').run();
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 1, problemas: 1 });
  // El proveedor se cae con un caso: ese caso NO se marca y se reintenta en la pasada siguiente.
  await e.sonido('Ya funciona', { cerradoHace: '-4 days' });
  await e.sonido('Ya funciona', { cerradoHace: '-76 hours' });
  let veces = 0;
  usarModeloCamila(async () => {
    if (veces++ === 0) throw new Error('proveedor caído');
    return { partes: [{ text: veredicto() }], entrada: 900, salida: 200 };
  });
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 0, esperando: 'modelo' });
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 2, problemas: 2 });
  // Uno que el modelo nunca logra leer: a la segunda queda sin clasificar, con aviso, y la cola sigue.
  await e.sonido('Ya funciona', { cerradoHace: '-75 hours' });
  await e.sonido('Ya funciona', { cerradoHace: '-74 hours' });
  let n = 0;
  usarModeloCamila(async () => ({
    partes: [{ text: n++ < 2 ? 'esto no es un objeto' : veredicto() }],
    entrada: 900,
    salida: 200,
  }));
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 0, esperando: 'modelo' });
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 2, problemas: 1 });
  expect((await e.problema())?.veces).toBe(4);
});

it('en vivo: solo a su país y a su tipo de usuario, y nunca ante dinero, enojo o una negación', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  await e.sonido('Ya funciona');
  await e.sonido('Ya funciona');
  await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  const p = await e.problema();
  await aprobarSolucion(e.DB, String(p?.id), {
    tituloEs: 'La oferta de viaje no suena',
    tituloEn: 'The ride offer does not ring',
    respuestaEs: SOLUCION_ES,
    respuestaEn: SOLUCION_EN,
    frases: String(p?.frases),
    autorId: 'admin',
  });
  const ve = { pais: 'VE', papel: 'conductor' as const };
  const pregunta = 'buenas, no suena la oferta y no escucho la oferta cuando llega';
  const r = await solucionAprendida(e.DB, pregunta, 'es', ve);
  expect(r?.texto).toContain('Probar timbre');
  expect(r?.texto).toContain('¿Te sirvió?');
  expect(r?.marca).toBe('solucion:' + String(p?.id));
  expect((await solucionAprendida(e.DB, pregunta, 'en', ve))?.texto).toContain('Test ring');
  // Otro país, otro tipo de usuario, país sin anotar u otro idioma: nada.
  expect(await solucionAprendida(e.DB, pregunta, 'es', { ...ve, pais: 'US' })).toBeNull();
  expect(await solucionAprendida(e.DB, pregunta, 'es', { ...ve, papel: 'cliente' })).toBeNull();
  expect(await solucionAprendida(e.DB, pregunta, 'es', { ...ve, pais: '' })).toBeNull();
  expect(await solucionAprendida(e.DB, pregunta, 'zh', ve)).toBeNull();
  // Dinero, enojo o pedir una persona: siempre el camino de siempre.
  for (const t of [
    pregunta + ' y además me cobraron doble',
    pregunta + ', quiero hablar con una persona',
    pregunta + ' 这个问题',
  ])
    expect(await solucionAprendida(e.DB, t, 'es', ve)).toBeNull();
  // Una sola palabra parecida no alcanza.
  expect(await solucionAprendida(e.DB, 'una oferta de trabajo', 'es', ve)).toBeNull();
  // El interruptor apaga el uso en vivo y el análisis.
  await encenderProblemas(e.DB, false);
  expect(await solucionAprendida(e.DB, pregunta, 'es', ve)).toBeNull();
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ apagado: true, mirados: 0 });
  expect(await TAREA_CAMILA_PROBLEMAS.correr(e.env, e.DB)).toBe(0);
  await encenderProblemas(e.DB, true);
  expect(await solucionAprendida(e.DB, pregunta, 'es', ve)).not.toBeNull();
});

it('«ya me suena» y «no me suena» son casos distintos', () => {
  expect(puntos('no suena la oferta', 'no suena la oferta')).toBe(3);
  expect(puntos('ya suena la oferta', 'no suena la oferta')).toBe(0);
  expect(puntos('no me suena la oferta', 'suena la oferta')).toBe(0);
  expect(puntos('ya suena la oferta', 'suena la oferta')).toBe(3);
  expect(puntos("it doesn't ring", 'no ring')).toBe(2);
  expect(puntos("it doesn't ring", 'ring')).toBe(0);
});

it('dos «sigue igual» apagan la solución; lo apagado no vuelve solo y aprobar de nuevo empieza de cero', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  for (let i = 0; i < 3; i++) await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  const id = String((await e.problema())?.id);
  const aprobar = () =>
    aprobarSolucion(e.DB, id, {
      tituloEs: 'La oferta no suena',
      tituloEn: 'The offer does not ring',
      respuestaEs: 'Texto corregido por el equipo para activar el sonido.',
      respuestaEn: 'Text fixed by the team to turn the sound on.',
      frases: 'no suena la oferta, no escucho la oferta',
      autorId: 'admin',
    });
  await aprobar();
  const marca = 'solucion:' + id;
  expect(await anotarFalloDeSolucion(e.DB, 'aprendida:drivers/test-your-ring')).toBe(false);
  expect(await anotarFalloDeSolucion(e.DB, marca)).toBe(true);
  expect(await e.problema()).toMatchObject({ estado: 'aprobada', fallos: 1 });
  await anotarFalloDeSolucion(e.DB, marca);
  expect(await e.problema()).toMatchObject({ estado: 'apagada', decidido_por: 'camila:fallos' });
  expect((await bandejaDeProblemas(e.DB)).problemas[0]).toMatchObject({ apagadaPorFallos: true });
  // Llegan más casos con otra solución: lo apagado y lo que escribió el equipo no se tocan.
  await e.sonido('Ya funciona', { cerradoHace: '-4 days' });
  await analizarProblemas(e.env, e.DB);
  expect(await e.problema()).toMatchObject({
    estado: 'apagada',
    cuentas: 4,
    respuesta_es: 'Texto corregido por el equipo para activar el sonido.',
    frases: 'no suena la oferta,no escucho la oferta',
  });
  await aprobar();
  expect(await e.problema()).toMatchObject({ estado: 'aprobada', fallos: 0 });
  await apagarSolucion(e.DB, id, 'admin');
  expect(await e.problema()).toMatchObject({ estado: 'apagada', decidido_por: 'admin' });
});

it('resuelto solo con hechos: confirmado, presunto o nada', () => {
  const l = (autor: 'persona' | 'equipo' | 'camila', texto: string) => ({
    autor,
    texto,
    canal: 'whatsapp',
  });
  const base = [l('persona', 'no suena'), l('equipo', 'activa el sonido')];
  expect(quedoResuelto({ volvio: false, lineas: [...base, l('persona', 'Ya funciona')] })).toBe(
    'confirmado',
  );
  expect(quedoResuelto({ volvio: false, lineas: [...base, l('persona', 'gracias')] })).toBe(
    'presunto',
  );
  expect(quedoResuelto({ volvio: false, lineas: base })).toBe('presunto');
  expect(quedoResuelto({ volvio: true, lineas: [...base, l('persona', 'Ya funciona')] })).toBe('');
  expect(quedoResuelto({ volvio: false, lineas: [...base, l('persona', 'sigue igual')] })).toBe('');
  expect(
    quedoResuelto({ volvio: false, lineas: [...base, l('persona', '¿y cómo cambio mi foto?')] }),
  ).toBe('');
  // Sin una persona del equipo no hay solución «que ya dimos».
  expect(
    quedoResuelto({
      volvio: false,
      lineas: [l('persona', 'no suena'), l('camila', 'prueba esto'), l('persona', 'Ya funciona')],
    }),
  ).toBe('');
});

it('lee por sus índices: ni los casos cerrados ni las soluciones vivas recorren la tabla entera', async () => {
  const e = await escenario();
  const plan = async (sql: string) =>
    JSON.stringify((await e.DB.prepare('EXPLAIN QUERY PLAN ' + sql).all()).results);
  expect(
    await plan(
      "SELECT id FROM camila_casos INDEXED BY camila_casos_cerrados WHERE estado = 'cerrado' AND (cerrado_en, id) > ('', '') ORDER BY cerrado_en, id LIMIT 3",
    ),
  ).toMatch(/USING (COVERING )?INDEX camila_casos_cerrados/);
  expect(
    await plan(
      "SELECT id FROM camila_problemas INDEXED BY camila_problemas_vivas WHERE estado = 'aprobada' AND papel = 'conductor' AND pais = 'VE'",
    ),
  ).toMatch(/USING (COVERING )?INDEX camila_problemas_vivas/);
});

it('en la conversación real: Camila contesta con la solución aprobada, la cuenta, y un «sigue igual» pasa al equipo', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  for (let i = 0; i < 3; i++) await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  const id = String((await e.problema())?.id);
  await aprobarSolucion(e.DB, id, {
    tituloEs: 'La oferta de viaje no suena',
    tituloEn: 'The ride offer does not ring',
    respuestaEs: SOLUCION_ES,
    respuestaEn: SOLUCION_EN,
    frases: 'no suena la oferta, no escucho la oferta, oferta sin sonido',
    autorId: 'admin',
  });
  // Un conductor nuevo, de Venezuela, escribe por WhatsApp con el mismo problema.
  const { persona } = await e.caso({ rol: 'repartidor', lineas: [], cerradoHace: '-30 days' });
  const quien = async () => (await personaPorId(e.DB, persona))!;
  recibido.length = 0;
  const r = await recibirMensaje(
    e.env,
    e.DB,
    await quien(),
    'whatsapp',
    'Buenas, no suena la oferta y no escucho la oferta cuando me llega un viaje',
  );
  expect(r.respuesta).toContain('Probar timbre');
  expect(r.respuesta).not.toMatch(/asistente virtual|inteligencia artificial|bot\b/i);
  // Salió del código, sin llamar al modelo.
  expect(recibido).toHaveLength(0);
  expect(await e.problema()).toMatchObject({ usos: 1, fallos: 0 });
  const marca = await e.DB.prepare(
    "SELECT herramienta FROM camila_mensajes WHERE persona_id = ? AND autor <> 'persona' ORDER BY creado_en DESC, rowid DESC LIMIT 1",
  )
    .bind(persona)
    .first<string>('herramienta');
  expect(marca).toBe('solucion:' + id);
  // No le sirvió: se cuenta el fallo y el caso pasa a una persona del equipo.
  await recibirMensaje(e.env, e.DB, await quien(), 'whatsapp', 'sigue igual');
  expect(await e.problema()).toMatchObject({ fallos: 1 });
  expect(
    await e.DB.prepare(
      "SELECT COUNT(*) n FROM camila_casos WHERE persona_id = ? AND estado = 'abierto'",
    )
      .bind(persona)
      .first<number>('n'),
  ).toBe(1);
  // La misma pregunta con dinero de por medio no recibe la solución aprendida.
  const { persona: otra } = await e.caso({
    rol: 'repartidor',
    lineas: [],
    cerradoHace: '-30 days',
  });
  const d = await recibirMensaje(
    e.env,
    e.DB,
    (await personaPorId(e.DB, otra))!,
    'whatsapp',
    'no suena la oferta y no escucho la oferta, y además me cobraron doble el viaje',
  );
  expect(d.respuesta).not.toContain('Probar timbre');
  expect((await e.problema())?.usos).toBe(1);
});

// ───────────── Lo que devolvió el dueño del módulo (24 dic 2026), cada punto con su prueba ─────────────

/** Un ticket de soporte cerrado hace cinco días, de una cuenta de conductor. */
async function ticket(
  e: Awaited<ReturnType<typeof escenario>>,
  o: { id: string; usuario: string; pais?: string; lugarPais?: string; texto: string },
) {
  await e.DB.prepare(
    "INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, lugar_pais) VALUES (?, ?, 'Persona Ticket', 'repartidor', '-', ?)",
  )
    .bind(o.usuario, `${o.usuario}@example.invalid`, o.lugarPais ?? null)
    .run();
  await e.DB.prepare(
    `INSERT INTO tickets (id, codigo, tipo, estado, nombre, correo, pais, asunto, usuario_id, creado_en, actualizado_en)
     VALUES (?, ?, 'soporte', 'cerrado', 'Persona Ticket', ?, ?, ?, ?, datetime('now', '-5 days', '-2 hours'), datetime('now', '-5 days'))`,
  )
    .bind(o.id, `T-${o.id}`, `${o.usuario}@example.invalid`, o.pais ?? '', o.texto, o.usuario)
    .run();
  await e.DB.prepare(
    "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto, creado_en) VALUES (?, ?, 'persona', ?, datetime('now', '-5 days', '-2 hours'))",
  )
    .bind(`${o.id}-m1`, o.id, o.texto)
    .run();
}

it('el cursor avanza con la fecha con que leyó el caso: si esa fecha cambia mientras el modelo contesta, no se salta a nadie', async () => {
  const e = await escenario();
  const a = await e.sonido('Ya funciona', { cerradoHace: '-6 days' });
  await e.sonido('Ya funciona', { cerradoHace: '-5 days' });
  await e.sonido('Ya funciona', { cerradoHace: '-4 days' });
  usarModeloCamila(async () => {
    // Alguien toca el primer caso justo ahora.
    await e.DB.prepare("UPDATE camila_casos SET cerrado_en = datetime('now') WHERE id = ?")
      .bind(a.id)
      .run();
    return { partes: [{ text: veredicto() }], entrada: 900, salida: 200 };
  });
  expect(await analizarProblemas(e.env, e.DB, 2)).toMatchObject({ mirados: 1 });
  expect(await analizarProblemas(e.env, e.DB, 2)).toMatchObject({ mirados: 1 });
  expect(await analizarProblemas(e.env, e.DB, 2)).toMatchObject({ mirados: 1 });
  expect((await e.problema())?.veces).toBe(3);
});

it('un caso ya mirado no se vuelve a pagar aunque cambie su fecha o se pierda el avance', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  const a = await e.sonido('Ya funciona', { cerradoHace: '-6 days' });
  await analizarProblemas(e.env, e.DB);
  expect(recibido).toHaveLength(1);
  await e.DB.prepare("UPDATE camila_casos SET cerrado_en = datetime('now', '-4 days') WHERE id = ?")
    .bind(a.id)
    .run();
  await e.DB.prepare("DELETE FROM config WHERE clave = 'camila_problemas'").run();
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 0 });
  expect(recibido).toHaveLength(1);
  expect((await e.problema())?.veces).toBe(1);
});

it('si otra pasada marca el caso mientras el modelo contesta, el lote entero se deshace: no se cuenta dos veces', async () => {
  const e = await escenario();
  const a = await e.sonido('Ya funciona');
  usarModeloCamila(async () => {
    await e.DB.prepare(
      "INSERT INTO camila_problema_casos (fuente, origen_id, problema_id, cuenta, resuelto, dia) VALUES ('caso', ?, NULL, 1, '', date('now'))",
    )
      .bind(a.id)
      .run();
    return { partes: [{ text: veredicto() }], entrada: 900, salida: 200 };
  });
  expect(await analizarProblemas(e.env, e.DB)).toMatchObject({ mirados: 0, problemas: 0 });
  expect(await e.problema()).toBeNull();
});

it('entrar a la cuenta, códigos, documentos, ganancias, tarifas, efectivo y choques nunca se aprenden', () => {
  for (const frase of [
    'no me llega el código para entrar',
    'no puedo entrar a mi cuenta',
    'el PIN del viaje no sirve',
    'no me aprobaron los documentos',
    'mi licencia fue rechazada',
    'quiero eliminar mi cuenta',
    'me chocaron en el viaje',
    'no me llegaron mis ganancias',
    'la tarifa salió mal',
    'no veo mi billetera',
    'no me llegó el vuelto en efectivo',
    'the fare was wrong',
    'where are my earnings',
  ])
    expect(esSensible(frase), frase).toBe(true);
  expect(esSensible('no suena la oferta cuando llega un viaje')).toBe(false);
});

it('aprobar no deja guardar un dato de nadie', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  for (let i = 0; i < 3; i++) await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  const id = String((await e.problema())?.id);
  const con = (respuestaEs: string) =>
    aprobarSolucion(e.DB, id, {
      tituloEs: 'La oferta de viaje no suena',
      tituloEn: 'The ride offer does not ring',
      respuestaEs,
      respuestaEn: SOLUCION_EN,
      frases: 'no suena la oferta, no escucho la oferta',
      autorId: 'admin',
    });
  await expect(con('Juan Perez, llama al 0414 5551234 o escribe a juan@x.com')).rejects.toThrow(
    /en general/,
  );
  await expect(
    con('Pasa por la avenida Bolivar, edificio Sol, piso dos, y pregunta.'),
  ).rejects.toThrow(/en general/);
  expect((await e.problema())?.estado).toBe('propuesta');
  await con(SOLUCION_ES);
  expect((await e.problema())?.estado).toBe('aprobada');
});

it('tickets: sin país vale el de la cuenta, caso y ticket de una cuenta son UNA, y sin su «sí» no salen al proveedor', async () => {
  const e = await escenario();
  const recibido = modelo(() => veredicto());
  for (let i = 0; i < 3; i++) await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  expect(await e.problema()).toMatchObject({ veces: 3, cuentas: 3 });
  // Las frases de tres conversaciones iguales no se repiten.
  expect(String((await e.problema())?.frases).split(',')).toHaveLength(3);
  recibido.length = 0;
  // El formulario de la app no trae país: se toma el de la cuenta (Venezuela).
  await ticket(e, {
    id: 'tk-1',
    usuario: 'usr-nuevo',
    lugarPais: 'VE',
    texto: 'no suena la oferta',
  });
  // Y uno de la misma cuenta que ya tenía un caso: suma una vez, no una cuenta.
  await ticket(e, { id: 'tk-2', usuario: 'usr-1', pais: 'VE', texto: 'no suena la oferta' });
  await analizarProblemas(e.env, e.DB);
  expect(await e.problema()).toMatchObject({ veces: 5, cuentas: 4, pais: 'VE' });
  expect(await e.problema('no-suena-la-oferta', '')).toBeNull();
  // Ninguno de los dos dio su «sí»: se contaron por las frases, sin salir de la base.
  expect(recibido).toHaveLength(0);
});

it('una conversación con enojo, o que además nombra dinero, no apaga lo que el equipo ya aprobó', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  for (let i = 0; i < 3; i++) await e.sonido('Ya funciona');
  await analizarProblemas(e.env, e.DB);
  const id = String((await e.problema())?.id);
  await aprobarSolucion(e.DB, id, {
    tituloEs: 'La oferta de viaje no suena',
    tituloEn: 'The ride offer does not ring',
    respuestaEs: SOLUCION_ES,
    respuestaEn: SOLUCION_EN,
    frases: 'no suena la oferta, no escucho la oferta',
    autorId: 'admin',
  });
  await e.caso({
    rol: 'repartidor',
    lineas: [['persona', 'No suena la oferta. Quiero hablar con una persona, esto es una estafa.']],
  });
  await e.caso({
    rol: 'repartidor',
    lineas: [['persona', 'no suena la oferta y además no me llegó el pago de ayer']],
  });
  await analizarProblemas(e.env, e.DB);
  expect(await e.problema()).toMatchObject({ veces: 5, sensible: 0, estado: 'aprobada' });
  // Y una sola frase de las aprobadas alcanza para reconocer el problema.
  const r = await solucionAprendida(e.DB, 'Hola, no suena la oferta', 'es', {
    pais: 'VE',
    papel: 'conductor',
  });
  expect(r?.texto).toContain('Probar timbre');
});

it('al proveedor no salen placas en minúsculas, direcciones, nombres de terceros ni claves', () => {
  const sale = guionParaElModelo({
    nombres: ['Ana Paz'],
    lineas: [
      {
        autor: 'persona',
        canal: 'whatsapp',
        texto:
          'Soy Ana, mi placa es ab123cd. Vivo en la calle 5 de Julio, casa 12, frente a la panadería La Espiga. Me atendió el conductor Pedro Ramirez y mi clave es Sol2024',
      },
    ],
  });
  for (const dato of ['Ana', 'ab123cd', 'Julio', 'Espiga', 'Pedro', 'Ramirez', 'Sol2024'])
    expect(sale, dato).not.toContain(dato);
  // Lo de la app sí sale: sin eso no se entiende el problema.
  expect(
    guionParaElModelo({
      nombres: [],
      lineas: [
        { autor: 'equipo', canal: 'whatsapp', texto: 'Abre Ajustes y busca Divoox Driver.' },
      ],
    }),
  ).toContain('Divoox Driver');
  // Una conversación larga manda el principio y el final, no solo el principio.
  const larga = guionParaElModelo({
    nombres: [],
    lineas: Array.from({ length: 30 }, (_, i) => ({
      autor: 'persona' as const,
      canal: 'whatsapp',
      texto: `mensaje ${i < 10 ? 'uno' : i === 29 ? 'ultimo' : 'medio'}`,
    })),
  });
  expect(larga).toContain('ultimo');
});

it('una solución con una dirección, un nombre y apellido o el nombre corto de la persona no se guarda', () => {
  expect(
    solucionLimpia('Pasa por la avenida Bolivar, edificio Sol, piso dos, y pide ayuda allí.'),
  ).toBe('');
  expect(solucionLimpia('Escribe a Luis Mora, que él te activa el sonido de la aplicación.')).toBe(
    '',
  );
  expect(
    solucionLimpia('Ana, entra a los ajustes del celular y activa el sonido.', ['Ana Paz']),
  ).toBe('');
  expect(solucionLimpia(SOLUCION_ES, ['Ana Paz'])).toBe(SOLUCION_ES);
  expect(solucionLimpia(SOLUCION_EN)).toBe(SOLUCION_EN);
});

it('una pasada completa escribe menos filas que las que declara al reloj', async () => {
  const e = await escenario();
  modelo(() => veredicto());
  for (let i = 0; i < 3; i++) await e.sonido('Ya funciona');
  for (let i = 0; i < 3; i++)
    await ticket(e, {
      id: `tk-${i}`,
      usuario: `usr-t${i}`,
      pais: 'VE',
      texto: 'no suena la oferta',
    });
  await e.DB.prepare(
    "UPDATE camila_personas SET permiso_ia = 1 WHERE usuario_id LIKE 'usr-t%'",
  ).run();
  const { db, cuenta } = contarFilas(e.DB);
  expect(await analizarProblemas(e.env, db)).toMatchObject({ mirados: 6 });
  expect(cuenta.escritas).toBeGreaterThan(0);
  expect(cuenta.escritas).toBeLessThanOrEqual(PRESUPUESTO_PROBLEMAS);
  expect(TAREA_CAMILA_PROBLEMAS.escriturasEsperadas).toBe(PRESUPUESTO_PROBLEMAS);
});

it('una confirmación con sus palabras cuenta; una que la niega o la deja para después, no', () => {
  for (const si of [
    'Listo, ya me suena. Muchas gracias.',
    'Ya me funcionó, gracias',
    'Perfecto, ya pude entrar',
    'Resuelto, mil gracias!',
    'It works now, thanks',
    'That worked. Thank you!',
  ])
    expect(confirmaCierre(si), si).toBe(true);
  for (const no of [
    'Listo, voy a probar',
    'Ya probé pero sigue igual',
    'No me funcionó',
    'Todavía no suena',
    '¿Ya funciona?',
    'ok luego pruebo',
    'It still does not work',
    'gracias',
  ])
    expect(confirmaCierre(no), no).toBe(false);
  const lineas = (final: string) => [
    { autor: 'persona' as const, canal: 'whatsapp', texto: 'no suena la oferta' },
    {
      autor: 'equipo' as const,
      canal: 'whatsapp',
      texto: 'Activa el sonido de la app en los ajustes.',
    },
    { autor: 'persona' as const, canal: 'whatsapp', texto: final },
  ];
  expect(
    quedoResuelto({ lineas: lineas('Listo, ya me suena. Muchas gracias.'), volvio: false }),
  ).toBe('confirmado');
  expect(quedoResuelto({ lineas: lineas('gracias'), volvio: false })).toBe('presunto');
  expect(quedoResuelto({ lineas: lineas('Listo, voy a probar'), volvio: false })).toBe('');
});
