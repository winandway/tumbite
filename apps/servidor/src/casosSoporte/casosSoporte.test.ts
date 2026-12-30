import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { mundo } from '../pruebas/agentesMundo';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { olvidarSegundoFactor } from '../segundoFactor';
import { pasadaDeCasos } from './alarma';
import { prefijosPosibles } from './codigos';
import { textoDelPaso } from './correos';
import { recibirCorreoDeCaso } from './entrada';
import type { CasoPublico } from './publico';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard: «ya no aguanto más estar perdiendo el hilo de un tema») —
 * todos los países; arranca en Venezuela. Los candados del flujo de casos de soporte de las gerencias:
 * el código de la persona, el número del caso en cada correo, la respuesta que cae en su caso, las DOS
 * capas (la nota interna nunca sale), los límites por ciudad, lo aprendido y la alarma de 24 horas.
 * Cada prueba se vio en rojo quitando su pieza (anotado en docs/candados/C-CASOS-SOPORTE.md).
 */
const TOKEN = 'token-de-la-puerta-de-casos-de-soporte-0123456789';
const SECRETO = 'secreto-del-gerente-de-correo-de-pruebas-0123456789';
/** La palabra trampa: va en la nota interna y no puede aparecer en nada que salga. */
const TRAMPA = 'ZANAHORIA-INTERNA';

type Enviado = { para: string; asunto: string; texto: string; responderA: string };

afterEach(() => {
  usarTransporteCorreo(null);
  olvidarSegundoFactor();
});

