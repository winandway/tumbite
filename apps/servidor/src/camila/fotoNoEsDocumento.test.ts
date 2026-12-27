import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { CELULAR, escenario } from '../pruebas/soporteCamila';
import type { Env } from '../env';
import { esCasoDeDinero } from './dinero';
import { detectarFallo } from './fallos';
import { cortesiaDe, estaMolesta, pideHumano } from './identidad';
import { TODAS_LAS_MARCAS, sinFingirQueVio, sinMarcas } from './marcasArchivo';
import { usarModeloCamila } from './modelo';
import { esSensible } from './problemas';
import { noPideNada } from './retomarCasos';

/**
 * C-CAMILA-FOTO-NO-ES-PAPEL (27 dic 2026, Gerencia) — todos los países. Por WhatsApp una foto queda en el hilo
 * como «(mandó una foto)». Esa nota la escribe el sistema, y una regla la leía como si la persona dijera
 * «mando una foto»: a quien mandaba la captura de su problema le salía «Ya tengo tus documentos» y ahí se
 * acababa la ayuda. Las conversaciones son reales, reescritas en palabras neutras.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

type E = Awaited<ReturnType<typeof escenario>>;
const PAPELES = /Ya tengo tus documentos|I already have your documents/;
const PIDE_PAPEL = /Mándame por aquí|Send me a photo of/;
let id = 0;
const archivo = (tipo: 'image' | 'video' | 'document' = 'image') => ({
  type: tipo,
  [tipo]: { id: `media-${++id}`, mime_type: tipo === 'image' ? 'image/jpeg' : 'application/pdf' },
});
const foto = (e: E, tipo?: 'image' | 'video' | 'document') => e.wa('', CELULAR, archivo(tipo));

/** Un conductor con todo aprobado (no le falta ningún papel) o al que le falta la cédula. */
async function conductor(o: { alDia?: boolean; extra?: Record<string, string> } = {}) {
  const e = await escenario(o.extra);
  const u = await e.cuenta('repartidor', 'Marina Ejemplo');
  if (o.alDia !== false)
    await e.m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado) VALUES (?1, 'aprobado') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado'",
    )
      .bind(u.id)
      .run();
  return { e, u };
}
const contesta = (texto: string) =>
  usarModeloCamila(async () => ({ partes: [{ text: texto }], entrada: 9, salida: 9 }));
const casos = async (e: E) =>
  (
    await e.m.DB.prepare('SELECT persona_id, resumen, estado FROM camila_casos').all<{
      persona_id: string;
      resumen: string;
      estado: string;
    }>()
  ).results;

