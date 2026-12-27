import { describe, expect, it, vi } from 'vitest';
import { AHORA, escenario } from '../pruebas/auditor';
import { armarAsuntos } from './asuntos';
import { medirEnSeco } from './enSeco';
import { aSql } from './reglas';
import { esCortesia } from './temas';

/**
 * C-CAMILA-AUDITOR (27 dic 2026) — todos los países. La séptima vuelta: el plazo de un reclamo no se corre
 * porque la persona vuelva a escribir, y pedir ayuda no es una cortesía. Todo es inventado.
 */
type Escenario = Awaited<ReturnType<typeof escenario>>;
const NO_CONECTA = 'No me puedo conectar';
const LICENCIA = 'No me han aprobado la licencia';
const enSeco = async (e: Escenario, id: string, horas = 0) =>
  (await medirEnSeco(e.DB, { ahora: AHORA - horas * 3_600_000 })).asuntos.find((a) => a.id === id);

/** Reclama hace 200 horas y vuelve a escribir cada veinte, con o sin respuesta, hasta `hasta`. */
async function insiste(
  e: Escenario,
  texto: string,
  { contestan = true, dice = 'Sigue igual', hasta = 60 } = {},
) {
  const p = await e.persona({ rol: 'repartidor' });
  const asunto = await e.pregunta(p, texto, 200);
  for (let h = 180; h >= hasta; h -= 20) {
    await e.dice(p, 'persona', dice, h);
    if (contestan) await e.dice(p, 'camila', 'Cierra la app y vuelve a abrirla.', h - 0.5);
  }
  return { ...p, asunto };
}

describe('C-CAMILA-AUDITOR · insistir no corre el plazo', () => {
  it('con registro: la licencia sin revisar sale «Fallido», del equipo, aunque siga escribiendo', async () => {
    const e = await escenario();
    const igual = { estado: 'fallido', razon: 'sigue_sin_atender', depende: 'equipo' };
    const suyos = [
      await insiste(e, LICENCIA),
      await insiste(e, LICENCIA, { contestan: false }),
      // Volver a escribir sin quejarse tampoco le da más tiempo a nadie.
      await insiste(e, LICENCIA, { dice: '¿Hola, alguien me lee?' }),
    ];
    for (const p of suyos) await e.subirPapel(p.cuenta, 250);
    await e.vuelta({ horas: 135 });
    for (const p of suyos) expect((await e.asunto(p.asunto))?.estado).toBe('pendiente');
    // Su plazo son 72 horas desde la primera respuesta.
    await e.vuelta({ horas: 120 });
    for (const [i, p] of suyos.entries()) {
      expect(await e.asunto(p.asunto), String(i)).toMatchObject(igual);
      expect(await enSeco(e, p.asunto, 120), String(i)).toMatchObject(igual);
      expect(await enSeco(e, p.asunto), String(i)).toMatchObject(igual);
    }
  });

  it('sin registro: «sigue igual» cada veinte horas sale «Fallido» al vencer la primera queja', async () => {
    const e = await escenario();
    const igual = { estado: 'fallido', razon: 'dice_que_sigue', depende: 'sin_saber' };
    const suyos = [
      await insiste(e, 'La app no abre'),
      await insiste(e, 'La app no abre', { contestan: false }),
    ];
    await e.vuelta({ horas: 158 });
    for (const p of suyos)
      expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'pendiente', razon: 'plazo_corre' });
    await e.vuelta({ horas: 150 });
    for (const [i, p] of suyos.entries()) {
      expect(await e.asunto(p.asunto), String(i)).toMatchObject(igual);
      expect(await enSeco(e, p.asunto, 150), String(i)).toMatchObject(igual);
      expect(await enSeco(e, p.asunto), String(i)).toMatchObject(igual);
    }
  });

  it('atendido después del plazo no se confirma porque ella haya insistido', async () => {
    const e = await escenario();
    const p = await insiste(e, LICENCIA, { hasta: 120 });
    await e.decidirPapel(await e.subirPapel(p.cuenta, 250), 100, 'aprobado');
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'se_atendio_tarde',
    });
  });

  it('lo que se arregló a tiempo sigue bien: con constancia, o porque ella lo dijo', async () => {
    const e = await escenario();
    const conPapel = await insiste(e, LICENCIA, { hasta: 160 });
    await e.decidirPapel(await e.subirPapel(conPapel.cuenta, 250), 150, 'aprobado');
    // La queja de las 180 vence a las 155 y pico: a las 170 dice que ya, y vuelve por otra cosa.
    const loDijo = await e.persona({ rol: 'repartidor' });
    const suyo = await e.pregunta(loDijo, NO_CONECTA, 200);
    await e.dice(loDijo, 'persona', 'Sigue igual', 180);
    await e.dice(loDijo, 'camila', '¿Te funcionó?', 179);
    await e.dice(loDijo, 'persona', 'Ya funciona', 170);
    for (const h of [150, 130, 110])
      await e.dice(loDijo, 'persona', '¿Cuánto cobran de comisión?', h);
    await e.vuelta();
    expect(await e.asunto(conPapel.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect((await e.asunto(suyo))?.estado).not.toBe('fallido');
  });
});