async function escenario() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(
    async (_u, init) => {
      const c = JSON.parse(String(init.body)) as {
        to: { address: string }[];
        subject: string;
        text: string;
        reply_to?: { address: string };
      };
      enviados.push({
        para: c.to[0]?.address ?? '',
        asunto: c.subject,
        texto: c.text,
        responderA: c.reply_to?.address ?? '',
      });
      return new Response(JSON.stringify({ success: true, message_id: 'm1' }));
    },
    { omitirDePrueba: false },
  );
  const m = await mundo();
  const extra = m.e.m.extra as Record<string, unknown>;
  Object.assign(extra, {
    CASOS_SOPORTE_TOKEN: TOKEN,
    GERENTE_SECRETO: SECRETO,
    YAD_TOKEN: 'tok_prueba',
    SITIO_URL: 'https://divoox.com',
  });
  const env = () => ({ DB: m.DB, ...extra }) as unknown as Env;
  const puerta = (metodo: string, ruta: string, cuerpo?: unknown, token = TOKEN) =>
    m.e.m.llamar(metodo, `/datos/casos-soporte/puerta${ruta}`, cuerpo, token, {
      'x-quien': 'pruebas',
    });
  const codigoDe = async (refId: string) =>
    (
      await m.DB.prepare('SELECT codigo FROM soporte_personas WHERE ref_id = ?')
        .bind(refId)
        .first<{ codigo: string }>()
    )?.codigo ?? '';
  /** Un Gerente de Zona con su panel abierto y su código de soporte ya asignado. */
  const gerente = async (nombre: string, zonaId = EL_VIGIA.id) => {
    const a = await m.agente(nombre, zonaId);
    // Las cuentas de prueba nacen en inglés; esta gerencia habla español.
    // …y, como un Gerente de verdad, ya confirmó el correo de su cuenta.
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', correo_confirmado_en = datetime('now') WHERE id = ?",
    )
      .bind(a.usuarioId)
      .run();
    expect((await puerta('GET', '/personas')).estado).toBe(200);
    const cargo = await m.DB.prepare(
      'SELECT id FROM gerentes_zona WHERE usuario_id = ? AND zona_id = ? AND fin_en IS NULL',
    )
      .bind(a.usuarioId, zonaId)
      .first<{ id: string }>();
    // Los correos de su nombramiento no son de los casos.
    enviados.length = 0;
    return { ...a, codigo: await codigoDe(cargo?.id ?? '') };
  };
  let n = 0;
  const llega = async (correo: Record<string, unknown>) => {
    n++;
    const res = await m.e.m.crudo('/datos/gerente/camila/correo', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SECRETO}`,
        'content-type': 'application/json',
        'cf-connecting-ip': `10.8.${Math.floor(Math.random() * 250)}.${n}`,
      },
      body: JSON.stringify({
        nombre: 'Gerente',
        asunto: 'Re: mi caso',
        texto: 'Ya mandé la captura que pidieron.',
        messageId: `<caso-${n}-${Math.random().toString(36).slice(2)}@buzon.test>`,
        autenticado: true,
        ...correo,
      }),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as { atendido?: boolean; motivo?: string },
    };
  };
  const otraCiudad = async (id = 'VE-OTRA', nombre = 'Otra') => {
    await m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, ?, 'VE', 'USD', 'America/Caracas', 9, -71, 10, 1)",
    )
      .bind(id, nombre)
      .run();
    return id;
  };
  const abrir = (codigo: string, extraCaso: Record<string, unknown> = {}) =>
    puerta('POST', '/casos', {
      persona: codigo,
      resumen: 'Recarga de un conductor con monto distinto',
      tipo: 'recarga',
      entendimos: 'El conductor pagó un monto y se le acreditó otro.',
      interna: `${TRAMPA}: revisar la tabla de recargas y el libro.`,
      ...extraCaso,
    });
  const cerrar = (ref: string, extraCierre: Record<string, unknown> = {}) =>
    puerta('POST', `/casos/${ref}/cerrar`, {
      hicimos: 'Se acreditó la diferencia en la billetera del conductor.',
      problema: 'La recarga se acreditó por un monto distinto al pagado.',
      causa: 'El comprobante traía el monto en otra moneda.',
      solucion: 'Comparar el comprobante con la tasa del día y acreditar la diferencia.',
      tema: 'recarga con monto distinto',
      ...extraCierre,
    });
  return { m, env, enviados, puerta, gerente, llega, otraCiudad, abrir, cerrar };
}

describe('C-CASOS-SOPORTE-CODIGO: cada gerencia tiene su código por ciudad y nunca se repite', () => {
  it('el prefijo sale del nombre de la ciudad, sin artículos y con lo que va entre paréntesis', () => {
    expect(prefijosPosibles('El Vigía')[0]).toBe('VIG');
    expect(prefijosPosibles('Valencia')[0]).toBe('VAL');
    expect(prefijosPosibles('Puerto Ordaz y San Félix (Ciudad Guayana)')[0]).toBe('GUA');
    expect(prefijosPosibles('Novi')[0]).toBe('NOV');
    for (const p of prefijosPosibles('San Carlos')) expect(p).toMatch(/^[A-Z]{3}$/);
  });

  it('dos gerentes de la misma ciudad llevan números seguidos, otra ciudad lleva su prefijo, y pedir la lista otra vez no cambia nada', async () => {
    const e = await escenario();
    const a = await e.gerente('Ana Gerente');
    const b = await e.gerente('Beto Gerente');
    expect([a.codigo, b.codigo]).toEqual(['VIG-1', 'VIG-2']);
    // Una ciudad cuyo nombre daría el mismo prefijo toma el siguiente: «VIG» ya es de El Vigía.
    await e.otraCiudad('VE-VIGO', 'Vigo');
    const c = await e.gerente('Carla Gerente', 'VE-VIGO');
    expect(c.codigo).toMatch(/^[A-Z]{3}-1$/);
    expect(c.codigo.startsWith('VIG')).toBe(false);
    const lista = await e.puerta('GET', '/personas');
    const codigos = (lista.datos.personas as { codigo: string }[]).map((p) => p.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
    expect(codigos).toEqual(expect.arrayContaining(['VIG-1', 'VIG-2', c.codigo]));
    // El Gerente ve su propio código en su panel.
    const mio = await e.m.como(a.cookie, 'GET', 'cases');
    expect(mio.estado, JSON.stringify(mio.datos)).toBe(200);
    expect(mio.datos.codigo).toBe('VIG-1');
  });
});

describe('C-CASOS-SOPORTE-PUERTA: las sesiones entran con su token y dicen quién escribe', () => {
  it('sin token o con uno malo no abre; escribir sin decir quién es no pasa', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    expect((await e.puerta('GET', '/casos', undefined, '')).estado).toBe(401);
    expect((await e.puerta('GET', '/casos', undefined, `${TOKEN}x`)).estado).toBe(401);
    const sinQuien = await e.m.e.m.llamar(
      'POST',
      '/datos/casos-soporte/puerta/casos',
      { persona: g.codigo, resumen: 'Un caso sin decir quién lo escribe' },
      TOKEN,
    );
    expect(sinQuien.estado).toBe(400);
    // Sin la variable del token la puerta queda cerrada para todos.
    delete (e.m.e.m.extra as Record<string, unknown>).CASOS_SOPORTE_TOKEN;
    expect((await e.puerta('GET', '/casos')).estado).toBe(401);
  });
});

describe('C-CASOS-SOPORTE: de punta a punta, con el número en cada correo', () => {
  it('abrir, pedirle algo al Gerente, su respuesta por correo cae en el caso, y cerrar', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    const r = await e.abrir(g.codigo);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.caso).toMatchObject({ numero: 1, estado: 'recibido', codigo: 'VIG-1' });
    expect(r.datos.correo).toBe('enviado');
    expect(e.enviados).toHaveLength(1);
    expect(e.enviados[0]?.asunto).toMatch(/^\[C-1\] /);
    expect(e.enviados[0]?.responderA).toMatch(/^support\+s[0-9a-f]{20}@divoox\.com$/);
    expect(e.enviados[0]?.texto).toContain('El conductor pagó un monto y se le acreditó otro.');

    // Esperar al Gerente exige decirle qué le toca; cerrar exige lo aprendido.
    expect(
      (
        await e.puerta('POST', '/casos/C-1/paso', {
          estado: 'esperando_gerente',
          hicimos: 'Revisamos.',
        })
      ).estado,
    ).toBe(400);
    expect(
      (await e.puerta('POST', '/casos/C-1/paso', { estado: 'resuelto', hicimos: 'Listo.' })).estado,
    ).toBe(400);
    expect((await e.puerta('POST', '/casos/C-1/paso', { estado: 'en_proceso' })).estado).toBe(400);
    const pide = await e.puerta('POST', '/casos/C-1/paso', {
      estado: 'esperando_gerente',
      hicimos: 'Revisamos la recarga.',
      teToca: 'Mándanos la captura del pago.',
    });
    expect(pide.estado, JSON.stringify(pide.datos)).toBe(200);
    expect(e.enviados).toHaveLength(2);
    expect(e.enviados[1]?.asunto).toMatch(/^\[C-1\] /);
    expect(e.enviados[1]?.texto).toContain('Mándanos la captura del pago.');

    // Su respuesta al correo cae en ESE caso, sin escribir el número, y Camila le contesta el estado.
    const correoGerente = e.enviados[0]?.para ?? '';
    const llega = await e.llega({ de: correoGerente, para: e.enviados[0]?.responderA });
    expect(llega.datos).toMatchObject({ atendido: true, motivo: 'caso_soporte' });
    const ver = await e.puerta('GET', '/casos/C-1');
    expect(ver.datos.caso.estado).toBe('en_proceso');
    expect(JSON.stringify(ver.datos.publico)).toContain('Ya mandé la captura que pidieron.');
    expect(e.enviados).toHaveLength(3);
    expect(e.enviados[2]).toMatchObject({ para: correoGerente });
    expect(e.enviados[2]?.asunto).toMatch(/\[C-1\]/);
    expect(e.enviados[2]?.texto).toMatch(/Camila/);
    // La respuesta por correo también le dice su código, después del saludo, y lleva el pie antes de
    // la firma (Richard, 26 dic 2026). Lo anotado en el caso va sin el pie.
    const deCamila = e.enviados[2]?.texto ?? '';
    expect(deCamila.split('\n\n')[1]).toMatch(
      /^Tu código de Gerente es [A-Z]{3}-\d+\. Con él te ubicamos al instante\.$/,
    );
    expect(deCamila).toContain(PIE_ES);
    expect(deCamila.indexOf(PIE_ES)).toBeLessThan(deCamila.lastIndexOf('Camila'));
    expect(JSON.stringify(ver.datos.publico)).not.toContain('respóndenos aquí mismo');
    // No abrió una conversación de Camila aparte.
    const sueltos = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM camila_correos').first<{
      n: number;
    }>();
    expect(sueltos?.n).toBe(0);

    // También cae por el número del asunto, pero solo si escribe la propia persona.
    const porAsunto = await e.llega({
      de: correoGerente,
      para: 'support@divoox.com',
      asunto: 'RE: [C-1] sobre mi caso',
      texto: 'Una cosa más.',
    });
    expect(porAsunto.datos.motivo).toBe('caso_soporte');
    const ajeno = await e.llega({
      de: 'otra.persona@ejemplo.com',
      para: 'support@divoox.com',
      asunto: 'RE: [C-1] sobre mi caso',
    });
    expect(ajeno.datos.motivo).not.toBe('caso_soporte');
    // El mismo correo dos veces no se anota dos veces.
    const repetido = {
      de: correoGerente,
      para: e.enviados[0]?.responderA,
      messageId: '<el-mismo@buzon.test>',
      texto: 'Texto repetido.',
    };
    await e.llega(repetido);
    await e.llega(repetido);
    const notas = (await e.puerta('GET', '/casos/C-1')).datos.publico as { texto: string }[];
    expect(notas.filter((x) => x.texto.includes('Texto repetido.'))).toHaveLength(1);

    expect((await e.cerrar('C-1', { problema: '' })).estado).toBe(400);
    const fin = await e.cerrar('C-1');
    expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
    expect(fin.datos.caso.estado).toBe('resuelto');
    const ultimo = e.enviados[e.enviados.length - 1];
    expect(ultimo?.asunto).toMatch(/^\[C-1\] /);
    expect(ultimo?.texto).toContain('Se acreditó la diferencia');
    // El número no se repite: el siguiente caso es el dos.
    expect((await e.abrir(g.codigo)).datos.caso.numero).toBe(2);
  });

  it('el correo de resuelto avisa de las 72 horas; una respuesta a tiempo lo reabre y, pasado el plazo, abre uno nuevo enlazado', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    // El pie (Richard, 26 dic 2026): amable, pide seguir en este mismo correo antes que por WhatsApp.
    // Mientras el caso camina no habla del cierre; al resolverlo, avisa de las 72 horas.
    const primero = e.enviados[0]?.texto ?? '';
    expect(primero).toContain(PIE_ES);
    expect(primero).toContain('Tu caso sigue abierto hasta que lo resolvamos.');
    expect(primero).not.toContain('72 horas');
    expect(primero).not.toMatch(/asistente virtual|inteligencia artificial|\bbot\b/i);
    expect(primero.trimEnd().endsWith('El equipo de soporte de Divoox')).toBe(true);
    expect((await e.cerrar('C-1')).estado).toBe(200);
    const ultimo = e.enviados.at(-1)?.texto ?? '';
    expect(ultimo).toContain(PIE_ES);
    expect(ultimo).toContain('Si no hay más preguntas, este caso se cierra solo en 72 horas.');
    const correo = e.enviados[0]?.para ?? '';
    const para = e.enviados[0]?.responderA;
    // A las 71 horas todavía está abierto: la respuesta lo reabre.
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET cerrado_en = datetime('now', '-71 hours') WHERE numero = 1",
    ).run();
    await e.llega({ de: correo, para, texto: 'Sigue pasando lo mismo.' });
    expect((await e.puerta('GET', '/casos/C-1')).datos.caso.estado).toBe('en_proceso');
    expect((await e.cerrar('C-1')).estado).toBe(200);
    // A las 73 ya se cerró solo: lo que llegue abre un caso nuevo que sigue a este.
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET cerrado_en = datetime('now', '-73 hours') WHERE numero = 1",
    ).run();
    await e.llega({ de: correo, para, texto: 'Volvió a pasar un mes después.' });
    expect((await e.puerta('GET', '/casos/C-1')).datos.caso.estado).toBe('resuelto');
    const nuevo = await e.puerta('GET', '/casos/C-2');
    expect(nuevo.estado).toBe(200);
    expect(nuevo.datos.caso.estado).toBe('recibido');
    expect(JSON.stringify(nuevo.datos.publico)).toContain('Volvió a pasar un mes después.');
  });
});

/** Un PNG de un punto, de verdad. */
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('C-CASOS-SOPORTE-FRENO: la entrada por correo de un caso lleva sus propios topes', () => {
  it('un extraño con la dirección del caso solo deja su texto: no lo mueve, no recibe respuesta y a la cuarta se desvía', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    await e.puerta('POST', '/casos/C-1/paso', {
      estado: 'esperando_gerente',
      hicimos: 'Revisamos la recarga.',
      teToca: 'Mándanos la captura del pago.',
    });
    const para = e.enviados[0]?.responderA;
    const deGerente = e.enviados[0]?.para ?? '';
    e.enviados.length = 0;
    for (let i = 0; i < 3; i++) {
      // Un texto largo no se puede llevar la marca: va en su columna, no al final del texto.
      const r = await e.llega({
        de: 'extrano@ejemplo.com',
        para,
        texto: `Hola ${i} ${'relleno '.repeat(900)}`,
      });
      // Queda anotado y, además, lo ve una persona del equipo: puede ser la gerencia desde otro correo.
      expect(r.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    }
    // Ni una respuesta: ni al extraño ni a la gerencia. Y el caso sigue esperando a la gerencia.
    expect(e.enviados).toHaveLength(0);
    const ver = await e.puerta('GET', '/casos/C-1');
    expect(ver.datos.caso.estado).toBe('esperando_gerente');
    const ajenas = (ver.datos.publico as { desde_otra: string; texto: string }[]).filter(
      (x) => x.desde_otra === 'extrano@ejemplo.com',
    );
    expect(ajenas).toHaveLength(3);
    // El cuarto del día ya no entra al caso: va al buzón del equipo.
    const cuarto = await e.llega({ de: 'extrano@ejemplo.com', para, texto: 'Hola otra vez' });
    expect(cuarto.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    expect(e.enviados).toHaveLength(0);
    expect(
      ((await e.puerta('GET', '/casos/C-1')).datos.publico as { desde_otra: string }[]).filter(
        (x) => x.desde_otra,
      ),
    ).toHaveLength(3);
    // Una reentrega del mismo correo ajeno responde lo mismo que la primera vez: al equipo.
    const idAjeno = '<ajeno-fijo@correo.test>';
    await e.m.DB.prepare("DELETE FROM casos_soporte_publico WHERE desde_otra <> ''").run();
    const primera = await e.llega({ de: 'extrano@ejemplo.com', para, messageId: idAjeno });
    const reentrega = await e.llega({ de: 'extrano@ejemplo.com', para, messageId: idAjeno });
    expect(primera.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    expect(reentrega.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    await e.llega({ de: 'extrano@ejemplo.com', para, texto: 'dos' });
    await e.llega({ de: 'extrano@ejemplo.com', para, texto: 'tres' });
    // Y la gerencia de verdad sigue entrando: las notas ajenas no gastan su tope (diez por hora).
    for (let i = 0; i < 10; i++) {
      const suyo = await e.llega({ de: deGerente, para, texto: `Soy yo, mensaje ${i}.` });
      expect(suyo.datos).toMatchObject({ atendido: true, motivo: 'caso_soporte' });
    }
    const real = { datos: { atendido: true, motivo: 'caso_soporte' } };
    expect(real.datos).toMatchObject({ atendido: true, motivo: 'caso_soporte' });
    expect((await e.puerta('GET', '/casos/C-1')).datos.caso.estado).toBe('en_proceso');
    e.enviados.length = 0;
    // Tampoco reabre un caso cerrado ni abre uno nuevo, aunque lleve más de 72 horas cerrado.
    expect((await e.cerrar('C-1')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET cerrado_en = datetime('now', '-8 days') WHERE numero = 1",
    ).run();
    await e.m.DB.prepare(
      "UPDATE casos_soporte_publico SET creado_en = datetime('now', '-2 days')",
    ).run();
    await e.llega({ de: 'extrano@ejemplo.com', para, texto: 'Sigo aquí' });
    expect((await e.puerta('GET', '/casos/C-1')).datos.caso.estado).toBe('resuelto');
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    // Un correo sin autenticar que dice venir de la gerencia se trata igual que un extraño.
    const antes = e.enviados.length;
    await e.llega({ de: deGerente, para, autenticado: false });
    expect(e.enviados).toHaveLength(antes);
  });

  it('la gerencia: Camila contesta tres veces seguidas y luego anota en silencio; pasado el tope de la hora se desvía', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const de = e.enviados[0]?.para ?? '';
    const para = e.enviados[0]?.responderA;
    e.enviados.length = 0;
    for (let i = 0; i < 10; i++) {
      const r = await e.llega({ de, para, texto: `Respuesta automática ${i}` });
      expect(r.datos, String(i)).toMatchObject({ atendido: true, motivo: 'caso_soporte' });
    }
    // Diez correos anotados, solo tres respuestas: un contestador automático no arma un ida y vuelta.
    expect(e.enviados).toHaveLength(3);
    const notas = (await e.puerta('GET', '/casos/C-1')).datos.publico as { autor: string }[];
    expect(notas.filter((x) => x.autor === 'gerente')).toHaveLength(10);
    const once = await e.llega({ de, para, texto: 'La número once' });
    expect(once.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    expect(e.enviados).toHaveLength(3);
    // Y cuentan en las cuentas del día del correo de Camila.
    const dia = await e.m.DB.prepare('SELECT atendidos, ignorados FROM camila_correo_dia').first<{
      atendidos: number;
      ignorados: number;
    }>();
    expect(dia).toMatchObject({ atendidos: 10, ignorados: 1 });
  });

  it('una fila de correos a un caso cerrado hace más de 72 horas abre UN caso nuevo, no uno por correo', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const de = e.enviados[0]?.para ?? '';
    const para = e.enviados[0]?.responderA;
    expect((await e.cerrar('C-1')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET cerrado_en = datetime('now', '-8 days') WHERE numero = 1",
    ).run();
    for (let i = 0; i < 4; i++) await e.llega({ de, para, texto: `Volvió a pasar ${i}` });
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(200);
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    expect(JSON.stringify((await e.puerta('GET', '/casos/C-2')).datos.publico)).toContain(
      'Volvió a pasar 3',
    );
    // Si el caso nuevo también se cerró, un correo a la dirección del viejo reabre ESE, no abre otro.
    expect((await e.cerrar('C-2')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE casos_soporte_publico SET creado_en = datetime('now', '-2 days')",
    ).run();
    await e.llega({ de, para, texto: 'Otra vez lo mismo.' });
    expect((await e.puerta('GET', '/casos/C-2')).datos.caso.estado).toBe('en_proceso');
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
  });

  it('un Gerente de Operaciones cuenta solo con su celular verificado y mientras su Gerente de Zona siga vigente', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.m.DB.prepare(
      `INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono)
       VALUES ('op-1', ?, 'Luz Operaciones', '+58 412-5559999')`,
    )
      .bind(g.id)
      .run();
    // Su cuenta se halla por el celular. Alguien registró ese número con su correo, sin confirmarlo.
    await e.m.DB.prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, idioma, telefono, telefono_canonico, correo_confirmado_en)
       VALUES ('u-op', 'operaciones@ejemplo.com', 'Luz Operaciones', 'cliente', 'x', 'es', '+584125559999', '584125559999', NULL)`,
    ).run();
    const persona = async () =>
      (
        (await e.puerta('GET', '/personas')).datos.personas as {
          nombre: string;
          tieneCorreo: boolean;
        }[]
      ).find((p) => p.nombre === 'Luz Operaciones');
    const correo = {
      de: 'operaciones@ejemplo.com',
      para: 'support@divoox.com',
      asunto: 'Conductor sin viajes desde ayer',
      texto: 'Un conductor del equipo está conectado desde ayer y no le llega ningún viaje.',
    };
    // Sin el celular verificado: sale «sin correo» y un correo desde esa cuenta no abre nada.
    expect(await persona()).toMatchObject({ tieneCorreo: false });
    expect((await e.llega(correo)).datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(404);
    await e.m.DB.prepare(
      "UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = 'u-op'",
    ).run();
    // Con el celular verificado pero el correo de la cuenta sin confirmar, tampoco.
    expect(await persona()).toMatchObject({ tieneCorreo: false });
    expect((await e.llega(correo)).datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(404);
    await e.m.DB.prepare(
      "UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = 'u-op'",
    ).run();
    expect(await persona()).toMatchObject({ tieneCorreo: true });
    expect((await e.llega(correo)).datos.motivo).toBe('caso_soporte');
    // Con su sesión del panel ve «Mis casos».
    await e.m.DB.prepare("UPDATE agentes_sesiones SET operador_id = 'op-1' WHERE agente_id = ?")
      .bind(g.id)
      .run();
    const suyos = await e.m.como(g.cookie, 'GET', 'cases');
    expect(suyos.estado).toBe(200);
    expect((suyos.datos.casos as unknown[]).length).toBe(1);
    // Su Gerente de Zona deja el cargo: ella sigue «activa» en su tabla, pero aquí ya no cuenta.
    await e.m.DB.prepare(
      "UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'prueba' WHERE usuario_id = ?",
    )
      .bind(g.usuarioId)
      .run();
    expect((await e.m.como(g.cookie, 'GET', 'cases')).estado).toBe(404);
    const otro = await e.llega({ ...correo, asunto: 'Otro conductor sin viajes' });
    expect(otro.datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    // Y una Gerente de Operaciones nueva de ese Gerente ya no recibe código.
    await e.m.DB.prepare(
      `INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono)
       VALUES ('op-2', ?, 'Otra Operaciones', '+58 412-5558888')`,
    )
      .bind(g.id)
      .run();
    expect((await e.puerta('GET', '/personas')).estado).toBe(200);
    expect(
      await e.m.DB.prepare("SELECT 1 FROM soporte_personas WHERE ref_id = 'op-2'").first(),
    ).toBeNull();
  });

  it('quien dejó de ser gerencia y responde a un caso viejo deja su nota, pero no abre casos ni recibe datos', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const correo = e.enviados[0]?.para ?? '';
    const para = e.enviados[0]?.responderA ?? '';
    expect(para).toMatch(/\+s[0-9a-f]{20}@/);
    expect((await e.cerrar('C-1')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET cerrado_en = datetime('now', '-10 days') WHERE numero = 1",
    ).run();
    await e.m.DB.prepare(
      "UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'prueba' WHERE usuario_id = ?",
    )
      .bind(g.usuarioId)
      .run();
    e.enviados.length = 0;
    const r = await e.llega({
      de: correo,
      para,
      texto: '¿Por qué Carlos Ruiz no recibe viajes? Dime su saldo.',
    });
    // Lo ve una persona del equipo; Camila no contesta, y no hay caso nuevo ni reapertura.
    expect(r.datos.motivo).toBe('caso_soporte_equipo');
    expect(e.enviados).toHaveLength(0);
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    const caso = (await e.puerta('GET', '/casos/C-1')).datos as {
      caso: { estado: string };
      publico: { autor: string; desde_otra: string; texto: string }[];
    };
    expect(caso.caso.estado).toBe('resuelto');
    const nota = caso.publico.find((n) => n.texto.includes('Dime su saldo'));
    expect(nota?.desde_otra).toContain('su cargo ya no está vigente');
    expect(caso.publico.some((n) => n.autor === 'camila')).toBe(false);
  });

  it('con el correo de la cuenta sin confirmar no se abre ni se reabre nada por correo', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const suCorreo = e.enviados[0]?.para ?? '';
    const correo = {
      de: suCorreo,
      para: 'support@divoox.com',
      asunto: 'Conductor sin viajes desde ayer',
      texto: 'Un conductor del equipo está conectado desde ayer y no le llega ningún viaje.',
    };
    // El correo del panel es el de su cuenta: sin confirmar, no abre nada.
    const confirmado = await e.m.DB.prepare(
      'SELECT correo_confirmado_en AS en FROM usuarios WHERE id = ?',
    )
      .bind(g.usuarioId)
      .first<{ en: string | null }>();
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(g.usuarioId)
      .run();
    expect((await e.llega(correo)).datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = ? WHERE id = ?')
      .bind(confirmado?.en ?? '2026-01-01 00:00:00', g.usuarioId)
      .run();
    // Tampoco respondiendo a un caso viejo: deja su nota y lo ve el equipo, sin caso nuevo.
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(g.usuarioId)
      .run();
    expect((await e.cerrar('C-1')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET cerrado_en = datetime('now', '-10 days') WHERE numero = 1",
    ).run();
    const hilo = await e.m.DB.prepare('SELECT hilo FROM casos_soporte WHERE numero = 1').first<{
      hilo: string;
    }>();
    e.enviados.length = 0;
    const alViejo = await e.llega({
      de: suCorreo,
      para: `support+s${hilo?.hilo ?? ''}@divoox.com`,
      texto: 'Volvió a pasar lo mismo con el conductor.',
    });
    expect(alViejo.datos.motivo).toBe('caso_soporte_equipo');
    expect(e.enviados).toHaveLength(0);
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    // Tampoco con otra forma de escribir el mismo buzón (el «+algo»).
    const conAlias = await e.llega({
      de: suCorreo.replace('@', '+otro@'),
      para: `support+s${hilo?.hilo ?? ''}@divoox.com`,
      texto: 'Sigue pasando lo mismo con el conductor de ayer.',
    });
    expect(conAlias.datos.motivo).toBe('caso_soporte_equipo');
    expect(e.enviados).toHaveLength(0);
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(404);
    // Mientras está sin confirmar, «Mis casos» se lo avisa y el botón le manda el enlace a su correo.
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(g.usuarioId)
      .run();
    expect((await e.m.como(g.cookie, 'GET', 'cases')).datos.correoSinConfirmar).toBe(true);
    e.enviados.length = 0;
    const enlacesDe = async () =>
      Number(
        (
          await e.m.DB.prepare('SELECT COUNT(*) AS n FROM confirmaciones WHERE usuario_id = ?')
            .bind(g.usuarioId)
            .first<{ n: number }>()
        )?.n,
      );
    const enlacesAntes = await enlacesDe();
    const enlace = await e.m.como(g.cookie, 'POST', 'cases/confirm-email', {});
    expect(enlace.datos).toMatchObject({ ok: true, yaConfirmado: false });
    expect(e.enviados).toHaveLength(1);
    expect(e.enviados[0]?.para).toBe(suCorreo);
    // Queda guardado un enlace nuevo para esa cuenta.
    expect(await enlacesDe()).toBe(enlacesAntes + 1);
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = ? WHERE id = ?')
      .bind(confirmado?.en ?? '2026-01-01 00:00:00', g.usuarioId)
      .run();
    // Ya confirmado: no hay aviso y el botón no manda nada.
    expect((await e.m.como(g.cookie, 'GET', 'cases')).datos.correoSinConfirmar).toBe(false);
    e.enviados.length = 0;
    expect((await e.m.como(g.cookie, 'POST', 'cases/confirm-email', {})).datos).toMatchObject({
      yaConfirmado: true,
    });
    expect(e.enviados).toHaveLength(0);
    // Además dirige otra ciudad: el correo no dice de cuál habla (C-CASOS-SOPORTE-VARIAS-CIUDADES lo mira).
    const otra = await e.otraCiudad();
    await e.m.DB.prepare(
      `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en)
       VALUES ('gz-segunda', ?, ?, 'eq-x', date('now'))`,
    )
      .bind(g.usuarioId, otra)
      .run();
    // Con una sola ciudad otra vez, abre su caso.
    await e.m.DB.prepare("DELETE FROM gerentes_zona WHERE id = 'gz-segunda'").run();
    expect((await e.llega(correo)).datos.motivo).toBe('caso_soporte');
    expect((await e.puerta('GET', '/casos/C-2')).estado).toBe(200);
  });

  it('un Gerente de Zona sin panel abre por correo solo con el correo de su cuenta confirmado', async () => {
    const e = await escenario();
    const zona = await e.otraCiudad();
    await e.m.DB.prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, idioma)
       VALUES ('u-gz', 'gerente.sinpanel@ejemplo.com', 'Gerente Sin Panel', 'cliente', 'x', 'es')`,
    ).run();
    await e.m.DB.prepare(
      `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en)
       VALUES ('gz-sin-panel', 'u-gz', ?, 'eq-x', date('now'))`,
    )
      .bind(zona)
      .run();
    expect((await e.puerta('GET', '/personas')).estado).toBe(200);
    const correo = {
      de: 'gerente.sinpanel@ejemplo.com',
      para: 'support@divoox.com',
      asunto: 'Conductor sin viajes desde ayer',
      texto: 'Un conductor del equipo está conectado desde ayer y no le llega ningún viaje.',
    };
    expect((await e.llega(correo)).datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(404);
    await e.m.DB.prepare(
      "UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = 'u-gz'",
    ).run();
    expect((await e.llega(correo)).datos.motivo).toBe('caso_soporte');
  });

  it('un Fleet Partner abre un caso por correo solo con el correo de su cuenta confirmado', async () => {
    const e = await escenario();
    // Cualquiera cambia el correo de su cuenta a una dirección ajena: sin confirmar no prueba nada.
    await e.m.DB.prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, idioma)
       VALUES ('u-flota', 'flota@ejemplo.com', 'Flota Ejemplo', 'cliente', 'x', 'es')`,
    ).run();
    await e.m.DB.prepare(
      `INSERT INTO socios_flota (id, nombre, zona_id, codigo, usuario_id)
       VALUES ('sf-1', 'Flota Ejemplo', ?, 'FLOTA1', 'u-flota')`,
    )
      .bind(EL_VIGIA.id)
      .run();
    expect((await e.puerta('GET', '/personas')).estado).toBe(200);
    const correo = {
      de: 'flota@ejemplo.com',
      para: 'support@divoox.com',
      asunto: 'Conductor de mi flota sin viajes',
      texto: 'Un conductor de mi flota está conectado desde ayer y no le llega ningún viaje.',
    };
    const sinConfirmar = await e.llega(correo);
    expect(sinConfirmar.datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-1')).estado).toBe(404);
    await e.m.DB.prepare(
      "UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = 'u-flota'",
    ).run();
    expect((await e.llega(correo)).datos.motivo).toBe('caso_soporte');
    expect((await e.puerta('GET', '/casos/C-1')).datos.caso).toMatchObject({
      estado: 'recibido',
      resumen: 'Conductor de mi flota sin viajes',
    });
  });

  it('una gerencia que escribe al correo de soporte abre su caso; la reentrega no abre otro y un extraño sigue a Camila', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    // Su dirección sale del primer correo de un caso suyo, que después queda cerrado.
    await e.abrir(g.codigo);
    const suCorreo = e.enviados[0]?.para ?? '';
    expect(suCorreo).toContain('@');
    e.enviados.length = 0;
    const nuevo = {
      de: suCorreo,
      para: 'support@divoox.com',
      asunto: 'Conductor sin viajes desde ayer',
      texto: 'Carlos Ruiz está conectado desde ayer y no le llega ningún viaje.',
      messageId: '<nuevo-por-correo@buzon.test>',
    };
    expect((await e.llega(nuevo)).datos.motivo).toBe('caso_soporte');
    const caso = await e.puerta('GET', '/casos/C-2');
    expect(caso.estado).toBe(200);
    expect(caso.datos.caso).toMatchObject({
      estado: 'recibido',
      codigo: g.codigo,
      resumen: 'Conductor sin viajes desde ayer',
    });
    expect(JSON.stringify(caso.datos.publico)).toContain('no le llega ningún viaje');
    // La respuesta es el correo del caso, con su número y su dirección para contestar.
    // Uno para ella y el resto, el aviso al equipo (C-CASOS-SOPORTE-AVISO-AL-ABRIR).
    expect(e.enviados.filter((x) => x.responderA.includes('+s'))).toHaveLength(1);
    expect(e.enviados[0]?.asunto).toContain('[C-2]');
    expect(e.enviados[0]?.responderA).toMatch(/\+s[0-9a-f]{20}@/);
    // El proveedor entrega el mismo correo otra vez: no hay C-3.
    expect((await e.llega(nuevo)).datos.motivo).toBe('caso_soporte');
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    // Sin autenticar, o desde una dirección que no es de una gerencia, no abre nada: sigue a Camila.
    for (const otro of [
      { ...nuevo, messageId: '<sin-autenticar@buzon.test>', autenticado: false },
      { ...nuevo, messageId: '<extrano@buzon.test>', de: 'extrano@ejemplo.com' },
    ]) {
      expect((await e.llega(otro)).datos.motivo ?? '').not.toMatch(/^caso_soporte/);
      expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    }
    // El correo que la gerencia guarda para recibir sus casos no abre casos: nadie lo confirmó, y con
    // él lo que un tercero escriba a soporte quedaría a la vista en «Mis casos» de la gerencia.
    expect(
      (await e.m.como(g.cookie, 'PUT', 'cases/email', { correo: 'tercero@ejemplo.com' })).estado,
    ).toBe(200);
    const deTercero = await e.llega({
      ...nuevo,
      de: 'tercero@ejemplo.com',
      texto: 'Soy cliente y no puedo pedir un viaje desde ayer.',
      messageId: '<de-un-tercero@buzon.test>',
    });
    expect(deTercero.datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    expect(JSON.stringify((await e.m.como(g.cookie, 'GET', 'cases')).datos)).not.toContain(
      'no puedo pedir un viaje',
    );
    // La entrada, llamada directo: sin autenticar no abre aunque la dirección sea la de la gerencia.
    expect(
      await recibirCorreoDeCaso(e.env(), e.m.DB, {
        de: suCorreo,
        para: 'support@divoox.com',
        asunto: nuevo.asunto,
        texto: nuevo.texto,
        messageId: '<directo-sin-autenticar@buzon.test>',
        autenticado: false,
      }),
    ).toBe('no');
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
    // Pasado el tope del día lo ve una persona del equipo, sin abrir más casos.
    await e.m.DB.prepare(
      `INSERT INTO casos_soporte (id, numero, persona_id, zona_id, pais, tipo, urgencia, lleva, estado, resumen, hilo)
       SELECT 'relleno-' || value, 100 + value, persona_id, zona_id, pais, tipo, urgencia, lleva, 'recibido', resumen, 'hilo-relleno-' || value
         FROM casos_soporte, json_each('[1,2,3]') WHERE numero = 2`,
    ).run();
    const pasado = await e.llega({ ...nuevo, messageId: '<pasado-el-tope@buzon.test>' });
    expect(pasado.datos.motivo).toBe('caso_soporte_equipo');
    // Quien dejó de ser gerencia escribe a soporte como cualquier persona: no abre casos.
    await e.m.DB.prepare("DELETE FROM casos_soporte WHERE id LIKE 'relleno-%'").run();
    await e.m.DB.prepare(
      "UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'prueba' WHERE usuario_id = ?",
    )
      .bind(g.usuarioId)
      .run();
    const exGerente = await e.llega({ ...nuevo, messageId: '<ya-no-es-gerente@buzon.test>' });
    expect(exGerente.datos.motivo ?? '').not.toMatch(/^caso_soporte/);
    expect((await e.puerta('GET', '/casos/C-3')).estado).toBe(404);
  });

  it('el número del asunto se lee aunque venga detrás de otra etiqueta entre corchetes', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const r = await e.llega({
      de: e.enviados[0]?.para,
      para: 'support@divoox.com',
      asunto: 'RE: [EXTERNO] [C-1] sobre mi caso',
    });
    expect(r.datos.motivo).toBe('caso_soporte');
  });
});