describe('C-CAMILA-FOTO-NO-ES-PAPEL', () => {
  it.each([
    'No me han pagado tres viajes de ayer y no los veo en la app',
    'Estos viajes no me aparecen en la aplicación',
    'Hice la recarga y no se refleja',
    'My ride money doesn’t show up',
  ])(
    'ya contó «%s»: la foto se suma, no se lo vuelve a preguntar y no comenta la imagen',
    async (dicho) => {
      const { e } = await conductor();
      await e.wa(dicho);
      const antes = e.llamadas.length;
      await foto(e);
      const r = e.whatsapps.at(-1)!;
      expect(r).not.toMatch(PAPELES);
      expect(r).toMatch(/quedó junto a lo que me contaste|now with what you told me/);
      expect(r).not.toContain('?');
      expect(e.llamadas).toHaveLength(antes);
      const [caso, ...mas] = await casos(e);
      expect(mas).toHaveLength(0);
      expect(caso?.estado).toBe('abierto');
      expect(caso?.resumen).toContain(dicho.slice(0, 20));
    },
  );

  it('venía haciendo una pregunta, no contando un problema: pregunta en una línea y no abre caso', async () => {
    const { e } = await conductor();
    await e.wa('¿Cómo cambio mi dirección?');
    const antes = e.llamadas.length;
    await foto(e);
    expect(e.whatsapps.at(-1)!.match(/\?/g)).toHaveLength(1);
    expect(e.llamadas).toHaveLength(antes);
    expect(await casos(e)).toHaveLength(0);
  });

  it.each(['image', 'video', 'document'] as const)(
    'un archivo (%s) suelto, sin nada antes: dice que no lo puede abrir y pregunta en una línea',
    async (tipo) => {
      const { e } = await conductor();
      await foto(e, tipo);
      expect(e.whatsapps).toHaveLength(1);
      expect(e.whatsapps[0]).not.toMatch(PAPELES);
      expect(e.whatsapps[0]).toMatch(/no (la|lo) puedo abrir[\s\S]*¿/);
      expect(e.whatsapps[0]!.match(/\?/g)).toHaveLength(1);
      expect(e.llamadas).toHaveLength(0);
    },
  );

  it('en inglés vale lo mismo', async () => {
    const { e, u } = await conductor();
    await e.m.DB.prepare("UPDATE camila_personas SET idioma = 'en' WHERE usuario_id = ?")
      .bind(u.id)
      .run();
    await e.m.DB.prepare("UPDATE usuarios SET idioma = 'en' WHERE id = ?").bind(u.id).run();
    await foto(e);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).not.toMatch(PAPELES);
    expect(e.whatsapps[0]).toMatch(/can’t open it[\s\S]*\?/);
  });

  it('cuatro fotos seguidas: una sola respuesta', async () => {
    const { e } = await conductor({ extra: { CAMILA_RAFAGA_MS: '400' } });
    await Promise.all([foto(e), foto(e), foto(e), foto(e)]);
    expect(e.whatsapps).toHaveLength(1);
    expect(
      await e.m.DB.prepare('SELECT COUNT(*) AS n FROM soporte_medios_wa').first<number>('n'),
    ).toBe(4);
  });

  it('le falta la cédula y manda la foto sin hablar de otra cosa: el camino de documentos sigue igual', async () => {
    const { e } = await conductor({ alDia: false });
    await foto(e);
    expect(e.whatsapps.at(-1)).toMatch(PIDE_PAPEL);
  });

  it('le falta la cédula, manda la foto y enseguida cuenta el problema: una respuesta, y no le pide la cédula', async () => {
    const { e } = await conductor({ alDia: false, extra: { CAMILA_RAFAGA_MS: '600' } });
    const primera = foto(e);
    await new Promise((r) => setTimeout(r, 200));
    await Promise.all([primera, e.wa('La app no me abre el mapa')]);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).not.toMatch(PIDE_PAPEL);
  });

  it('le falta la cédula y venía hablando de ella: también', async () => {
    const { e } = await conductor({ alDia: false });
    await e.wa('Perdí mi cédula, ¿sirve la licencia?');
    await foto(e);
    expect(e.whatsapps.at(-1)).toMatch(PIDE_PAPEL);
  });

  it('le falta la cédula pero venía contando un problema: no se le pide la cédula', async () => {
    const { e } = await conductor({ alDia: false });
    await e.wa('Estoy en el punto y no puedo contactar al pasajero');
    await foto(e);
    expect(e.whatsapps.at(-1)).not.toMatch(PIDE_PAPEL);
    expect(e.whatsapps.at(-1)).not.toMatch(PAPELES);
  });

  it.each([
    'sí, ya te la mando',
    'aquí va',
    'buenas, soy conductor nuevo',
    'no sé si sirve',
    'no se preocupe, ya la mando',
    'no me deja subir la licencia por la app',
    '¿Cuánto se tarda la aprobación?',
  ])(
    'le falta la cédula, dijo «%s» y manda la foto: el camino de documentos sigue',
    async (dicho) => {
      const { e } = await conductor({ alDia: false });
      await e.wa(dicho);
      await foto(e);
      expect(e.whatsapps.at(-1)).toMatch(PIDE_PAPEL);
      expect(await casos(e)).toHaveLength(0);
    },
  );

  it.each(['👍', 'Gracias por comunicarte con nosotros. En breve te atenderemos.'])(
    'lo que se guarda sin contestar («%s») no cuenta como algo que contó',
    async (dicho) => {
      const { e, u } = await conductor({ alDia: false });
      await e.wa(dicho);
      const { deQueVenia } = await import('./marcasArchivo');
      const suya = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
        .bind(u.id)
        .first<string>('id');
      expect((await deQueVenia(e.m.DB, suya!)).conto).toBe('');
      await foto(e);
      expect(e.whatsapps.at(-1)).toMatch(PIDE_PAPEL);
    },
  );

  it.each(['ahí está', 'gracias'])(
    'le falta la cédula, manda la foto y a los segundos escribe «%s»: no se pierde el camino de documentos',
    async (dicho) => {
      const { e } = await conductor({ alDia: false, extra: { CAMILA_RAFAGA_MS: '600' } });
      const primera = foto(e);
      await new Promise((r) => setTimeout(r, 200));
      await Promise.all([primera, e.wa(dicho)]);
      expect(e.whatsapps).toHaveLength(1);
      expect(e.whatsapps[0]).toMatch(PIDE_PAPEL);
      expect(e.llamadas).toHaveLength(0);
    },
  );

  it.each(
    ['¿así está bien?', '¿le sirve esta?', '¿ya llegó?', 'Is this one ok?'].flatMap((x) => [
      [x, 'antes'] as const,
      [x, 'después'] as const,
    ]),
  )(
    'le falta la cédula y pregunta por la misma foto («%s», %s): sigue en documentos',
    async (dicho, orden) => {
      const { e } = await conductor({ alDia: false, extra: { CAMILA_RAFAGA_MS: '600' } });
      const manda = [() => e.wa(dicho), () => foto(e)];
      if (orden === 'después') manda.reverse();
      const primera = manda[0]!();
      await new Promise((r) => setTimeout(r, 200));
      await Promise.all([primera, manda[1]!()]);
      expect(e.whatsapps).toHaveLength(1);
      expect(e.whatsapps[0]).toMatch(PIDE_PAPEL);
      expect(e.llamadas).toHaveLength(0);
    },
  );

  it('le falta un papel y no puede subir la foto de la moto: también es de sus papeles', async () => {
    const { e } = await conductor({ alDia: false });
    await e.wa('No me deja subir la foto de la moto');
    await foto(e);
    expect(e.whatsapps.at(-1)).toMatch(PIDE_PAPEL);
    expect(await casos(e)).toHaveLength(0);
  });

  it('le falta la cédula y pregunta otra cosa junto con la foto: se contesta la pregunta', async () => {
    const { e } = await conductor({ alDia: false, extra: { CAMILA_RAFAGA_MS: '600' } });
    const primera = e.wa('¿Se puede llevar una mascota en el viaje?');
    await new Promise((r) => setTimeout(r, 200));
    await Promise.all([primera, foto(e)]);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).not.toMatch(PIDE_PAPEL);
  });

  it.each(['location', 'unsupported'])(
    'contó un problema y manda algo que no se guarda (%s): abre el caso sin decir que el equipo lo puede ver',
    async (tipo) => {
      const { e } = await conductor();
      await e.wa('La app no abre desde ayer');
      await e.wa('', CELULAR, { type: tipo });
      expect(await casos(e)).toHaveLength(1);
      expect(e.whatsapps.at(-1)).toMatch(/el equipo/);
      expect(e.whatsapps.at(-1)).not.toMatch(/lo puede ver|quedó junto/);
    },
  );

  it('una respuesta verdadera sobre la cuenta sale; las que fingen, no', () => {
    const cierta = 'Ya revisé tu documento en tu cuenta y está aprobado. Puedes conectarte.';
    expect(sinFingirQueVio(cierta)).toBe(cierta);
    expect(sinFingirQueVio('Ya vi tu foto en tu cuenta y está bien.')).toBeNull();
    expect(sinFingirQueVio('I see the error in your screenshot.')).toBeNull();
    expect(sinFingirQueVio('Ahí veo que te sale el aviso.')).toBeNull();
  });

  it('está llenando sus datos: la nota de la foto nunca queda guardada como su ciudad', async () => {
    const { e, u } = await conductor();
    await e.m.DB.prepare(
      "INSERT INTO camila_formularios (persona_id, tipo, campo, datos_json) SELECT id, 'ficha', 'ciudad', '{}' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    await foto(e);
    expect(e.whatsapps.at(-1)).not.toContain('mandó una foto');
    expect(e.whatsapps.at(-1)).toMatch(/¿En qué ciudad vas a trabajar\?/);
    expect(
      await e.m.DB.prepare('SELECT campo FROM camila_formularios').first<string>('campo'),
    ).toBe('ciudad');
  });

  it.each([
    'Gracias por la captura. Lo que me muestras es que la app no está cargando el mapa.',
    'Ya vi tu foto y todo está bien.',
    'En la imagen se ve que falta un permiso.',
  ])('nunca finge que vio la foto: «%s» no sale', async (inventado) => {
    const { e } = await conductor();
    await e.wa('El mapa no me aparece');
    contesta(inventado);
    await foto(e);
    expect(e.whatsapps.at(-1)).not.toMatch(/me muestras|vi tu foto|se ve que/i);
    // Y tampoco en el mensaje de después, que era lo que pasaba.
    await e.wa('Así me aparece');
    expect(e.whatsapps.at(-1)).not.toMatch(/me muestras|vi tu foto|se ve que/i);
  });

  it('decir la verdad («no puedo ver la imagen») sí sale', async () => {
    const { e } = await conductor();
    await e.wa('El mapa no me aparece');
    await foto(e);
    contesta('No puedo ver la imagen que mandaste. ¿Tienes encendida la ubicación?');
    await e.wa('Así me aparece');
    expect(e.whatsapps.at(-1)).toContain('No puedo ver la imagen que mandaste');
  });

  it('el equipo abre la foto desde el caso, con permiso y sin exponer el enlace de Meta', async () => {
    const { e, u } = await conductor();
    await e.wa('La app no abre desde ayer');
    await foto(e);
    const r = e.whatsapps.at(-1)!;
    expect(r).not.toMatch(PAPELES);
    expect(r).not.toContain('?');
    const [caso, ...mas] = await casos(e);
    expect(mas).toHaveLength(0);
    expect(caso?.estado).toBe('abierto');
    expect(caso?.resumen).toContain('La app no abre desde ayer');
    // El equipo abre la foto desde ese caso.
    const media = await import('../whatsappMedia');
    const bajar = vi
      .spyOn(media, 'bajarMediaWhatsapp')
      .mockResolvedValue({ mime: 'image/jpeg', bytes: new Uint8Array([7, 8]) });
    try {
      const jefe = await e.m.cuenta('admin', 'Equipo Ejemplo');
      const leer = (ruta: string, token = jefe.token) =>
        e.m.crudo(ruta, { method: 'GET', headers: { authorization: `Bearer ${token}` } });
      const hilo = `/datos/admin/camila/hilos/${caso!.persona_id}`;
      const d = (await (await leer(hilo)).json()) as {
        mensajes: { id: string; texto: string; medio: string | null }[];
      };
      const m = d.mensajes.find((x) => x.texto === '(mandó una foto)')!;
      expect(m.medio).toBe('image');
      expect(JSON.stringify(d)).not.toContain('media-');
      const abierta = await leer(`${hilo}/media/${m.id}`);
      expect(abierta.status).toBe(200);
      expect(abierta.headers.get('content-type')).toBe('image/jpeg');
      expect(abierta.headers.get('cache-control')).toContain('no-store');
      expect((await leer(`${hilo}/media/${m.id}`, u.token)).status).toBe(403);
      expect((await leer(`/datos/admin/camila/hilos/otra/media/${m.id}`)).status).toBe(404);
      // C-QUIEN-ABRIO-ARCHIVO: quién, cuándo y qué mensaje. Los intentos negados no cuentan, abrirla otra
      // vez enseguida no suma, y si Meta ya no la tiene no se anota como vista.
      const vistos = async () =>
        (
          await e.m.DB.prepare(
            'SELECT usuario_id, objeto, tipo, permiso FROM accesos_sensibles',
          ).all()
        ).results;
      const una = {
        usuario_id: jefe.id,
        objeto: `mensaje:${m.id}`,
        tipo: 'archivo_conversacion',
        permiso: 'tickets.ver',
      };
      expect(await vistos()).toEqual([una]);
      await leer(`${hilo}/media/${m.id}`);
      expect(await vistos()).toEqual([una]);
      const otroJefe = await e.m.cuenta('admin', 'Otra Persona');
      bajar.mockResolvedValueOnce(null);
      expect((await leer(`${hilo}/media/${m.id}`, otroJefe.token)).status).toBe(410);
      expect(await vistos()).toEqual([una]);
      // Pasada la media hora, abrirla otra vez es otra línea.
      await e.m.DB.prepare(
        "UPDATE accesos_sensibles SET creado_en = datetime('now', '-31 minutes')",
      ).run();
      await leer(`${hilo}/media/${m.id}`);
      expect(await vistos()).toEqual([una, una]);
      // Si no se puede anotar, no se entrega.
      await e.m.DB.exec('ALTER TABLE accesos_sensibles RENAME TO accesos_apartados');
      const callado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expect((await leer(`${hilo}/media/${m.id}`)).status).toBe(503);
      callado.mockRestore();
    } finally {
      bajar.mockRestore();
    }
  });

  it('ninguna regla de Camila lee la nota de un archivo como palabras de la persona', () => {
    const reglas = {
      detectarFallo,
      cortesiaDe,
      pideHumano,
      esCasoDeDinero,
      estaMolesta,
      esSensible,
      noPideNada,
    };
    for (const nota of TODAS_LAS_MARCAS) {
      expect(sinMarcas(nota)).toBe('');
      for (const [regla, lee] of Object.entries(reglas))
        expect(Boolean(lee(nota)), `${regla} lee «${nota}»`).toBe(false);
    }
  });

  it('si además escribió, manda lo que escribió: el reclamo de dinero abre su caso y la foto queda en ese hilo', async () => {
    const { e } = await conductor({ extra: { CAMILA_RAFAGA_MS: '400' } });
    await Promise.all([e.wa('Me cobraron dos veces el mismo viaje, quiero mi reembolso'), foto(e)]);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.llamadas).toHaveLength(0);
    const [caso] = await casos(e);
    expect(caso?.resumen).toContain('Me cobraron dos veces');
  });

  it('un caso que el reloj retoma con solo una foto queda para el equipo: Camila no contesta por contestar', async () => {
    const { e, u } = await conductor();
    const { personaPorId } = await import('./memoria');
    const { recibirMensaje } = await import('./cerebro');
    const suya = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id');
    const persona = (await personaPorId(e.m.DB, suya!))!;
    const r = await recibirMensaje(
      { DEEPSEEK_API_KEY: 'x' } as unknown as Env,
      e.m.DB,
      persona,
      'whatsapp',
      '(mandó una foto)',
      {
        retomar: { mensajeId: 'm-1' },
      },
    );
    expect(r.respuesta).toBeNull();
    expect(e.whatsapps).toHaveLength(0);
  });
});