describe('C-CAMILA-AUDITOR · corregirse a tiempo cuenta, como el «ya pude»', () => {
  const RECARGA = 'No me aparece mi recarga';
  const seCorrige = async (e: Escenario, dice: string, horas: number, luego?: string) => {
    const p = await e.persona({ rol: 'repartidor' });
    await e.recarga(p.cuenta, 101, null, 'pendiente');
    const asunto = await e.pregunta(p, RECARGA, 100);
    // Sigue escribiendo, para que la corrección tardía caiga en el mismo asunto.
    if (horas < 80) await e.dice(p, 'persona', '¿Cuánto cobran de comisión?', 80);
    await e.dice(p, 'persona', dice, horas);
    if (luego) await e.dice(p, 'persona', luego, horas - 1);
    return asunto;
  };

  it('si dice a tiempo que esa recarga no es suya, no es un «Fallido» del equipo', async () => {
    const e = await escenario();
    const suyos = [
      await seCorrige(e, 'perdón, esa recarga no la hice yo', 98),
      await seCorrige(e, 'perdón, esa recarga no la hice yo', 98, 'gracias'),
      await seCorrige(e, 'era de otra persona, la recarga no es mía', 98),
      await seCorrige(e, 'era de otra persona, la recarga no es mía', 98, '¿Cuánto cobran?'),
    ];
    await e.vuelta();
    for (const [i, id] of suyos.entries()) {
      expect(await e.asunto(id), String(i)).toMatchObject({ estado: 'sin_evidencia', depende: '' });
      expect(await enSeco(e, id), String(i)).toMatchObject({ estado: 'sin_evidencia' });
    }
  });

  it('si lo dice cuando su plazo ya venció, el «Fallido» se queda', async () => {
    const e = await escenario();
    // El plazo de la recarga son 24 horas desde la respuesta, a las 99: vence a las 75.
    const id = await seCorrige(e, 'perdón, esa recarga no la hice yo', 70);
    const igual = { estado: 'fallido', razon: 'sigue_sin_atender', depende: 'equipo' };
    await e.vuelta({ horas: 72 });
    expect(await e.asunto(id)).toMatchObject(igual);
    await e.vuelta();
    expect(await e.asunto(id)).toMatchObject(igual);
    expect(await enSeco(e, id)).toMatchObject(igual);
  });

  it('«ya funciona» vale lo mismo que «ya pude»', async () => {
    const e = await escenario();
    for (const dice of ['Ya funciona', 'Ya pude']) {
      const p = await e.persona({ rol: 'repartidor' });
      const id = await e.pregunta(p, 'La app no abre', 100);
      await e.dice(p, 'persona', 'Sigue igual', 98);
      await e.dice(p, 'persona', dice, 90);
      await e.vuelta();
      expect(await e.asunto(id), dice).toMatchObject({ estado: 'parcial', razon: 'dice_que_ya' });
    }
  });
});

describe('C-CAMILA-AUDITOR · quien insiste mucho no traba la vuelta', () => {
  it('cada mensaje se lee una sola vez, aunque el asunto se mire reclamo por reclamo', () => {
    let lecturas = 0;
    const mensajes = Array.from({ length: 200 }, (_, i) => ({
      r: i,
      id: `m-${i}`,
      persona_id: 'p',
      canal: 'whatsapp',
      autor: i % 2 ? ('camila' as const) : ('persona' as const),
      autor_id: null,
      texto: i % 2 ? 'Cierra la app y vuelve a abrirla.' : `${NO_CONECTA} ${i}`,
      herramienta: null,
      creado_en: aSql(AHORA + i * 600_000),
    }));
    const [asunto] = armarAsuntos(mensajes);
    const original = String.prototype.normalize;
    const espia = vi.spyOn(String.prototype, 'normalize').mockImplementation(function (
      this: string,
      forma?: string,
    ) {
      lecturas += 1;
      return original.call(this, forma);
    });
    try {
      expect(asunto?.reclamos()).toHaveLength(99);
    } finally {
      espia.mockRestore();
    }
    // Solo se junta el texto para sacar los temas: leyendo todo de nuevo son más de un millón.
    expect(lecturas).toBeLessThan(20_000);
  });
});

describe('C-CAMILA-AUDITOR · pedir ayuda no es una cortesía', () => {
  it('«ayuda» solo lo es al dar las gracias', async () => {
    for (const x of ['Ayuda', 'Camila ayuda', 'Hola, ayuda', 'Buenas noches ayuda'])
      expect(esCortesia(x), x).toBe(false);
    for (const x of ['Gracias por tu ayuda', 'Mil gracias por la ayuda', 'Hola, buenas', '👍'])
      expect(esCortesia(x), x).toBe(true);
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    const asunto = await e.dice(p, 'persona', 'Hola, ayuda', 100);
    await e.vuelta();
    expect(await e.asunto(asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_respuesta',
    });
  });
});