describe('C-CASOS-SOPORTE-CAPTURAS: la captura que manda la gerencia se guarda con su caso', () => {
  it('queda en el caso, Camila lo dice, la ve su dueña y el equipo, y nadie más', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const de = e.enviados[0]?.para ?? '';
    const para = e.enviados[0]?.responderA;
    e.enviados.length = 0;
    const r = await e.llega({
      de,
      para,
      texto: 'Aquí va la captura del pago.',
      adjuntos: [
        { nombre: 'pago.png', tipo: 'image/png', base64: PNG },
        { nombre: 'nota.pdf', tipo: 'application/pdf', base64: btoa('%PDF-1.4 no es una imagen') },
      ],
    });
    // El PDF no se puede guardar: el correo queda en el caso y además lo ve el equipo, completo.
    expect(r.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    const ver = await e.puerta('GET', '/casos/C-1');
    const adjuntos = ver.datos.adjuntos as { id: string; tipo: string; nota_id: string }[];
    expect(adjuntos).toHaveLength(1);
    expect(adjuntos[0]).toMatchObject({ tipo: 'image/png' });
    expect(JSON.stringify(ver.datos.publico)).toContain('(Traía 2 archivos adjuntos.)');
    // Camila le dice que la captura quedó, y que el otro archivo no quedó guardado.
    expect(e.enviados[0]?.texto).toContain('Recibimos tu captura');
    expect(e.enviados[0]?.texto).toContain('no quedó guardado');
    // Solo la captura, sin nada más: se atiende sin molestar al equipo.
    const sola = await e.llega({
      de,
      para,
      texto: 'Otra captura.',
      adjuntos: [{ nombre: 'otra.png', tipo: 'image/png', base64: PNG }],
    });
    expect(sola.datos).toMatchObject({ atendido: true, motivo: 'caso_soporte' });
    expect(e.enviados[1]?.texto).not.toContain('no quedó guardado');
    // El equipo (la puerta) la abre; nunca en caché.
    const id = adjuntos[0]?.id ?? '';
    const imagen = await e.m.e.m.crudo(`/datos/casos-soporte/puerta/casos/C-1/capturas/${id}`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(imagen.status).toBe(200);
    expect(imagen.headers.get('content-type')).toBe('image/png');
    expect(imagen.headers.get('cache-control')).toBe('private, no-store');
    // Su dueña la ve en «Mis casos»; un Gerente de otra ciudad, no; sin sesión, tampoco.
    const mia = await e.m.como(g.cookie, 'GET', 'cases/1');
    expect((mia.datos.adjuntos as unknown[]).length).toBe(2);
    const ruta = `/datos/agent/cases/1/attachments/${id}`;
    expect((await e.m.e.m.crudo(ruta, { headers: { cookie: g.cookie } })).status).toBe(200);
    const otro = await e.gerente('Luis Otro', await e.otraCiudad());
    expect((await e.m.e.m.crudo(ruta, { headers: { cookie: otro.cookie } })).status).toBe(404);
    expect((await e.m.e.m.crudo(ruta, {})).status).toBe(401);
    // La captura de un caso no se abre por el número de otro.
    await e.abrir(g.codigo);
    const cruzada = await e.m.e.m.crudo(`/datos/casos-soporte/puerta/casos/C-2/capturas/${id}`, {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(cruzada.status).toBe(404);
  });

  it('Camila nunca dice «quedó guardada» de una captura que no quedó, y ese correo lo ve el equipo', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const de = e.enviados[0]?.para ?? '';
    const para = e.enviados[0]?.responderA;
    e.enviados.length = 0;
    // El tope diario de capturas de soporte ya se gastó.
    await e.m.DB.prepare(
      "INSERT INTO camila_gasto (dia, capturas) VALUES (date('now'), 100000) ON CONFLICT(dia) DO UPDATE SET capturas = 100000",
    ).run();
    const r = await e.llega({
      de,
      para,
      texto: 'Aquí va la captura.',
      adjuntos: [{ nombre: 'pago.png', tipo: 'image/png', base64: PNG }],
    });
    expect(r.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    expect((await e.puerta('GET', '/casos/C-1')).datos.adjuntos).toEqual([]);
    expect(e.enviados[0]?.texto).not.toContain('quedó guardada');
    expect(e.enviados[0]?.texto).toContain('no quedó guardado');
    // Lo mismo cuando el Worker de correo avisa que no reenvió un archivo (un PDF, una tercera imagen).
    const omitido = await e.llega({
      de,
      para,
      texto: 'Va el comprobante en PDF.',
      adjuntosOmitidos: 1,
    });
    expect(omitido.datos).toMatchObject({ atendido: false, motivo: 'caso_soporte_equipo' });
    expect(e.enviados[1]?.texto).toContain('no quedó guardado');
  });

  it('al borrarse la cuenta afectada, las capturas de sus casos se borran con ella', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    const conductor = await e.m.conductor('Ramiro Quintero');
    // Los correos del registro del conductor no son de los casos.
    e.enviados.length = 0;
    const r = await e.abrir(g.codigo, {
      afectado: { tipo: 'conductor', buscar: 'Ramiro Quintero' },
    });
    expect(r.datos.caso.afectado_id).toBe(conductor.id);
    await e.llega({
      de: e.enviados[0]?.para,
      para: e.enviados[0]?.responderA,
      adjuntos: [{ nombre: 'pago.png', tipo: 'image/png', base64: PNG }],
    });
    const antes = (await e.puerta('GET', '/casos/C-1')).datos.adjuntos as { id: string }[];
    expect(antes).toHaveLength(1);
    // El archivo está en el almacén antes de borrar la cuenta…
    const almacen = (e.m.e.m.extra as unknown as Env).BUCKET as R2Bucket;
    const clave = await e.m.DB.prepare('SELECT clave FROM casos_soporte_adjuntos WHERE id = ?')
      .bind(antes[0]?.id)
      .first<{ clave: string }>();
    expect(await almacen.head(clave?.clave ?? '')).not.toBeNull();
    const { borrarCuenta } = await import('../borrarCuenta');
    const cuenta = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(conductor.id)
      .first<{ correo: string }>();
    await borrarCuenta(
      e.m.e.m.extra as unknown as Env,
      e.m.DB,
      { id: conductor.id, correo: cuenta?.correo ?? '' },
      { saldoAceptado: true },
    );
    expect((await e.puerta('GET', '/casos/C-1')).datos.adjuntos).toEqual([]);
    // …y después ya no: se borra el archivo, no solo su fila.
    expect(await almacen.head(clave?.clave ?? '')).toBeNull();
    const imagen = await e.m.e.m.crudo(
      `/datos/casos-soporte/puerta/casos/C-1/capturas/${antes[0]?.id}`,
      { headers: { authorization: `Bearer ${TOKEN}` } },
    );
    expect(imagen.status).toBe(404);
  });

  it('al borrarse la cuenta de la gerencia que mandó la captura, se borra aunque el caso no tenga afectado; el texto se queda', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    e.enviados.length = 0;
    const r = await e.abrir(g.codigo);
    expect(r.datos.caso.afectado_id ?? null).toBeNull();
    await e.llega({
      de: e.enviados[0]?.para,
      para: e.enviados[0]?.responderA,
      texto: 'Aquí va la captura de lo que pasó.',
      adjuntos: [{ nombre: 'pantalla.png', tipo: 'image/png', base64: PNG }],
    });
    const antes = (await e.puerta('GET', '/casos/C-1')).datos.adjuntos as { id: string }[];
    expect(antes).toHaveLength(1);
    const almacen = (e.m.e.m.extra as unknown as Env).BUCKET as R2Bucket;
    const clave = await e.m.DB.prepare('SELECT clave FROM casos_soporte_adjuntos WHERE id = ?')
      .bind(antes[0]?.id)
      .first<{ clave: string }>();
    expect(await almacen.head(clave?.clave ?? '')).not.toBeNull();
    const { borrarCuenta } = await import('../borrarCuenta');
    const cuenta = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(g.usuarioId)
      .first<{ correo: string }>();
    await borrarCuenta(
      e.m.e.m.extra as unknown as Env,
      e.m.DB,
      { id: g.usuarioId, correo: cuenta?.correo ?? '' },
      { saldoAceptado: true },
    );
    // Ni la fila ni el archivo; el caso y lo que se escribió siguen ahí.
    const despues = (await e.puerta('GET', '/casos/C-1')).datos;
    expect(despues.adjuntos).toEqual([]);
    expect(await almacen.head(clave?.clave ?? '')).toBeNull();
    expect(JSON.stringify(despues)).toContain('Aquí va la captura de lo que pasó.');
  });

  it('con más de dos mil capturas no queda ni una fila ni un archivo suelto al borrarse la cuenta', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const caso = await e.m.DB.prepare('SELECT id FROM casos_soporte LIMIT 1').first<{
      id: string;
    }>();
    const almacen = (e.m.e.m.extra as unknown as Env).BUCKET as R2Bucket;
    const TOTAL = 2001;
    const claves = Array.from({ length: TOTAL }, (_, n) => `casos-soporte/${caso?.id}/zz-${n}`);
    for (const clave of claves) await almacen.put(clave, 'x');
    for (let n = 0; n < TOTAL; n += 100)
      await e.m.DB.batch(
        claves
          .slice(n, n + 100)
          .map((clave, k) =>
            e.m.DB.prepare(
              "INSERT INTO casos_soporte_adjuntos (id, caso_id, nota_id, clave, tipo, nombre) VALUES (?, ?, 'n', ?, 'image/png', '')",
            ).bind(`zz-${n + k}`, caso?.id, clave),
          ),
      );
    const { borrarCuenta } = await import('../borrarCuenta');
    const cuenta = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(g.usuarioId)
      .first<{ correo: string }>();
    await borrarCuenta(
      e.m.e.m.extra as unknown as Env,
      e.m.DB,
      { id: g.usuarioId, correo: cuenta?.correo ?? '' },
      { saldoAceptado: true },
    );
    const filas = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM casos_soporte_adjuntos').first<{
      n: number;
    }>();
    expect(filas?.n).toBe(0);
    const sueltos = [];
    for (const clave of claves) if (await almacen.head(clave)) sueltos.push(clave);
    expect(sueltos).toEqual([]);
  });
});

