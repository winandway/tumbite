import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ESTIMADO_CANDIDATO,
  OPCIONES_PERFIL,
  PLANTILLAS_ESCRIBIRLE,
  encabezadoCandidato,
  presentacionDivoox,
  prioridadCandidato,
  textoPlantillaEscribirle,
  textosPerfilCandidato,
} from '@tumbite/compartido';
import type { Env } from './env';
import { usarTransporteCorreo } from './correo';
import { correoCandidato } from './candidatoCapital';
import { claveHiloCandidato, recibirWhatsappCandidato } from './candidatoMensajes';
import { recibirCorreo } from './camila/correoEntrante';
import { guardarEstadoPlantilla } from './whatsappFalta';
import { AVISO, plantillaAviso } from './whatsappPlantillasAvisos';
import { avisosSuperadmin } from './campana';
import { mundo } from './pruebas/ayuda';

/**
 * C-CANDIDATO-CAPITAL v2 y C-CANDIDATO-ESCRIBIRLE (16 dic 2026, diseño aprobado por Richard por
 * Gerencia; todos los países). El candidato a Gerente de Zona responde el perfil de emprendedor de la
 * página «antes y después» (sin preguntarle cuánto dinero tiene ni de dónde sale), el sistema le pone
 * una marca de prioridad que solo ve el equipo, la fila va por prioridad y luego por quien más espera,
 * le llegan sus correos una sola vez, y el equipo le escribe desde su ficha por el WhatsApp oficial o
 * el correo de Divoox, con su respuesta de vuelta en la ficha (no en Camila) y en la campana.
 */
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@empresa-real.co',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};
const PLAN =
  'Arranco con los grupos de conductores que ya conozco y con diez comercios de mi zona. El primer mes hago publicidad en redes y en la calle, con uniformes para el equipo, y un evento de lanzamiento en la plaza con los restaurantes aliados para que la ciudad nos conozca.';
const PERFIL = {
  cargo: 'dueno_empleados',
  aCargo: '11_50',
  anios: 'mas_3',
  estimado: '25000',
  publicidad: 'ambas',
  publicidadMes: '300_1000',
  conductores: '20_100',
  comercios: '10_30',
  lineas: 'conozco',
  empresa: 'si',
  local: 'si',
  instagram: '@repuestos.andrea',
  lanzar: 'este_mes',
  plan: PLAN,
  aceptaCapital: true,
};
const WEB = {
  nombre: 'Andrea Rojas',
  documento: 'V-12345678',
  celular: '+58 412 000 0000',
  correo: 'andrea@negocio-real.co',
  pais: 'Venezuela',
  zona: 'Maracaibo',
  horas: '5-6',
  horario: 'tarde',
  acepta: true,
  idioma: 'es',
  ...PERFIL,
};
const APP_VIEJA = {
  nombre: 'Luisa Méndez',
  celular: '+58 412 000 0001',
  correo: 'luisa@negocio-real.co',
  pais: 'Venezuela',
  zona: 'Ciudad Ojeda',
  areas: ['ventas'],
  conoceConductores: 'no',
  conoceDetalle: '',
  horas: '3-4',
  inversion: '100_500',
  porque: 'Quiero traer Divoox a mi ciudad y armar el equipo.',
  horario: 'tarde',
  idioma: 'es',
};
const APP_NUEVA = {
  nombre: 'Luisa Méndez',
  celular: '+58 412 000 0002',
  correo: 'luisa2@negocio-real.co',
  pais: 'Venezuela',
  zona: 'Ciudad Ojeda',
  horas: '3-4',
  horario: 'tarde',
  idioma: 'es',
  ...PERFIL,
};

type Enviado = {
  to: { address: string }[];
  subject: string;
  text: string;
  html?: string;
  reply_to?: { address: string };
};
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
const a = (xs: Enviado[], correo: string) =>
  xs.filter((x) => x.to.some((t) => t.address === correo));