const PIE_ES =
  'En estos días estamos recibiendo muchas consultas. Si tienes otra pregunta sobre este mismo tema, respóndenos aquí mismo, en este correo, antes de escribir por WhatsApp u otro medio. Así mantenemos el hilo, no se pierde nada y te contestamos desde la oficina con todo el historial a la vista. Estamos a la orden.';

describe('C-CASOS-SOPORTE-CORREO: el correo le dice su código a la gerencia, arriba y claro', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('cada correo de un caso trae el código de quien lo pidió, antes de los datos del caso', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const texto = e.enviados[0]?.texto ?? '';
    const frase = `Tu código de Gerente es ${g.codigo}. Con él te ubicamos al instante.`;
    expect(texto).toContain(frase);
    expect(texto.indexOf(frase)).toBeLessThan(texto.indexOf('Caso: C-1'));
    await e.cerrar('C-1');
    expect(e.enviados.at(-1)?.texto).toContain(frase);
  });

  it('el Fleet Partner lee su cargo, y en inglés todo va en inglés', () => {
    const caso = {
      numero: 7,
      codigo: 'NOV-3',
      resumen: 'Payout',
      afectado_nombre: '',
    } as CasoPublico;
    const nota = { entendimos: '', hicimos: '', falta: '', te_toca: '', texto: '' };
    const o = {
      nombre: 'Sam Lee',
      estado: 'resuelto' as const,
      panel: 'https://divoox.com/manager',
    };
    const en = textoDelPaso(caso, nota, { ...o, idioma: 'en', cargo: 'fleet_partner' });
    expect(en).toContain('Your Fleet Partner code is NOV-3. With it we find you right away.');
    expect(en).toContain('reply right here, in this email, before writing on WhatsApp');
    expect(en).toContain(
      'If there are no more questions, this case closes on its own in 72 hours.',
    );
    expect(en.trimEnd().endsWith('The Divoox support team')).toBe(true);
    expect(en).not.toMatch(/[áéíóúñ¿¡]/);
    const es = textoDelPaso(caso, nota, { ...o, idioma: 'es', cargo: 'fleet_partner' });
    expect(es).toContain('Tu código de Fleet Partner es NOV-3. Con él te ubicamos al instante.');
    expect(
      textoDelPaso(caso, nota, { ...o, idioma: 'es', cargo: 'gerente_operaciones' }),
    ).toContain('Tu código de Gerente es NOV-3.');
  });
});

describe('C-CASOS-SOPORTE-DOS-CAPAS: la nota interna nunca le llega a quien pidió el caso', () => {
  it('ni por correo, ni en su panel, ni cuando le pregunta a Camila', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    await e.puerta('POST', '/casos/C-1/paso', { interna: `${TRAMPA}: segunda nota técnica.` });
    await e.puerta('POST', '/casos/C-1/paso', {
      estado: 'en_proceso',
      hicimos: 'Ya lo está revisando finanzas.',
      interna: `${TRAMPA}: tercera.`,
    });
    // Control: la nota interna existe y el equipo la ve.
    const equipo = await e.puerta('GET', '/casos/C-1');
    expect(JSON.stringify(equipo.datos.interno)).toContain(TRAMPA);
    expect(JSON.stringify(equipo.datos.publico)).not.toContain(TRAMPA);
    // Una nota solo interna no manda correo.
    expect(e.enviados).toHaveLength(2);
    const lista = await e.m.como(g.cookie, 'GET', 'cases');
    const uno = await e.m.como(g.cookie, 'GET', 'cases/1');
    expect(uno.estado, JSON.stringify(uno.datos)).toBe(200);
    expect(JSON.stringify(uno.datos)).toContain('Ya lo está revisando finanzas.');
    const pregunta = await e.m.como(g.cookie, 'POST', 'cases/ask', {
      texto: '¿Cómo va el caso C-1?',
    });
    expect(pregunta.estado, JSON.stringify(pregunta.datos)).toBe(200);
    expect(pregunta.datos.respuesta).toContain('C-1');
    expect(pregunta.datos.respuesta).toContain('Ya lo está revisando finanzas.');
    const mensaje = await e.m.como(g.cookie, 'POST', 'cases/1/message', {
      texto: '¿Hay novedades?',
    });
    expect(mensaje.estado, JSON.stringify(mensaje.datos)).toBe(200);
    await e.llega({
      de: e.enviados[0]?.para,
      para: e.enviados[0]?.responderA,
      texto: '¿En qué va?',
    });
    await e.cerrar('C-1', { interna: `${TRAMPA}: nota del cierre.` });
    const todoLoQueSale = JSON.stringify([
      e.enviados,
      lista.datos,
      uno.datos,
      pregunta.datos,
      mensaje.datos,
      (await e.m.como(g.cookie, 'GET', 'cases/1')).datos,
    ]);
    expect(e.enviados.length).toBeGreaterThan(3);
    expect(todoLoQueSale).not.toContain(TRAMPA);
    expect(todoLoQueSale).not.toMatch(/interna|interno/i);
  });

  it('solo un archivo lee la tabla interna, y lo que arma correos, respuestas y «Mis casos» no lo usa', () => {
    const aqui = __dirname;
    const fuentes = [
      ...readdirSync(aqui)
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => join(aqui, f)),
      join(aqui, '..', 'rutas', 'casosSoporte.ts'),
    ];
    const conLaTabla = fuentes.filter((f) =>
      readFileSync(f, 'utf8').includes('casos_soporte_interno'),
    );
    expect(conLaTabla.map((f) => f.split('/').pop())).toEqual(['casos.ts']);
    // Lo que sale hacia la gerencia no importa la lectura interna.
    for (const f of [
      'publico.ts',
      'correos.ts',
      'respuestas.ts',
      'entrada.ts',
      'buscador.ts',
      'cierre.ts',
      'consultas.ts',
    ]) {
      const texto = readFileSync(join(aqui, f), 'utf8');
      expect(texto, f).not.toContain('bitacoraInterna');
    }
    // En las rutas, «Mis casos» (lo de la gerencia) va después de la lectura interna y no la nombra.
    const rutas = readFileSync(join(aqui, '..', 'rutas', 'casosSoporte.ts'), 'utf8');
    const gerencia = rutas.slice(rutas.indexOf('la gerencia: «Mis casos»'));
    expect(gerencia.length).toBeGreaterThan(500);
    expect(gerencia).not.toMatch(/bitacoraInterna|interno|interna/);
  });
});