describe('candidato a Gerente de Zona: perfil, prioridad y correos (C-CANDIDATO-CAPITAL)', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('los textos son los aprobados: sin monto fijo, sin preguntar su dinero, sin «gratis»', () => {
    for (const idioma of ['es', 'en'] as const) {
      const todo = [
        ...encabezadoCandidato('Maracaibo', idioma),
        ...Object.values(textosPerfilCandidato(idioma)).filter((v) => typeof v === 'string'),
        ...Object.values(OPCIONES_PERFIL).flatMap((o) => Object.values(o).map((p) => p[idioma])),
        ...(['recibida', 'entrevista', 'descartada'] as const).flatMap((t) =>
          Object.values(correoCandidato(t, 'Andrea Rojas', 'Maracaibo', idioma)),
        ),
        ...PLANTILLAS_ESCRIBIRLE.map((p) =>
          textoPlantillaEscribirle(p, 'Andrea', 'Maracaibo', idioma),
        ),
      ].join('\n');
      expect(todo).not.toMatch(/gratis|free|franquicia|franchis|no calificas|not qualif/i);
      expect(todo).not.toMatch(/(pagar|paga|pay) (a|to) Divoox|cuota de entrada|entry fee/i);
      // Lo que se quitó: no se le pregunta cuánto capital tiene, de dónde sale ni si lo puede mostrar.
      expect(todo).not.toMatch(/con cuánto capital cuentas|de dónde sale|podrías mostrarlo/i);
      expect(todo).not.toMatch(/how much capital do you have|where does it come from/i);
      expect(todo).not.toMatch(/estudios|education/i);
      // C-STARTUP-DONDE-HACE-FALTA: se presenta como startup de EE. UU. en pleno lanzamiento, con
      // orgullo; nunca «beta», «estamos empezando» ni capital semilla.
      expect(todo).not.toMatch(/\bbeta\b|estamos empezando|capital semilla|seed/i);
      for (const t of ['recibida', 'entrevista'] as const)
        expect(correoCandidato(t, 'Andrea Rojas', 'Maracaibo', idioma).texto).toContain(
          presentacionDivoox(idioma),
        );
      expect(encabezadoCandidato('Maracaibo', idioma)[0]).toContain(presentacionDivoox(idioma));
    }
    const [uno, dos] = encabezadoCandidato('Maracaibo', 'es');
    expect(uno).toContain('Buscamos al Gerente de Zona de Maracaibo');
    expect(dos).toBe(
      'El Gerente de Zona lanza Divoox en su ciudad con su propio capital: uniformes y chaquetas para su equipo, publicidad en redes y en la calle, eventos y su punto de atención. El capital depende del tamaño de la ciudad: en una ciudad grande es mayor y en una pequeña es menor. El monto exacto sale de un estudio que hacemos juntos antes de arrancar.',
    );
    expect(dos).not.toMatch(/\d/);
    expect(textosPerfilCandidato('es').estimado).toBe(
      '¿Con cuánto crees que se hace el lanzamiento de una app de reparto en tu ciudad?',
    );
    expect(ESTIMADO_CANDIDATO.map((v) => OPCIONES_PERFIL.estimado[v]?.es)).toEqual([
      '5.000 USD',
      '8.000 USD',
      '12.000 USD',
      '18.000 USD',
      '20.000 USD',
      '25.000 USD',
      '30.000 USD',
      '40.000 USD',
      '50.000 USD',
      '60.000 USD o más',
    ]);
    expect(OPCIONES_PERFIL.estimado['60000']?.en).toBe('US$60,000 or more');
    expect(textoPlantillaEscribirle('gerente_ciudad', 'Andrea Rojas', 'Maracaibo', 'es')).toContain(
      'En Maracaibo ya hay una persona preparando el lanzamiento. ¿Te interesaría sumarte a su equipo, o prefieres lanzarlo por tu cuenta?',
    );
  });

  it('la marca de prioridad pesa experiencia, publicidad, red, estimado, plan y el monto', () => {
    const base = { ...PERFIL } as Parameters<typeof prioridadCandidato>[0] & object;
    const fuerte = prioridadCandidato(base);
    const debil = prioridadCandidato({
      ...base,
      cargo: 'conductor_apps',
      aCargo: 'ninguna',
      anios: 'menos_1',
      publicidad: 'nunca',
      publicidadMes: '',
      conductores: 'menos_20',
      comercios: 'ninguno',
      lineas: 'no',
      estimado: '5000',
      plan: 'x'.repeat(200),
    });
    expect(fuerte).toBeGreaterThan(debil);
    expect(debil).toBeLessThan(30);
    expect(prioridadCandidato(base, 'si')).toBe(fuerte + 10);
    expect(prioridadCandidato(base, 'parte')).toBe(fuerte + 5);
    expect(prioridadCandidato(base, 'no')).toBe(fuerte);
    // Cada pieza suma por sí sola.
    expect(prioridadCandidato({ ...base, aCargo: 'ninguna' })).toBeLessThan(fuerte);
    expect(prioridadCandidato({ ...base, publicidad: 'nunca', publicidadMes: '' })).toBeLessThan(
      fuerte,
    );
    expect(prioridadCandidato({ ...base, conductores: 'menos_20' })).toBeLessThan(fuerte);
    expect(prioridadCandidato({ ...base, estimado: '5000' })).toBeLessThan(fuerte);
    expect(prioridadCandidato({ ...base, plan: PLAN.slice(0, 200) })).toBeLessThanOrEqual(fuerte);
    expect(prioridadCandidato(null)).toBe(0);
  });

  it('en la web todo el perfil es obligatorio: plan de 200 caracteres y la casilla marcada', async () => {
    buzon();
    const m = mundo(ENV);
    const malos: [Record<string, unknown>, string][] = [
      [{ cargo: undefined }, 'cargo'],
      [{ estimado: undefined }, 'estimado'],
      [{ estimado: '7000' }, 'estimado'],
      [{ publicidad: 'redes', publicidadMes: '' }, 'publicidadMes'],
      [{ conductores: undefined }, 'conductores'],
      [{ lineas: undefined }, 'lineas'],
      [{ empresa: undefined }, 'empresa'],
      [{ local: undefined }, 'local'],
      [{ lanzar: undefined }, 'lanzar'],
      [{ plan: 'Publicidad en redes.' }, 'plan'],
      [{ plan: 'x'.repeat(199) }, 'plan'],
      [{ aceptaCapital: false }, 'aceptaCapital'],
      [{ horario: undefined }, 'horario'],
    ];
    for (const [cambio, campo] of malos) {
      const r = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
        ...WEB,
        ...cambio,
      });
      expect(r.estado, campo).toBe(400);
      expect(r.datos.campo, campo).toBe(campo);
    }
    // Quien nunca pagó publicidad no tiene que decir cuánto invirtió. Instagram es opcional.
    const sinPubli = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...WEB,
      publicidad: 'nunca',
      publicidadMes: '',
      instagram: '',
    });
    expect(sinPubli.estado).toBe(201);
    const en = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...WEB,
      correo: 'otra@negocio-real.co',
      plan: 'short',
      idioma: 'en',
    });
    expect(en.datos.error).toBe('Tell us your plan in at least 200 characters.');
  });

  it('la ficha muestra el estimado, la prioridad y «cuenta con el monto» suma', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    expect((await m.llamar('POST', '/datos/publico/gerentes/postulaciones', WEB)).estado).toBe(201);
    const aJefe = a(enviados, 'jefe@empresa-real.co');
    expect(aJefe.at(-1)?.text).toContain(
      '¿Con cuánto crees que se hace el lanzamiento de una app de reparto en tu ciudad? 25.000 USD',
    );
    expect(aJefe.at(-1)?.text).toContain('En la entrevista: pregúntale si cuenta con ese monto');
    expect(aJefe.at(-1)?.text).toContain(PLAN);
    const admin = await m.cuenta('admin');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente',
      undefined,
      admin.token,
    );
    const p = lista.datos.postulaciones[0];
    const antes = prioridadCandidato({ ...PERFIL } as never);
    expect(p).toMatchObject({
      estimado: '25000',
      cuentaMonto: '',
      prioridad: antes,
      nivelPrioridad: 'alta',
      perfil: { cargo: 'dueno_empleados', plan: PLAN, instagram: '@repuestos.andrea' },
      // Las columnas de siempre se llenan con el perfil.
      comoConsigue: PLAN,
      conoceLineas: true,
      tieneLocal: true,
      redes: '@repuestos.andrea',
    });
    const r = await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${String(p.id)}`,
      { cuentaMonto: 'si' },
      admin.token,
    );
    expect(r.datos.postulacion).toMatchObject({ cuentaMonto: 'si', prioridad: antes + 10 });
    const bad = await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${String(p.id)}`,
      { cuentaMonto: 'quizas' },
      admin.token,
    );
    expect(bad.estado).toBe(400);
  });

  it('la app vieja sigue enviando sin perfil; la nueva lo manda entero', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const viejo = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      APP_VIEJA,
      cliente.token,
    );
    expect(viejo.estado).toBe(201);
    const aMedias = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      { ...APP_VIEJA, correo: 'otra@negocio-real.co', estimado: '12000' },
      cliente.token,
    );
    expect(aMedias.estado).toBe(400);
    const nuevaSinLoViejo = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      APP_NUEVA,
      cliente.token,
    );
    expect(nuevaSinLoViejo.estado).toBe(201);
    const aJefe = a(enviados, 'jefe@empresa-real.co');
    expect(aJefe[0]?.text).toContain('no lo trae');
    expect(aJefe.at(-1)?.text).toContain('Prioridad (la calcula el sistema');
    const admin = await m.cuenta('admin');
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${String(nuevaSinLoViejo.datos.id)}`,
      undefined,
      admin.token,
    );
    expect(ficha.datos.postulacion).toMatchObject({
      estimado: '25000',
      perfil: { lanzar: 'este_mes' },
    });
    const sinPerfil = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${String(viejo.datos.id)}`,
      undefined,
      admin.token,
    );
    expect(sinPerfil.datos.postulacion).toMatchObject({
      estimado: '',
      perfil: null,
      prioridad: 0,
      nivelPrioridad: 'sin_perfil',
    });
  });

  it('cada correo al candidato sale una sola vez y queda en su ficha', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const r = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', WEB);
    expect(r.estado).toBe(201);
    const llegada = a(enviados, 'andrea@negocio-real.co');
    expect(llegada).toHaveLength(1);
    expect(llegada[0]?.subject).toBe('Recibimos tu postulación como Gerente de Zona');
    const admin = await m.cuenta('admin');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente',
      undefined,
      admin.token,
    );
    const id = String(lista.datos.postulaciones[0].id);
    const poner = (estado: string) =>
      m.llamar('PUT', `/datos/admin/postulaciones-gerente/${id}`, { estado }, admin.token);
    await poner('entrevista');
    await poner('en_revision');
    await poner('entrevista');
    expect(
      a(enviados, 'andrea@negocio-real.co').filter((e) => e.subject.includes('Conversemos')),
    ).toHaveLength(1);
    const fin = await poner('rechazada');
    await poner('nueva');
    await poner('rechazada');
    const descartada = a(enviados, 'andrea@negocio-real.co').filter((e) =>
      e.subject.startsWith('Tu postulación para llevar Divoox'),
    );
    expect(descartada).toHaveLength(1);
    expect(descartada[0]?.text).not.toMatch(/no calificas/i);
    expect(
      (fin.datos.postulacion.correos as { tipo: string; resultado: string }[]).map(
        (c) => `${c.tipo}:${c.resultado}`,
      ),
    ).toEqual(['recibida:enviado', 'entrevista:enviado', 'descartada:enviado']);
  });

  it('arriba va la prioridad más alta; entre iguales, quien más espera; lo resuelto al final', async () => {
    buzon();
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const ids: string[] = [];
    const perfiles = [
      { aCargo: 'ninguna' }, // baja
      {}, // alta
      {}, // alta
      { aCargo: 'ninguna' }, // baja
    ];
    for (const [i, zona] of ['Maracaibo', 'Cabimas', 'Valencia', 'Maracay'].entries()) {
      await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
        ...WEB,
        ...perfiles[i],
        zona,
        correo: `persona${i}@negocio-real.co`,
      });
      const l = await m.llamar(
        'GET',
        `/datos/admin/postulaciones-gerente?zona=${zona}`,
        undefined,
        admin.token,
      );
      ids.push(String(l.datos.postulaciones[0].id));
    }
    for (const [i, id] of ids.entries())
      await m.DB.prepare(
        `UPDATE postulaciones_gerente SET creado_en = datetime('now', ?) WHERE id = ?`,
      )
        .bind(`-${10 - i} hours`, id)
        .run();
    const orden = async (q = '') =>
      (
        await m.llamar('GET', `/datos/admin/postulaciones-gerente${q}`, undefined, admin.token)
      ).datos.postulaciones.map((p: { id: string }) => p.id);
    expect(await orden()).toEqual([ids[1], ids[2], ids[0], ids[3]]);
    // «Cuenta con el monto» sube a la de prioridad baja que más espera por encima de una alta.
    await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${ids[3]}`,
      { cuentaMonto: 'si' },
      admin.token,
    );
    await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${ids[1]}`,
      { estado: 'rechazada' },
      admin.token,
    );
    const ahora = await orden();
    expect(ahora.at(-1)).toBe(ids[1]);
    expect(ahora.slice(0, 1)).toEqual([ids[2]]);
    expect(await orden('?orden=nuevo')).toEqual([ids[3], ids[2], ids[1], ids[0]]);
  });
});