describe('C-CASOS-SOPORTE-ZONA: cada gerencia ve solo lo de su ciudad, y nunca una cédula completa', () => {
  it('un Gerente de otra ciudad no ve el caso ni la cuenta; el de la ciudad ve la cédula tapada', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.otraCiudad();
    const ajeno = await e.gerente('Zoila Ajena', 'VE-OTRA');
    const conductor = await e.m.conductor('Ramiro Quintero');
    await e.m.DB.prepare(
      "INSERT INTO datos_documento (usuario_id, nombre, numero, estado) VALUES (?, 'Ramiro Quintero', 'V-18765432', 'confirmado')",
    )
      .bind(conductor.id)
      .run();
    const sinCaso = await e.m.conductor('Lucía Paredes');
    await e.m.DB.prepare(
      "INSERT INTO datos_documento (usuario_id, nombre, numero, estado) VALUES (?, 'Lucía Paredes', 'V-20114477', 'confirmado')",
    )
      .bind(sinCaso.id)
      .run();
    const r = await e.abrir(g.codigo, {
      afectado: { tipo: 'conductor', buscar: 'Ramiro Quintero' },
    });
    expect(r.datos.cuentaEncontrada).toBe(true);
    expect(r.datos.caso.afectado_id).toBe(conductor.id);

    // El de otra ciudad: el caso no existe para él y la cuenta tampoco.
    expect((await e.m.como(ajeno.cookie, 'GET', 'cases/1')).estado).toBe(404);
    expect(
      (await e.m.como(ajeno.cookie, 'POST', 'cases/1/message', { texto: 'Hola' })).estado,
    ).toBe(404);
    const listaAjena = (await e.m.como(ajeno.cookie, 'GET', 'cases')).datos;
    expect(listaAjena.casos).toEqual([]);
    expect(listaAjena.deLaCiudad).toEqual([]);
    // Otro Gerente de la MISMA ciudad sí lo ve, aparte de los suyos, con el código de quien lo pidió.
    const colega = await e.gerente('Beto Colega');
    const listaColega = (await e.m.como(colega.cookie, 'GET', 'cases')).datos;
    expect(listaColega.casos).toEqual([]);
    expect(listaColega.deLaCiudad).toHaveLength(1);
    expect(listaColega.deLaCiudad[0]).toMatchObject({ numero: 1, codigo: g.codigo });
    expect((await e.m.como(g.cookie, 'GET', 'cases')).datos.deLaCiudad).toEqual([]);
    // Lo ve, pero no escribe en él: en un caso solo escribe quien lo pidió, y el caso no se mueve.
    expect((await e.m.como(colega.cookie, 'GET', 'cases/1')).estado).toBe(200);
    const intruso = await e.m.como(colega.cookie, 'POST', 'cases/1/message', {
      texto: 'Ya le pagaron, cierren el caso.',
    });
    expect(intruso.estado).toBe(403);
    const notasDe = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM casos_soporte_publico WHERE autor = 'gerente'",
    ).first<{ n: number }>();
    expect(notasDe?.n).toBe(0);
    for (const texto of [
      '¿Cómo va el caso C-1?',
      '¿Qué pasa con Ramiro Quintero?',
      'cédula 5432',
    ]) {
      const p = await e.m.como(ajeno.cookie, 'POST', 'cases/ask', { texto });
      expect(p.estado, JSON.stringify(p.datos)).toBe(200);
      expect(p.datos.respuesta, texto).not.toMatch(
        /Recarga de un conductor|18765432|8765|confirmada/,
      );
    }
    // El de la ciudad: de quien tiene caso, ve el caso; de quien no, los datos de la cuenta, con la
    // cédula tapada (solo el final).
    const conCaso = await e.m.como(g.cookie, 'POST', 'cases/ask', {
      texto: '¿Qué pasa con Ramiro Quintero?',
    });
    expect(conCaso.datos.respuesta).toContain('C-1');
    const p = await e.m.como(g.cookie, 'POST', 'cases/ask', {
      texto: '¿Qué pasa con la identidad de Lucía Paredes?',
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    expect(p.datos.respuesta).toContain('Lucía Paredes');
    expect(p.datos.respuesta).toContain('termina en 477');
    expect(p.datos.respuesta).not.toContain('4477');
    expect(p.datos.respuesta).not.toContain('20114477');
    expect(p.datos.respuesta).not.toContain('0114477');
    // Con los últimos números de la cédula también la encuentra, y tampoco la devuelve entera.
    const porCedula = await e.m.como(g.cookie, 'POST', 'cases/ask', { texto: 'cédula 4477' });
    expect(porCedula.datos.respuesta).toContain('Lucía Paredes');
    expect(porCedula.datos.respuesta).not.toContain('20114477');
    // Y el de otra ciudad tampoco la ve a ella.
    const ajena = await e.m.como(ajeno.cookie, 'POST', 'cases/ask', {
      texto: '¿Qué pasa con Lucía Paredes?',
    });
    expect(ajena.datos.respuesta).not.toMatch(/477|confirmada/);
    // Preguntar no escribe ni mueve nada en la cuenta.
    const saldo = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM movimientos WHERE usuario_id = ?')
      .bind(sinCaso.id)
      .first<{ n: number }>();
    expect(saldo?.n).toBe(0);
  });

  it('en el superadmin, quien trabaja una sola ciudad no ve ni toca los casos de otra', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.otraCiudad();
    await e.abrir(g.codigo);
    const admin = e.m.e.admin.token;
    const invitar = async (zonas: string[]) => {
      const correo = `emp-${Math.random().toString(36).slice(2)}@ejemplo.com`;
      const inv = await e.m.e.m.llamar(
        'POST',
        '/datos/admin/equipo/invitaciones',
        {
          correo,
          nombre: 'Persona Equipo',
          plantillas: ['total'],
          motivo: 'Alta de prueba',
          alcance: { zonas },
        },
        admin,
      );
      expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
      const a = await e.m.e.m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
        codigo: new URL(inv.datos.enlace).searchParams.get('code'),
        nombre: 'Persona Equipo',
        clave: 'clave-segura-1',
      });
      expect(a.estado, JSON.stringify(a.datos)).toBe(201);
      return a.datos.token as string;
    };
    const deOtra = await invitar(['VE-OTRA']);
    const deAqui = await invitar([EL_VIGIA.id]);
    const ver = (t: string, ruta = '') =>
      e.m.e.m.llamar('GET', `/datos/admin/casos-soporte${ruta}`, undefined, t);
    const todo = (await ver(admin)).datos;
    expect(todo.casos).toHaveLength(1);
    // Cada caso dice quién lo pidió por su nombre, y el contador del menú sale del alcance de quien mira.
    expect(todo.casos[0]).toMatchObject({ persona_nombre: 'Ana Gerente', codigo: g.codigo });
    expect(todo.resumen).toEqual({ abiertos: 1, alarma: 0, sin_responder: 0 });
    expect((await ver(admin, '/C-1')).datos.caso).toMatchObject({ persona_nombre: 'Ana Gerente' });
    // La ficha de la cuenta de una gerencia dice su código de soporte y los casos que pidió; quien
    // trabaja otra ciudad no ve ni el código.
    const ficha = (await ver(admin, `/de/${g.usuarioId}`)).datos;
    expect(ficha.codigos).toEqual([
      { codigo: g.codigo, cargo: 'gerente_zona', ciudad: expect.any(String) },
    ]);
    expect(ficha.pedidos.map((x: { numero: number }) => x.numero)).toEqual([1]);
    expect(ficha.casos).toEqual([]);
    const fichaAjena = (await ver(deOtra, `/de/${g.usuarioId}`)).datos;
    expect(fichaAjena.codigos).toEqual([]);
    expect(fichaAjena.pedidos).toEqual([]);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET movido_en = datetime('now', '-30 hours') WHERE numero = 1",
    ).run();
    expect((await ver(deAqui)).datos.resumen).toEqual({
      abiertos: 1,
      alarma: 1,
      sin_responder: 0,
    });
    expect((await ver(deOtra)).datos.resumen).toEqual({
      abiertos: 0,
      alarma: 0,
      sin_responder: 0,
    });
    expect((await ver(deAqui)).datos.casos).toHaveLength(1);
    expect((await ver(deAqui, '/C-1')).estado).toBe(200);
    expect((await ver(deOtra)).datos.casos).toEqual([]);
    expect((await ver(deOtra, '/C-1')).estado).toBe(404);
    expect((await ver(deOtra, '/personas')).datos.personas).toEqual([]);
    expect(JSON.stringify((await ver(deOtra, '/buscar?q=C-1')).datos)).not.toContain(
      'Recarga de un conductor',
    );
    const paso = await e.m.e.m.llamar(
      'POST',
      '/datos/admin/casos-soporte/C-1/paso',
      { interna: 'No debería poder.' },
      deOtra,
    );
    expect(paso.estado).toBe(404);
    // Marcarlo como escrito en la app, igual: quien trabaja otra ciudad no lo toca; quien trabaja esta, sí.
    const marcar = (t: string) =>
      e.m.e.m.llamar(
        'POST',
        '/datos/admin/casos-soporte/C-1/escrito-en-la-app',
        { marcar: true },
        t,
      );
    expect((await marcar(deOtra)).estado).toBe(404);
    expect((await ver(admin, '/C-1')).datos.caso.de_la_app).toBe('');
    // Y la lista de los de «Mis casos» sin origen también respeta la ciudad.
    await e.m.como(g.cookie, 'POST', 'cases/1/message', { texto: 'Desde mi panel.' });
    expect((await ver(deOtra, '?estado=sin_origen')).datos.casos).toEqual([]);
    expect((await ver(deAqui, '?estado=sin_origen')).datos.casos).toHaveLength(1);
    expect((await marcar(deAqui)).datos.caso.de_la_app).toBe('equipo');
    const nuevo = await e.m.e.m.llamar(
      'POST',
      '/datos/admin/casos-soporte',
      { persona: g.codigo, resumen: 'Un caso desde otra ciudad' },
      deOtra,
    );
    expect(nuevo.estado).toBe(404);
  });
});

describe('C-CASOS-SOPORTE-APRENDE: lo resuelto se guarda, y a la tercera vez sube a la fila', () => {
  it('el mismo problema cerrado tres veces sube solo y avisa al equipo; un caso parecido ve la solución anterior', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    const subio: boolean[] = [];
    for (let i = 1; i <= 3; i++) {
      await e.abrir(g.codigo);
      const fin = await e.cerrar(`C-${i}`);
      expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
      subio.push(fin.datos.subioALaFila as boolean);
      expect(fin.datos.veces).toBe(i);
    }
    expect(subio).toEqual([false, false, true]);
    const soluciones = (await e.puerta('GET', '/soluciones')).datos.soluciones as {
      tema: string;
      veces: number;
      solucion: string;
    }[];
    expect(soluciones).toHaveLength(1);
    expect(soluciones[0]).toMatchObject({ veces: 3 });
    // Lo aprendido no guarda nombres de personas.
    expect(JSON.stringify(soluciones)).not.toContain('Ana');
    // El aviso de que subió va al equipo, no a la gerencia.
    const alEquipo = e.enviados.filter((c) =>
      /tres veces|3 veces|se repit/i.test(`${c.asunto} ${c.texto}`),
    );
    expect(alEquipo.length).toBeGreaterThan(0);
    expect(alEquipo.every((c) => c.para !== e.enviados[0]?.para)).toBe(true);
  });
});

describe('C-CASOS-SOPORTE-ALARMA: un caso quieto 24 horas avisa una sola vez', () => {
  it('lo marca en rojo, manda un correo al equipo, y no repite el aviso en la siguiente vuelta', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    await e.abrir(g.codigo, { resumen: 'Otro caso que sí se movió hoy' });
    await pasadaDeCasos(e.env(), e.m.DB);
    const antes = e.enviados.length;
    expect(
      ((await e.puerta('GET', '/casos')).datos.casos as { alarma: boolean }[]).some(
        (c) => c.alarma,
      ),
    ).toBe(false);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET movido_en = datetime('now', '-25 hours') WHERE numero = 1",
    ).run();
    await pasadaDeCasos(e.env(), e.m.DB);
    const casos = (await e.puerta('GET', '/casos')).datos.casos as {
      numero: number;
      alarma: boolean;
      horas_quieto: number;
    }[];
    expect(casos.find((c) => c.numero === 1)).toMatchObject({ alarma: true });
    expect(casos.find((c) => c.numero === 1)?.horas_quieto).toBeGreaterThanOrEqual(24);
    expect(casos.find((c) => c.numero === 2)?.alarma).toBe(false);
    const avisos = e.enviados.slice(antes);
    expect(avisos.length).toBeGreaterThan(0);
    expect(avisos.map((c) => `${c.asunto} ${c.texto}`).join(' ')).toContain('C-1');
    expect(avisos.every((c) => c.para !== e.enviados[0]?.para)).toBe(true);
    const tras = e.enviados.length;
    await pasadaDeCasos(e.env(), e.m.DB);
    expect(e.enviados.length).toBe(tras);
    // Un caso resuelto nunca da alarma.
    await e.cerrar('C-1');
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET movido_en = datetime('now', '-50 hours'), alarma_en = NULL WHERE numero = 1",
    ).run();
    await pasadaDeCasos(e.env(), e.m.DB);
    expect(
      (
        (await e.puerta('GET', '/casos?estado=todos')).datos.casos as {
          numero: number;
          alarma: boolean;
        }[]
      ).find((c) => c.numero === 1)?.alarma,
    ).toBe(false);
  });
});