// ─────────── «Escribirle» (C-CANDIDATO-ESCRIBIRLE) ───────────

const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: 'secreto-de-la-app-de-prueba',
  DEEPSEEK_API_KEY: undefined,
  WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
  GERENTE_SECRETO: 'secreto-de-gerente-de-prueba-'.repeat(2),
};
type SalidaMeta = { para: string; tipo: string; texto: string; plantilla: string };
function simularMeta() {
  const salidas: SalidaMeta[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        to: string;
        type: string;
        text?: { body: string };
        template?: { name: string };
      };
      salidas.push({
        para: b.to,
        tipo: b.type,
        texto: b.text?.body ?? '',
        plantilla: b.template?.name ?? '',
      });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.sale${salidas.length}` }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return salidas;
}

describe('«Escribirle» desde la ficha del candidato (C-CANDIDATO-ESCRIBIRLE)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    usarTransporteCorreo(null);
  });

  async function escenario() {
    const enviados = buzon();
    const salidas = simularMeta();
    const m = mundo({ ...ENV, ...META });
    await m.llamar('POST', '/datos/publico/gerentes/postulaciones', WEB);
    const admin = await m.cuenta('admin', 'Richard Equipo');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente',
      undefined,
      admin.token,
    );
    const id = String(lista.datos.postulaciones[0].id);
    const escribir = (canal: string, texto: string) =>
      m.llamar(
        'POST',
        `/datos/admin/postulaciones-gerente/${id}/mensajes`,
        { canal, texto },
        admin.token,
      );
    return { m, admin, id, escribir, enviados, salidas };
  }

  it('sin plantilla aprobada no sale nada por WhatsApp, pero queda en el hilo con el motivo', async () => {
    const { m, escribir, salidas } = await escenario();
    const r = await escribir('whatsapp', 'Hola, Andrea. Queremos conversar contigo.');
    expect(r.estado).toBe(201);
    expect(salidas).toHaveLength(0);
    expect(r.datos.mensaje).toMatchObject({
      canal: 'whatsapp',
      direccion: 'salida',
      resultado: 'fallo',
      motivo: 'plantilla_no_aprobada',
      autorNombre: 'Richard Equipo',
    });
    // Un envío que no salió no abre conversación: lo que escriba ese número sigue yendo a Camila.
    expect(await recibirWhatsappCandidato(m.DB, '+584120000000', 'Hola', 'wamid.x1')).toBe(false);
  });

  it('fuera de las 24 h sale con la plantilla oficial; su respuesta vuelve a la ficha y no a Camila', async () => {
    const { m, admin, id, escribir, salidas } = await escenario();
    const def = plantillaAviso(AVISO.candidatoGerente, 'es');
    await guardarEstadoPlantilla(m.DB, def.nombre, def.idioma, {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
    const r = await escribir('whatsapp', 'Hola, Andrea. Queremos conversar contigo.');
    expect(r.datos.mensaje.resultado).toBe('plantilla');
    expect(salidas).toEqual([
      expect.objectContaining({
        para: '584120000000',
        tipo: 'template',
        plantilla: 'divoox_candidato_gerente',
      }),
    ]);
    // El candidato responde por WhatsApp.
    const cuerpo = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                contacts: [{ profile: { name: 'Andrea' }, wa_id: '584120000000' }],
                messages: [
                  {
                    from: '584120000000',
                    id: 'wamid.respuesta1',
                    timestamp: '1764100000',
                    type: 'text',
                    text: { body: 'Sí, me interesa. Mañana en la tarde puedo.' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const { createHmac } = await import('node:crypto');
    const res = await m.crudo('/datos/whatsapp/aviso', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': `sha256=${createHmac('sha256', META.META_APP_SECRET).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
    expect(res.status).toBe(200);
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${id}`,
      undefined,
      admin.token,
    );
    expect(
      (ficha.datos.postulacion.mensajes as { direccion: string; texto: string }[]).map(
        (x) => `${x.direccion}:${x.texto}`,
      ),
    ).toEqual([
      'salida:Hola, Andrea. Queremos conversar contigo.',
      'entrada:Sí, me interesa. Mañana en la tarde puedo.',
    ]);
    expect(ficha.datos.postulacion.canales).toMatchObject({ ventanaAbierta: true });
    // Camila no lo atendió: no le contestó nada por WhatsApp.
    expect(salidas).toHaveLength(1);
    const camila = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM camila_mensajes WHERE canal = 'whatsapp' AND texto LIKE 'Sí, me interesa%'",
    ).first<{ n: number }>();
    expect(Number(camila?.n)).toBe(0);
    // La campana del superadmin avisa, y queda resuelto al volver a escribirle (dentro de la ventana:
    // sale como texto normal, firmado por la Gerencia, sin el número personal de nadie).
    const campana = await avisosSuperadmin(m.DB, null);
    expect(campana).toContainEqual(
      expect.objectContaining({ tipo: 'candidato', id, titulo: 'Andrea Rojas', resuelto: false }),
    );
    await m.DB.prepare(
      "UPDATE postulaciones_gerente_mensajes SET creado_en = datetime('now', '-1 minute') WHERE direccion = 'entrada'",
    ).run();
    const otra = await escribir('whatsapp', '¿Te llamo a las 3 de la tarde?');
    expect(otra.datos.mensaje.resultado).toBe('enviado');
    expect(salidas.at(-1)).toMatchObject({ tipo: 'text' });
    expect(salidas.at(-1)?.texto).toContain('Gerencia de Divoox');
    expect(await avisosSuperadmin(m.DB, null)).toContainEqual(
      expect.objectContaining({ tipo: 'candidato', id, resuelto: true }),
    );
  });

  it('por correo sale desde Divoox y su respuesta a la dirección de la ficha entra al hilo', async () => {
    const { m, admin, id, escribir, enviados } = await escenario();
    const r = await escribir('correo', 'Hola, Andrea. ¿Nos cuentas más de tu plan?');
    expect(r.datos.mensaje).toMatchObject({ canal: 'correo', resultado: 'enviado' });
    const salida = a(enviados, 'andrea@negocio-real.co').at(-1);
    expect(salida?.subject).toBe('Tu postulación como Gerente de Zona de Maracaibo');
    expect(salida?.text).toContain('Gerencia de Divoox');
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const clave = await claveHiloCandidato(env, id);
    const llega = await recibirCorreo(env, m.DB, {
      de: 'Andrea@Negocio-Real.co',
      nombre: 'Andrea Rojas',
      para: `support+g${clave}@divoox.com`,
      asunto: 'Re: Tu postulación',
      texto: 'Claro, les mando mi plan completo esta semana.',
      messageId: '<respuesta-1@negocio-real.co>',
    });
    expect(llega).toMatchObject({ atendido: true, motivo: 'candidato' });
    // Repetido (Cloudflare reintenta): no entra dos veces.
    await recibirCorreo(env, m.DB, {
      de: 'andrea@negocio-real.co',
      nombre: 'Andrea Rojas',
      para: `support+g${clave}@divoox.com`,
      asunto: 'Re: Tu postulación',
      texto: 'Claro, les mando mi plan completo esta semana.',
      messageId: '<respuesta-1@negocio-real.co>',
    });
    // Una clave inventada no entra a ninguna ficha.
    const falsa = await recibirCorreo(env, m.DB, {
      de: 'otro@negocio-real.co',
      nombre: 'Otro',
      para: 'support+g0123456789abcdef0123@divoox.com',
      asunto: 'Hola',
      texto: 'Quiero información.',
      messageId: '<otro-1@negocio-real.co>',
    });
    expect(falsa.motivo).not.toBe('candidato');
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${id}`,
      undefined,
      admin.token,
    );
    expect(
      (ficha.datos.postulacion.mensajes as { canal: string; direccion: string }[]).map(
        (x) => `${x.canal}:${x.direccion}`,
      ),
    ).toEqual(['correo:salida', 'correo:entrada']);
  });

  it('el correo de entrevista va ordenado (título, pasos, botón) y su respuesta vuelve a la ficha', async () => {
    const { m, admin, id, enviados } = await escenario();
    const r = await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${id}`,
      { estado: 'entrevista' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    const correo = a(enviados, 'andrea@negocio-real.co').at(-1);
    expect(correo?.subject).toBe('Conversemos sobre llevar Divoox a Maracaibo');
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    const clave = await claveHiloCandidato(env, id);
    expect(correo?.reply_to?.address).toBe(`support+g${clave}@divoox.com`);
    expect(correo?.html).toContain('Te invitamos a una entrevista');
    expect(correo?.html).toContain('Próximos pasos');
    expect(correo?.html).toContain(`mailto:support+g${clave}@divoox.com`);
    expect(correo?.html).toContain('Responder con mis horarios');
    expect(correo?.html).not.toMatch(/linear-gradient|border-left:\s*\d+px/);
    const llega = await recibirCorreo(env, m.DB, {
      de: 'andrea@negocio-real.co',
      nombre: 'Andrea Rojas',
      para: `support+g${clave}@divoox.com`,
      asunto: 'Re: Conversemos sobre llevar Divoox a Maracaibo',
      texto: 'Puedo el jueves a las 3 o el viernes a las 10. Mi WhatsApp es el mismo.',
      messageId: '<horarios-1@negocio-real.co>',
    });
    expect(llega).toMatchObject({ atendido: true, motivo: 'candidato' });
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${id}`,
      undefined,
      admin.token,
    );
    expect(
      (ficha.datos.postulacion.mensajes as { direccion: string; texto: string }[]).at(-1),
    ).toMatchObject({ direccion: 'entrada', texto: expect.stringContaining('jueves a las 3') });
  });

  it('si el correo de entrevista no sale, su fila del hilo queda en «fallo», nunca como enviada', async () => {
    const { m, admin, id } = await escenario();
    usarTransporteCorreo(async () => new Response('caído', { status: 500 }));
    await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${id}`,
      { estado: 'entrevista' },
      admin.token,
    );
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${id}`,
      undefined,
      admin.token,
    );
    const salida = (
      ficha.datos.postulacion.mensajes as { direccion: string; resultado: string }[]
    ).filter((x) => x.direccion === 'salida');
    expect(salida).toHaveLength(1);
    expect(salida[0]?.resultado).toBe('fallo');
  });

  it('el correo de recibido y el de descartado llevan su título y la firma ordenada', () => {
    for (const idioma of ['es', 'en'] as const) {
      const recibida = correoCandidato('recibida', 'Andrea Rojas', 'Maracaibo', idioma);
      const descartada = correoCandidato('descartada', 'Andrea Rojas', 'Maracaibo', idioma);
      expect(recibida.html).toContain(
        idioma === 'en' ? 'We received your application' : 'Recibimos tu postulación',
      );
      expect(descartada.html).toContain(
        idioma === 'en' ? 'About your application' : 'Sobre tu postulación',
      );
      // Sin dirección de la ficha no hay botón (no hay a dónde responder).
      expect(correoCandidato('entrevista', 'Andrea', 'Maracaibo', idioma).html).not.toContain(
        'mailto:',
      );
      for (const c of [recibida, descartada])
        expect(c.html).toContain(idioma === 'en' ? 'Divoox Management' : 'Gerencia de Divoox');
    }
  });

  it('solo el superadmin puede escribirle', async () => {
    const { m, id } = await escenario();
    const cliente = await m.cuenta('cliente');
    const r = await m.llamar(
      'POST',
      `/datos/admin/postulaciones-gerente/${id}/mensajes`,
      { canal: 'correo', texto: 'Hola' },
      cliente.token,
    );
    expect(r.estado).toBe(403);
  });
});