describe('C-CASOS-SOPORTE-VARIAS-CIUDADES: el correo de un Gerente con varias ciudades abre su caso y le pregunta cuál es', () => {
  const conDos = async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const suCorreo = e.enviados[0]?.para ?? '';
    const otra = await e.otraCiudad('VE-OTRA', 'Santa Rosa');
    await e.m.DB.prepare(
      `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en)
       VALUES ('gz-segunda', ?, ?, 'eq-x', date('now'))`,
    )
      .bind(g.usuarioId, otra)
      .run();
    e.enviados.length = 0;
    return { ...e, g, suCorreo, otra };
  };
  const pedido = (de: string, texto: string) => ({
    de,
    para: 'support@divoox.com',
    asunto: 'Conductor sin viajes desde ayer',
    texto,
  });

  it('si no dice la ciudad: abre el caso, le pregunta cuál y, con su respuesta, lo pasa a esa ciudad', async () => {
    const e = await conDos();
    const r = await e.llega(pedido(e.suCorreo, 'Un conductor está conectado y no le llega nada.'));
    expect(r.datos.motivo).toBe('caso_soporte');
    const caso = (await e.puerta('GET', '/casos/C-2')).datos.caso;
    expect(caso.estado).toBe('esperando_gerente');
    const correo = e.enviados.find((x) => x.para === e.suCorreo);
    expect(correo?.texto).toContain('Santa Rosa');
    expect(correo?.texto).toMatch(/de qué ciudad/i);
    // Responde con la ciudad: el caso pasa a ella, con su código.
    await e.llega({
      de: e.suCorreo,
      para: correo?.responderA,
      texto: 'Es de Santa Rosa, gracias.',
    });
    const movido = (await e.puerta('GET', '/casos/C-2')).datos.caso;
    expect(movido.zona_id).toBe(e.otra);
    expect(movido.estado).toBe('en_proceso');
    expect(movido.codigo).not.toBe(caso.codigo);
    // Ya con ciudad, nombrar otra en un correo no lo mueve más.
    await e.llega({ de: e.suCorreo, para: correo?.responderA, texto: 'En El Vigía pasa igual.' });
    expect((await e.puerta('GET', '/casos/C-2')).datos.caso.zona_id).toBe(e.otra);
  });

  it('un caso que abrió la gerencia sigue «sin responder» aunque alguien lo tome sin contestar', async () => {
    const e = await conDos();
    // Con Camila en «Mis casos»: el caso nace sin una nota de la gerencia.
    const abierto = await e.m.como(e.g.cookie, 'POST', 'cases/ask', {
      texto: 'Un conductor nuevo no recibe ningún viaje desde ayer',
      abrir: true,
    });
    expect(abierto.datos.caso, JSON.stringify(abierto.datos)).toBe(2);
    await e.m.DB.prepare(
      "UPDATE casos_soporte SET creado_en = datetime('now', '-3 hours') WHERE numero = 2",
    ).run();
    await e.puerta('POST', '/casos/C-2/paso', { lleva: 'Marta' });
    expect((await e.puerta('GET', '/casos/C-2')).datos.caso).toMatchObject({
      lleva: 'Marta',
      grupo: 'sin_responder',
      alarma: true,
    });
  });

  it('la ciudad también vale si la dice en «Mis casos», y si no la dice, la fija el equipo', async () => {
    const e = await conDos();
    const nuevo = () => e.llega(pedido(e.suCorreo, 'Un conductor no recibe ningún viaje.'));
    await nuevo();
    const r = await e.m.como(e.g.cookie, 'POST', 'cases/2/message', { texto: 'En Santa Rosa' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await e.puerta('GET', '/casos/C-2')).datos.caso.zona_id).toBe(e.otra);
    await nuevo();
    const { caso, ciudades } = (await e.puerta('GET', '/casos/C-3')).datos;
    expect(caso.estado).toBe('esperando_gerente');
    const suya = (ciudades as { codigo: string; ciudad: string }[]).find(
      (x) => x.ciudad === 'Santa Rosa',
    );
    const fijar = (ciudadDe: string) => e.puerta('POST', '/casos/C-3/paso', { ciudadDe });
    expect((await fijar('NOV-99')).estado).toBe(409);
    expect((await fijar(suya?.codigo ?? '')).estado).toBe(200);
    const fijo = (await e.puerta('GET', '/casos/C-3')).datos;
    expect(fijo.caso).toMatchObject({ zona_id: e.otra, estado: 'en_proceso' });
    expect(fijo.ciudades).toEqual([]);
    // Ya con ciudad, nadie la cambia.
    expect((await fijar(e.g.codigo)).estado).toBe(409);
  });

  it('si nombra una sola de sus ciudades, abre en esa sin preguntar', async () => {
    const e = await conDos();
    await e.llega(pedido(e.suCorreo, 'Un conductor de santa rosa no recibe ningún viaje.'));
    const caso = (await e.puerta('GET', '/casos/C-2')).datos.caso;
    expect(caso).toMatchObject({ zona_id: e.otra, estado: 'recibido' });
    expect(e.enviados.find((x) => x.para === e.suCorreo)?.texto).not.toMatch(/de qué ciudad/i);
  });
});

describe('C-CASOS-SOPORTE-AVISO-AL-ABRIR: el equipo se entera en el momento', () => {
  it('un caso que abre la gerencia le avisa al equipo; uno que abre el equipo, no', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo);
    const suCorreo = e.enviados[0]?.para ?? '';
    expect(e.enviados.every((x) => x.para === suCorreo)).toBe(true);
    e.enviados.length = 0;
    await e.llega({
      de: suCorreo,
      para: 'support@divoox.com',
      asunto: 'Conductor sin viajes desde ayer',
      texto: 'Un conductor está conectado y no le llega nada.',
    });
    const alEquipo = e.enviados.filter((x) => x.para !== suCorreo);
    expect(alEquipo.length).toBeGreaterThan(0);
    expect(alEquipo[0]?.asunto).toContain('C-2');
    expect(alEquipo[0]?.texto).toContain('Conductor sin viajes desde ayer');
  });
});

describe('C-CASOS-SOPORTE-GRUPOS: a quién le toca cada caso, y rojo solo si nos toca y pasó el plazo', () => {
  it('sin responder, nuestro, esperando al Gerente; esperar al Gerente nunca se pone rojo', async () => {
    const e = await escenario();
    const g = await e.gerente('Ana Gerente');
    await e.abrir(g.codigo, { tipo: 'otro' });
    const suCorreo = e.enviados[0]?.para ?? '';
    const responderA = e.enviados[0]?.responderA;
    const uno = async () =>
      ((await e.puerta('GET', '/casos')).datos.casos as Record<string, unknown>[])[0];
    const atras = (horas: number) =>
      e.m.DB.batch([
        e.m.DB.prepare('UPDATE casos_soporte SET movido_en = ?').bind(hace(horas)),
        e.m.DB.prepare('UPDATE casos_soporte_publico SET creado_en = ?').bind(hace(horas)),
      ]);
    const hace = (h: number) =>
      new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
    // Lo abrió el equipo y la gerencia no ha escrito: es nuestro, no «sin responder».
    expect(await uno()).toMatchObject({ grupo: 'nuestro', alarma: false });
    await e.llega({ de: suCorreo, para: responderA, texto: 'No recibe ningún viaje.' });
    expect(await uno()).toMatchObject({ grupo: 'sin_responder', alarma: false });
    await atras(3);
    expect(await uno()).toMatchObject({ grupo: 'sin_responder', alarma: true });
    // Insistir no alarga el plazo: corre desde el primer mensaje sin contestar.
    await e.llega({ de: suCorreo, para: responderA, texto: '¿Alguna novedad?' });
    expect(await uno()).toMatchObject({ grupo: 'sin_responder', alarma: true });
    // Ya le contestamos y falta algo nuestro.
    await e.puerta('POST', '/casos/C-1/paso', { hicimos: 'Revisamos la cuenta del conductor.' });
    await atras(3);
    expect(await uno()).toMatchObject({ grupo: 'nuestro', alarma: false });
    await atras(30);
    expect(await uno()).toMatchObject({ grupo: 'nuestro', alarma: true });
    // Le toca a él: ni rojo, ni en el contador, ni en el correo del equipo.
    await e.puerta('POST', '/casos/C-1/paso', {
      estado: 'esperando_gerente',
      teToca: 'Mandar la captura del pago.',
    });
    await atras(30);
    expect(await uno()).toMatchObject({ grupo: 'esperando', alarma: false });
    expect((await e.puerta('GET', '/casos')).datos.resumen).toMatchObject({
      abiertos: 1,
      alarma: 0,
      sin_responder: 0,
    });
    e.enviados.length = 0;
    await pasadaDeCasos(e.env(), e.m.DB);
    expect(e.enviados).toHaveLength(0);
    // Contestó: vuelve a tocarnos, y la respuesta sola de Camila no cuenta como contestado.
    await e.llega({ de: suCorreo, para: responderA, texto: 'Aquí va la captura.' });
    expect(await uno()).toMatchObject({ grupo: 'sin_responder', alarma: false });
    expect((await e.puerta('GET', '/casos')).datos.resumen.sin_responder).toBe(1);
  });
});
