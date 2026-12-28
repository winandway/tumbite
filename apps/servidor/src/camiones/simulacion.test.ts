import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import {
  CARACAS,
  AYER,
  CARGA,
  CELULAR_CAMION,
  type Camionero,
  type Escena,
  MANANA,
  contratar,
  escena,
  paso,
} from '../pruebas/camiones';
import { cargarPagoMovilVe } from '../pruebas/motoVe';
import { TAREAS_RELOJ } from '../rutas/operacion';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Los huecos que sacó
 * la simulación escrita (docs/SIMULACION-CAMIONES.md), cada uno con su prueba: nadie se queda sin
 * salida, la carga llega por anillos y el camionero que vuelve ve lo que se perdió.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});

/** Lo que le salió a una persona en el teléfono (queda guardado en su campana). */
async function avisosDe(s: Escena, id: string, tipo?: string) {
  const { results } = await s.m.DB.prepare(
    'SELECT tipo, titulo_es, cuerpo_es, titulo_en, cuerpo_en, datos_json FROM avisos_enviados WHERE usuario_id = ? ORDER BY id',
  )
    .bind(id)
    .all<{
      tipo: string;
      titulo_es: string;
      cuerpo_es: string;
      titulo_en: string;
      cuerpo_en: string;
      datos_json: string;
    }>();
  return results
    .filter((r) => !tipo || r.tipo === tipo)
    .map((r) => ({ ...r, datos: JSON.parse(r.datos_json) as Record<string, string> }));
}

const sql = (s: Escena, texto: string, ...v: (string | number | null)[]) =>
  s.m.DB.prepare(texto)
    .bind(...v)
    .run();

const tarjeta = (precio = 4_000, extra: object = {}) => ({
  queLleva: CARGA.queLleva,
  recoger: CARGA.recoger,
  entregar: CARGA.entregar,
  dia: MANANA,
  precio,
  ...extra,
});

const rutaCarga = (id: string) => `/datos/conductor/camiones/cargas/${id}`;
const contestar = (c: Camionero, carga: string, precio = 4_000, extra: object = {}) =>
  c.yo('PUT', `${rutaCarga(carga)}/respuesta`, { precio, ...extra });

/** Publicada, contestada y con la tarjeta enviada, sin aceptar. */
async function proponer(s: Escena, c: Camionero, precio = 4_000) {
  const carga = await s.publicar();
  await contestar(c, carga, precio);
  const p = await c.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta(precio));
  return { carga, estado: p.estado, datos: p.datos, acuerdo: p.datos.acuerdo?.id as string };
}
const aceptar = (s: Escena, acuerdo: string) =>
  s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`);
const sinComision = (s: Escena, acuerdo: string, motivo = 'La entrega no ocurrió') =>
  s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/sin-comision`, { motivo });
const comisionEn = (s: Escena, acuerdo: string) =>
  s.m.DB.prepare(
    `SELECT comision_estado AS estado, comision_cobrada AS cobrada,
            (comision_anulada_en IS NOT NULL) AS anulada FROM camiones_acuerdos WHERE id = ?`,
  )
    .bind(acuerdo)
    .first<{ estado: string; cobrada: number; anulada: number }>();
const cargasDe = async (c: Camionero) =>
  (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos;

describe('Bloque 1: personas sin salida y dinero', () => {
  it('1 · el correo de una carga nueva solo le llega a un correo confirmado, y la ficha lo dice', async () => {
    const s = await escena({ correo: true });
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    await s.m.confirmarCorreo(ana.id);
    await sql(s, 'UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?', beto.id);
    const correos: string[] = [];
    usarTransporteCorreo(async (_e, init) => {
      const c = JSON.parse(String(init.body));
      correos.push(c.to[0].address);
      return Response.json({ success: true, message_id: 'm' });
    });
    await s.publicar();
    const de = async (id: string) =>
      (
        await s.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
          .bind(id)
          .first<{ correo: string }>()
      )?.correo;
    expect(correos).toEqual([await de(ana.id)]);
    const ficha = async (c: Camionero) =>
      (await c.yo('GET', '/datos/conductor/camiones/ficha')).datos.correoConfirmado;
    expect(await ficha(ana)).toBe(true);
    expect(await ficha(beto)).toBe(false);
  });

  it('2 · con un flete contratado sin terminar nadie borra su cuenta', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    const borrar = (yo: Escena['yo']) =>
      yo('DELETE', '/datos/cuentas/yo', { clave: 'clave-segura-1' });
    for (const yo of [s.yo, ana.yo]) {
      const r = await borrar(yo as Escena['yo']);
      expect(r.estado, JSON.stringify(r.datos)).toBe(409);
      expect(r.datos.error).toBe(
        'You have a truck haul in progress. Finish it or cancel it before deleting your account.',
      );
    }
    for (const p of ['recogida', 'en-viaje', 'entregado', 'pago-recibido'])
      await paso(ana, acuerdo, p);
    // Con un problema sin resolver tampoco; resuelto, se borra y su texto se va con la cuenta.
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, { texto: 'Faltó una caja' });
    expect((await borrar(s.yo)).estado).toBe(409);
    await s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/problema-resuelto`, {
      nota: 'Apareció la caja',
    });
    expect((await borrar(s.yo)).estado).toBe(200);
    const queda = await s.m.DB.prepare('SELECT texto FROM camiones_problemas').first<{
      texto: string;
    }>();
    expect(queda?.texto).toBe('');
  });

  it('3 · no se acepta un acuerdo si el conductor o su camión ya no están aprobados; un flete vivo sigue', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await proponer(s, ana);
    const rechazado = async () => {
      const r = await aceptar(s, acuerdo);
      expect(r.estado).toBe(409);
      expect(r.datos.error).toBe(
        'That driver or their truck is no longer available. Pick another truck.',
      );
    };
    await sql(s, "UPDATE vehiculos SET estado = 'suspendido' WHERE id = ?", ana.camion);
    await rechazado();
    await sql(s, "UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?", ana.camion);
    await sql(s, "UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?", ana.id);
    await rechazado();
    await sql(s, "UPDATE kyc SET estado = 'aprobado' WHERE usuario_id = ?", ana.id);
    expect((await aceptar(s, acuerdo)).estado).toBe(200);
    // Contratado: que se le venza un papel no deja la carga a mitad de camino.
    await sql(s, "UPDATE vehiculos SET estado = 'suspendido' WHERE id = ?", ana.camion);
    expect((await paso(ana, acuerdo, 'recogida')).estado).toBe(200);
  });

  it('4 · cancelar antes de recoger reabre y vuelve a avisar una sola vez, sin repetirle a quien no lo leyó', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const caro = await s.camionero('Caro Cargas');
    const { carga, acuerdo } = await contratar(s, ana);
    // Beto ya abrió su campana después del aviso; Caro todavía no lo leyó.
    await sql(
      s,
      "INSERT INTO campana_vista (usuario_id, campana, visto_hasta) VALUES (?, 'repartidor', datetime('now', '+1 minute'))",
      beto.id,
    );
    const cuantos = async (c: Camionero) =>
      (await avisosDe(s, c.id, 'camiones_carga')).filter((a) => a.datos.cargaId === carga).length;
    expect(await cuantos(beto)).toBe(1);
    expect((await paso(ana, acuerdo, 'cancelar')).estado).toBe(200);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga.estado).toBe(
      'abierta',
    );
    expect([await cuantos(ana), await cuantos(beto), await cuantos(caro)]).toEqual([1, 2, 1]);
    // Una segunda vuelta de contratar y cancelar no vuelve a sonar.
    const p = await beto.yo('PUT', `${rutaCarga(carga)}/respuesta`, { precio: 4_500 });
    expect(p.estado).toBe(200);
    const q = await beto.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta(4_500));
    await aceptar(s, q.datos.acuerdo.id);
    await s.yo('POST', `/datos/camiones/acuerdos/${q.datos.acuerdo.id}/cancelar`, {});
    expect([await cuantos(beto), await cuantos(caro)]).toEqual([2, 1]);
  });

  it('4 · si el día ya pasó no se vuelve a avisar ni se le dice que sigue publicada', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const { carga, acuerdo } = await contratar(s, ana);
    await sql(s, 'UPDATE camiones_cargas SET dia = ?', AYER);
    await sql(s, 'UPDATE camiones_acuerdos SET dia = ?', AYER);
    await sql(s, 'DELETE FROM avisos_enviados WHERE usuario_id = ?', beto.id);
    await paso(ana, acuerdo, 'cancelar');
    expect(await avisosDe(s, beto.id, 'camiones_carga')).toEqual([]);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga.estado).toBe(
      'vencida',
    );
    const suyo = (await avisosDe(s, s.cliente.id, 'camiones_acuerdo')).at(-1);
    expect(suyo?.titulo_es).toBe('El conductor canceló el flete');
    expect(suyo?.cuerpo_es).not.toContain('sigue publicada');
    expect(suyo?.cuerpo_es).toContain('día nuevo');
  });

  it('5 · «Tengo un problema con este flete»: marca, caso para el equipo y lo ven los dos', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    await paso(ana, acuerdo, 'recogida');
    const vivo = async () =>
      (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos[0];
    expect((await vivo()).problema).toBeNull();
    const texto = 'La nevera llegó golpeada y con la puerta rota';
    const r = await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, { texto });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.acuerdo).toMatchObject({ paso: 'recogida', problema: { texto, de: 'cliente' } });
    expect(r.datos.acuerdo.problema.creadoEn).toMatch(/^\d{4}-/);
    const suyos = (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos;
    expect(suyos[0].problema).toMatchObject({ texto, de: 'cliente' });
    // Tocar dos veces no abre dos casos.
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, { texto });
    const casos = async () =>
      (
        await s.m.DB.prepare(
          "SELECT t.*, (SELECT COUNT(*) FROM ticket_mensajes m WHERE m.ticket_id = t.id AND m.autor = 'equipo') AS respuestas FROM tickets t WHERE t.tipo = 'soporte'",
        ).all<{
          usuario_id: string;
          estado: string;
          prioridad: string;
          datos_json: string;
          respuestas: number;
        }>()
      ).results;
    expect(await casos()).toHaveLength(1);
    const [caso] = await casos();
    expect(caso).toMatchObject({
      usuario_id: s.cliente.id,
      estado: 'abierto',
      prioridad: 'alta',
      respuestas: 0,
    });
    expect(JSON.parse(caso!.datos_json)).toMatchObject({ flete: acuerdo, paso: 'recogida' });
    // El otro también puede contar su versión: su caso aparte, sobre el mismo flete.
    const otro = await ana.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/problema`, {
      texto: 'La nevera ya venía golpeada',
    });
    expect(otro.estado).toBe(201);
    expect(otro.datos.acuerdo.problema.de).toBe('conductor');
    expect(await casos()).toHaveLength(2);
    // Un extraño no; un texto vacío tampoco; ni una propuesta sin contratar.
    const extrano = await s.m.cuenta('cliente', 'Otro Cliente');
    expect(
      (
        await s.m.llamar(
          'POST',
          `/datos/camiones/acuerdos/${acuerdo}/problema`,
          { texto },
          extrano.token,
        )
      ).estado,
    ).toBe(404);
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, { texto: ' ' })).estado,
    ).toBe(400);
    const p = await proponer(s, ana);
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${p.acuerdo}/problema`, { texto })).estado,
    ).toBe(409);
  });

  it('5 · con un problema abierto el flete no se da por cerrado hasta que el equipo lo resuelve', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, {
      texto: 'Faltan dos cajas de la mudanza',
    });
    await paso(ana, acuerdo, 'pago-recibido');
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/calificar`, { estrellas: 2 });
    const vivos = async () =>
      (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos.length;
    const fletesVivos = async () =>
      (await ana.yo('GET', '/datos/conductor/camiones/ficha')).datos.fletesVivos;
    expect([await vivos(), await fletesVivos()]).toEqual([1, true]);
    const r = await s.equipo(
      'POST',
      `/datos/admin/camiones/acuerdos/${acuerdo}/problema-resuelto`,
      {
        nota: 'Aparecieron las cajas',
      },
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect([await vivos(), await fletesVivos()]).toEqual([0, false]);
    const auditoria = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'camiones.problema-resuelto'",
    ).first<{ n: number }>();
    expect(Number(auditoria?.n)).toBe(1);
  });

  it('B · el equipo marca un flete en disputa: queda en auditoría y nadie lo cancela mientras tanto', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    const disputa = (cuerpo: object) =>
      s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/disputa`, cuerpo);
    expect((await disputa({ enDisputa: true, motivo: '' })).estado).toBe(400);
    expect(
      (await s.yo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/disputa`, {})).estado,
    ).toBe(403);
    const r = await disputa({ enDisputa: true, motivo: 'Los dos dan versiones distintas' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const enDisputa = async () => [
      (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos[0].enDisputa,
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0].enDisputa,
    ];
    expect(await enDisputa()).toEqual([true, true]);
    for (const x of [
      await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/cancelar`, {}),
      await paso(ana, acuerdo, 'cancelar'),
    ]) {
      expect(x.estado).toBe(409);
      expect(x.datos.error).toBe(
        'The Divoox team is reviewing this haul. It can’t be canceled until they finish.',
      );
    }
    expect((await disputa({ enDisputa: false, motivo: 'Se pusieron de acuerdo' })).estado).toBe(
      200,
    );
    expect(await enDisputa()).toEqual([false, false]);
    const { results } = await s.m.DB.prepare(
      "SELECT objeto, despues_json FROM auditoria_admin WHERE accion = 'camiones.disputa' ORDER BY rowid",
    ).all<{ objeto: string; despues_json: string }>();
    expect(results.map((x) => JSON.parse(x.despues_json).enDisputa)).toEqual([true, false]);
    expect(results[0]?.objeto).toBe(`camiones_acuerdo:${acuerdo}`);
    expect((await paso(ana, acuerdo, 'cancelar')).estado).toBe(200);
  });

  it('6 · «Ya pagué» queda dicho, lo confirma el conductor, y los dos califican desde «Entregado»', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    const r = await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/pague`, {});
    expect(r.estado).toBe(200);
    expect(r.datos.acuerdo).toMatchObject({ paso: 'entregado', clienteDicePagado: true });
    // Los dos califican aunque nadie haya confirmado el pago.
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/calificar`, { estrellas: 5 }))
        .estado,
    ).toBe(201);
    expect(
      (
        await ana.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/calificar`, {
          estrellas: 4,
        })
      ).estado,
    ).toBe(201);
    const fin = await paso(ana, acuerdo, 'pago-recibido');
    expect(fin.datos.acuerdo).toMatchObject({ paso: 'pagado', clienteDicePagado: true });
  });

  it('7 · el camión que no llegó y la carga que venció avisan una sola vez, y sin nada que hacer no se escribe', async () => {
    const s = await escena();
    await s.encender();
    expect(TAREAS_RELOJ.some((t) => t.nombre === 'camiones')).toBe(true);
    const env = {} as Env;
    expect(await pasadaCamiones(env, s.m.DB)).toBeNull();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    const abierta = await s.publicar();
    // Todavía no es el día: nada.
    expect(await pasadaCamiones(env, s.m.DB)).toBeNull();
    await sql(s, 'UPDATE camiones_acuerdos SET dia = ? WHERE id = ?', AYER, acuerdo);
    await sql(s, 'UPDATE camiones_cargas SET dia = ? WHERE id = ?', AYER, abierta);
    expect(await pasadaCamiones(env, s.m.DB)).toEqual({
      cerrados: 0,
      porCerrar: 0,
      atrasados: 1,
      vencidas: 1,
      comisiones: 0,
      documentos: 0,
      rotc: 0,
      fotosDeCarga: 0,
      sinEntregar: 0,
    });
    expect(await pasadaCamiones(env, s.m.DB)).toBeNull();
    const atraso = await avisosDe(s, s.cliente.id, 'camiones_atraso');
    expect(atraso.map((a) => a.titulo_es)).toEqual(['¿Llegó tu camión?']);
    expect(atraso[0]?.datos.acuerdoId).toBe(acuerdo);
    expect(await avisosDe(s, ana.id, 'camiones_atraso')).toHaveLength(1);
    const vencidas = await avisosDe(s, s.cliente.id, 'camiones_vencida');
    expect(vencidas).toHaveLength(1);
    expect(vencidas[0]?.datos).toMatchObject({ cargaId: abierta, accion: 'repetir' });
    // En disputa o con un problema abierto, nada automático: ya lo está viendo el equipo.
    await sql(s, 'UPDATE camiones_acuerdos SET atraso_avisado_en = NULL, en_disputa = 1');
    expect(await pasadaCamiones(env, s.m.DB)).toBeNull();
    await sql(s, 'UPDATE camiones_acuerdos SET en_disputa = 0');
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, { texto: 'No ha llegado' });
    expect(await pasadaCamiones(env, s.m.DB)).toBeNull();
  });

  it('8 · publicar otra vez una carga vencida o cerrada con un día nuevo', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar({ pesoKg: 900 });
    const repetir = (dia: string, id = carga) =>
      s.yo('POST', `/datos/camiones/cargas/${id}/repetir`, { dia });
    expect((await repetir(MANANA)).estado).toBe(409);
    await sql(s, 'UPDATE camiones_cargas SET dia = ? WHERE id = ?', AYER, carga);
    expect((await repetir(AYER)).estado).toBe(422);
    const r = await repetir(MANANA);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos).toMatchObject({ avisados: 1 });
    expect(r.datos.id).not.toBe(carga);
    const nueva = (await s.yo('GET', `/datos/camiones/cargas/${r.datos.id}`)).datos.carga;
    expect(nueva).toMatchObject({
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      pesoKg: 900,
      estado: 'abierta',
    });
    // Dos toques seguidos no la publican dos veces.
    expect((await repetir(MANANA)).datos.id).toBe(r.datos.id);
    expect((await cargasDe(ana)).cargas).toHaveLength(1);
  });

  it('8 · abrir a todos una carga dirigida a un camión que no contestó', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const carga = await s.publicar({ camionId: ana.camion });
    // El cliente ya le había escrito: ese hilo no se pierde al abrirla.
    await s.yo('POST', `/datos/camiones/cargas/${carga}/chat/${ana.id}`, { texto: '¿Puedes?' });
    expect((await cargasDe(beto)).cargas).toEqual([]);
    const antes = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(antes.datos.sinContestar).toEqual([antes.datos.avisado.camion.nombre]);
    const r = await s.yo('POST', `/datos/camiones/cargas/${carga}/abrir`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ avisados: 2 });
    expect((await cargasDe(beto)).cargas[0]).toMatchObject({ id: carga, paraMi: false });
    expect(await avisosDe(s, ana.id, 'camiones_carga')).toHaveLength(1);
    expect((await ana.yo('GET', `${rutaCarga(carga)}/chat`)).datos.mensajes).toHaveLength(1);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.sinContestar).toEqual([]);
    // Un segundo toque deja todo igual.
    expect((await s.yo('POST', `/datos/camiones/cargas/${carga}/abrir`)).datos.avisados).toBe(2);
  });

  it('8 bis · antes de abrirla dice a cuántos más les llega, sin avisar a nadie', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const caro = await s.camionero('Caro Fletes');
    const carga = await s.publicar({ camionId: ana.camion });
    const otros = async () => (await s.yo('GET', `/datos/camiones/cargas/${carga}/otros`)).datos;
    expect(await otros()).toEqual({ otros: 2 });
    for (const c of [beto, caro]) expect(await avisosDe(s, c.id, 'camiones_carga')).toEqual([]);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga.camionId).toBe(
      ana.camion,
    );
    // Lo que dijo es lo que pasa.
    const r = await s.yo('POST', `/datos/camiones/cargas/${carga}/abrir`);
    expect(r.datos.avisados).toBe(1 + 2);
    expect(await otros()).toEqual({ otros: 0 });
    // De otra persona no se sabe nada.
    expect((await ana.yo('GET', `/datos/camiones/cargas/${carga}/otros`)).estado).toBe(404);
  });

  it('8 ter · cambiar solo el día deja lo demás igual y le avisa a quien ya contestó', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar({ pesoKg: 900, recogerLat: 10.4861, recogerLng: -66.8752 });
    await ana.yo('PUT', `${rutaCarga(carga)}/respuesta`, { precio: 9000 });
    const fila = () =>
      s.m.DB.prepare('SELECT * FROM camiones_cargas WHERE id = ?')
        .bind(carga)
        .first<Record<string, unknown>>();
    const antes = await fila();
    const dia = '2099-01-01';
    const mala = await s.yo('PUT', `/datos/camiones/cargas/${carga}/dia`, { dia: '2020-01-01' });
    expect(mala.estado).toBe(422);
    expect(await fila()).toEqual(antes);
    const cerca = new Date(Date.parse(MANANA) + 86_400_000).toISOString().slice(0, 10);
    const r = await s.yo('PUT', `/datos/camiones/cargas/${carga}/dia`, { dia: cerca });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await fila()).toEqual({
      ...antes,
      dia: cerca,
      actualizado_en: expect.any(String),
    });
    expect(await avisosDe(s, ana.id, 'camiones_cambio')).toHaveLength(1);
    // Guardar el mismo día no molesta a nadie.
    await s.yo('PUT', `/datos/camiones/cargas/${carga}/dia`, { dia: cerca });
    expect(await avisosDe(s, ana.id, 'camiones_cambio')).toHaveLength(1);
    expect((await ana.yo('PUT', `/datos/camiones/cargas/${carga}/dia`, { dia })).estado).toBe(404);
  });

  it('9 · tope de cargas abiertas por cliente', async () => {
    const s = await escena();
    await s.encender();
    await s.equipo('PUT', '/datos/admin/camiones/config', { cargasAbiertasPorCliente: 2 });
    const una = await s.publicar();
    await s.publicar();
    const r = await s.yo('POST', '/datos/camiones/cargas', CARGA);
    expect(r.estado).toBe(429);
    expect(r.datos.error).toBe(
      'You already have several open loads. Close one or book a truck to post another.',
    );
    await s.yo('POST', `/datos/camiones/cargas/${una}/cerrar`);
    expect((await s.yo('POST', '/datos/camiones/cargas', CARGA)).estado).toBe(201);
  });

  it('9 · tope de cambios de precio en una misma carga', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar();
    for (const p of [5_000, 4_900, 4_800, 4_700])
      expect((await contestar(ana, carga, p)).estado).toBe(200);
    // El mismo precio no es un cambio.
    expect((await contestar(ana, carga, 4_700)).estado).toBe(200);
    const r = await contestar(ana, carga, 4_600);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe(
      'You already changed your price several times on this load. Message the customer to agree on it.',
    );
    // Retirar y volver a contestar no se salta el tope.
    await ana.yo('DELETE', `${rutaCarga(carga)}/respuesta`);
    expect((await contestar(ana, carga, 4_500)).estado).toBe(409);
  });

  it('10 · al contratar, a los demás les queda como «la tomó otro camión»', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const caro = await s.camionero('Caro Cargas');
    const { carga, acuerdo } = await proponer(s, ana);
    await contestar(beto, carga, 4_500);
    await aceptar(s, acuerdo);
    const d = await cargasDe(caro);
    expect(d.cargas).toEqual([]);
    expect(d.perdidas).toHaveLength(1);
    expect(d.perdidas[0]).toMatchObject({ id: carga, motivo: 'tomada', recoger: CARACAS });
    // Beto contestó: además de su notificación, al conectarse ve que su precio ya venció.
    expect(await cargasDe(beto)).toMatchObject({
      cargas: [],
      perdidas: [{ id: carga, motivo: 'tomada', miPrecio: 4_500, estabaConectado: null }],
    });
    // Quien puso su precio se entera; quien solo tenía el aviso no recibe otra notificación.
    expect((await avisosDe(s, beto.id, 'camiones_tomada')).map((a) => a.titulo_es)).toEqual([
      'El cliente ya escogió otro camión',
    ]);
    expect(await avisosDe(s, caro.id, 'camiones_tomada')).toEqual([]);
    expect((await cargasDe(ana)).perdidas).toEqual([]);
  });

  it('A · la comisión: filas repetidas no suman, sin ciudad vale la del país, y sin ninguna no se firma', async () => {
    const s = await escena({ correo: true });
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const politica = (id: string, pb: number, ciudad: string | null) =>
      sql(
        s,
        `INSERT INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, ciudad, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
         VALUES (?, 'x', 'car', 'conductor', 'VE', ?, 'prepago', 'USD', ?, '2026-12-01 00:00:00', 1)`,
        id,
        ciudad,
        JSON.stringify({ tipo: 'porcentaje', pb }),
      );
    await sql(s, 'UPDATE politicas_financieras SET activa = 0');
    await politica('g1', 1500, null);
    await politica('g2', 1500, null);
    const carga = await s.publicar();
    // La general del país, repetida: 15 %, no 30 %.
    expect((await contestar(ana, carga, 4_000)).datos).toMatchObject({ comision: 600 });
    await politica('c1', 1000, CCS.id);
    await politica('c2', 1000, CCS.id);
    expect((await contestar(ana, carga, 4_000)).datos).toMatchObject({ comision: 400 });
    const p = await ana.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta());
    expect(p.estado).toBe(201);

    // Sin ninguna política: ni se arma ni se firma, y el equipo se entera una vez al día.
    await sql(s, 'UPDATE politicas_financieras SET activa = 0');
    const correos: string[] = [];
    usarTransporteCorreo(async (_e, init) => {
      correos.push(JSON.parse(String(init.body)).subject);
      return Response.json({ success: true, message_id: 'm' });
    });
    expect((await contestar(ana, carga, 4_000)).datos).toMatchObject({
      comisionPorConfirmar: true,
    });
    for (const r of [
      await ana.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta()),
      await aceptar(s, p.datos.acuerdo.id),
    ]) {
      expect(r.estado).toBe(409);
      expect(r.datos.error).toBe(
        'We couldn’t prepare this deal. Our team has already been notified.',
      );
    }
    expect(correos.filter((x) => x.includes('comisión'))).toHaveLength(1);
    const fila = await s.m.DB.prepare('SELECT estado FROM camiones_acuerdos WHERE id = ?')
      .bind(p.datos.acuerdo.id)
      .first<{ estado: string }>();
    expect(fila?.estado).toBe('propuesto');
  });

  it('A · si la política desaparece con el flete en curso, se cobra la que se apartó al aceptar, nunca cero callado', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const { acuerdo } = await contratar(s, ana);
    await sql(s, 'UPDATE politicas_financieras SET activa = 0');
    for (const p of ['recogida', 'en-viaje', 'entregado'])
      expect((await paso(ana, acuerdo, p)).estado).toBe(200);
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'cobrada', cobrada: 600, anulada: 0 });
    expect(await s.saldo(ana.id)).toBe(4_400);
  });

  it('C · el saldo tiene que cubrir la comisión de todos sus fletes vivos más la de este', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    // Saldo: 10,00, en una ciudad sin crédito. Cada flete de 40,00 lleva 6,00 de comisión.
    const ana = await s.camionero('Ana Camionera', 1_000);
    await sql(s, 'INSERT INTO credito_conductor_ciudad (zona_id, limite) VALUES (?, 0)', CCS.id);
    const uno = await proponer(s, ana);
    const dos = await proponer(s, ana);
    expect([uno.estado, dos.estado]).toEqual([201, 201]);
    expect((await aceptar(s, uno.acuerdo)).estado).toBe(200);
    // Al cliente se le dice sin hablarle de la comisión, y al conductor cuánto le falta.
    const r = await aceptar(s, dos.acuerdo);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe('The driver can’t confirm this deal yet. We already let them know.');
    const suyo = (await avisosDe(s, ana.id, 'camiones_saldo')).at(-1);
    expect(suyo?.cuerpo_es).toMatch(/2[.,]00/);
    // Y al armar otro, tampoco.
    const otra = await ana.yo('POST', `${rutaCarga(dos.carga)}/acuerdo`, tarjeta());
    expect(otra.estado).toBe(409);
    expect(otra.datos.campo).toBe('saldo');
    expect(otra.datos.error).toBe(
      'Your balance doesn’t cover the commission for this haul. You need $2.00 more: top up and send the deal again.',
    );
    // Del saldo salió una sola comisión: la del flete que sí se firmó.
    expect(await s.saldo(ana.id)).toBe(400);
  });

  it('con un problema abierto o en disputa no se cobra la comisión hasta que el equipo resuelva', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const { acuerdo } = await contratar(s, ana);
    const p = await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, {
      texto: 'El camión llegó con la carga mojada.',
    });
    expect(p.estado).toBe(201);
    for (const n of ['recogida', 'en-viaje', 'entregado'])
      expect((await paso(ana, acuerdo, n)).estado).toBe(200);
    // Entregó, pero hay un problema abierto: la comisión espera, apartada y sin cobrar.
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'sin_cobro', cobrada: 0, anulada: 0 });
    expect(await s.saldo(ana.id)).toBe(4_400);
    // Armar otro acuerdo no la cobra ni se frena por ella.
    expect((await proponer(s, ana)).estado).toBe(201);
    expect(await comisionEn(s, acuerdo)).toMatchObject({ cobrada: 0 });
    // El equipo resuelve: se cobra en ese momento, lo que ya estaba apartado.
    const r = await s.equipo(
      'POST',
      `/datos/admin/camiones/acuerdos/${acuerdo}/problema-resuelto`,
      { nota: 'Se habló con los dos' },
    );
    expect(r.estado).toBe(200);
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'cobrada', cobrada: 600, anulada: 0 });
    expect(await s.saldo(ana.id)).toBe(4_400);
  });

  it('«No cobrar la comisión»: el equipo la anula con su motivo y ya no se cobra por ningún camino', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const { acuerdo } = await contratar(s, ana);
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, {
      texto: 'El camión nunca llegó a la entrega.',
    });
    for (const n of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, n);
    expect(await comisionEn(s, acuerdo)).toMatchObject({ cobrada: 0, anulada: 0 });
    expect(await s.saldo(ana.id)).toBe(4_400);

    // Con su motivo, y solo el equipo.
    expect((await sinComision(s, acuerdo, 'no')).estado).toBeGreaterThanOrEqual(400);
    const ajeno = await s.yo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/sin-comision`, {
      motivo: 'No llegó la carga',
    });
    expect(ajeno.estado).toBeGreaterThanOrEqual(400);
    expect((await comisionEn(s, acuerdo))?.anulada).toBe(0);

    for (let i = 0; i < 2; i++) {
      const r = await sinComision(s, acuerdo, 'La entrega no ocurrió');
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    }
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'sin_cobro', cobrada: 0, anulada: 1 });
    const { results: auditoria } = await s.m.DB.prepare(
      "SELECT actor_id, antes_json, despues_json FROM auditoria_admin WHERE accion = 'camiones.sin-comision' AND objeto = ?",
    )
      .bind(`camiones_acuerdo:${acuerdo}`)
      .all<{ actor_id: string; antes_json: string; despues_json: string }>();
    // Dos toques, una sola línea.
    expect(auditoria).toHaveLength(1);
    expect(auditoria[0]?.actor_id).toBe(s.admin.id);
    expect(JSON.parse(auditoria[0]!.antes_json)).toMatchObject({ comisionEstado: 'apartada' });
    expect(JSON.parse(auditoria[0]!.despues_json)).toMatchObject({
      comisionEstado: 'sin_cobro',
      motivo: 'La entrega no ocurrió',
    });

    // El equipo resuelve; el conductor vuelve a tocar «Entregado» y arma otro acuerdo: nada la cobra.
    await s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/problema-resuelto`, {
      nota: 'Se habló con los dos',
    });
    const otraVez = await paso(ana, acuerdo, 'entregado');
    expect(otraVez.estado).toBe(200);
    expect(otraVez.datos.acuerdo).toMatchObject({
      comisionEstado: 'sin_cobro',
      comision: 0,
      ganancia: 4_000,
    });
    expect((await proponer(s, ana)).estado).toBe(201);
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'sin_cobro', cobrada: 0, anulada: 1 });
    expect(await s.saldo(ana.id)).toBe(5_000);
    const enPanel = (await s.equipo('GET', '/datos/admin/camiones')).datos.acuerdos.find(
      (a: { id: string }) => a.id === acuerdo,
    );
    expect(enPanel).toMatchObject({ comisionEstado: 'sin_cobro', comisionAnulada: true });
  });

  it('«No cobrar la comisión» de un flete en disputa sin entregar: al entregarlo no vuelve a quedar pendiente ni le ocupa el saldo', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    // Saldo: 10,00 sin crédito. Cada flete lleva 6,00 de comisión: con los dos vivos no le alcanza.
    const ana = await s.camionero('Ana Camionera', 1_000);
    await sql(s, 'INSERT INTO credito_conductor_ciudad (zona_id, limite) VALUES (?, 0)', CCS.id);
    const { acuerdo } = await contratar(s, ana);
    for (const n of ['recogida', 'en-viaje']) await paso(ana, acuerdo, n);
    expect((await proponer(s, ana)).estado).toBe(409);
    const disputa = (enDisputa: boolean) =>
      s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/disputa`, {
        enDisputa,
        motivo: 'Cada uno cuenta una versión',
      });
    await disputa(true);
    expect((await sinComision(s, acuerdo)).estado).toBe(200);
    expect((await proponer(s, ana)).estado).toBe(201);
    await paso(ana, acuerdo, 'entregado');
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'sin_cobro', cobrada: 0, anulada: 1 });
    await disputa(false);
    expect((await proponer(s, ana)).estado).toBe(201);
    expect(await s.saldo(ana.id)).toBe(1_000);
  });

  it('«No cobrar la comisión» no toca una ya cobrada, ni un flete que sigue su curso, ni uno cancelado', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const { acuerdo } = await contratar(s, ana);
    // Sigue su curso y nadie contó un problema: no hay nada que resolver.
    const enCurso = await sinComision(s, acuerdo);
    expect(enCurso.estado).toBe(409);
    expect(enCurso.datos.error).toBe('That haul hasn’t been delivered and isn’t under review.');
    for (const n of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, n);
    const cobrada = async () => {
      const r = await sinComision(s, acuerdo);
      expect(r.estado).toBe(409);
      expect(r.datos.error).toBe(
        'The commission for that haul was already charged. It can’t be returned from here.',
      );
      expect((await comisionEn(s, acuerdo))?.anulada).toBe(0);
      expect(await s.saldo(ana.id)).toBe(4_400);
    };
    await cobrada();
    // El cobro salió y el monto se quedó sin anotar (la base ocupada): tampoco se da por anulada, y la
    // pasada lo anota sin cobrar otra vez.
    await sql(
      s,
      "UPDATE camiones_acuerdos SET comision_cobrada = 0, actualizado_en = datetime('now', '-30 minutes') WHERE id = ?",
      acuerdo,
    );
    await cobrada();
    await pasadaCamiones({} as Env, s.m.DB);
    expect(await comisionEn(s, acuerdo)).toEqual({ estado: 'cobrada', cobrada: 600, anulada: 0 });
    expect(await s.saldo(ana.id)).toBe(4_400);
    const otro = await contratar(s, ana);
    await s.yo('POST', `/datos/camiones/acuerdos/${otro.acuerdo}/cancelar`, {});
    expect((await sinComision(s, otro.acuerdo)).estado).toBe(409);
    expect((await sinComision(s, 'no-existe')).estado).toBe(404);
  });

  /** La petición con el país que pone Cloudflare según la red de la persona. */
  const desde = (s: Escena, pais: string, metodo: string, ruta: string, cuerpo?: unknown) =>
    s.m.llamar(metodo, ruta, cuerpo, s.cliente.token, { 'cf-ipcountry': pais });

  it.each([
    [
      'VE',
      false,
      'El pago se hace en Venezuela, por pago móvil, directo al conductor.',
      'Payment is made in Venezuela, by pago móvil, directly to the driver.',
    ],
    [
      'US',
      true,
      'El pago se hace en Venezuela, por pago móvil, directo al conductor. Puede hacerlo un familiar allá.',
      'Payment is made in Venezuela, by pago móvil, directly to the driver. A relative there can make it.',
    ],
  ])('E · cómo se paga, con el cliente en %s', async (pais, fuera, es, en) => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    await cargarPagoMovilVe(ana);
    // Antes de publicar ya lo sabe.
    expect((await desde(s, pais, 'GET', '/datos/camiones/ciudades')).datos.desdeFuera).toBe(fuera);
    // C-CAMIONES-DICE-VENEZUELA: el inicio también, para que el banner diga dónde están los camiones.
    expect((await desde(s, pais, 'GET', '/datos/servicios')).datos.camiones.desdeFuera).toBe(fuera);
    const p = await proponer(s, ana);
    const acuerdo = p.datos.acuerdo.id as string;
    expect(
      (await desde(s, pais, 'POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`)).estado,
    ).toBe(200);
    for (const x of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, x);
    const aviso = (await avisosDe(s, s.cliente.id, 'camiones_paso')).at(-1);
    expect([aviso?.cuerpo_es, aviso?.cuerpo_en]).toEqual([es, en]);
    // Y al ir a pagar, según dónde esté en ese momento.
    const vivo = await desde(s, pais, 'GET', '/datos/camiones/contratos/vivo');
    expect(vivo.datos.contratos[0]).toMatchObject({ desdeFuera: fuera });
  });

  it('C-CAMIONES-DICE-VENEZUELA: con Camiones encendido, el inicio sin sesión no va a una caché de todos', async () => {
    const s = await escena();
    const cache = async () =>
      (await s.m.llamar('GET', '/datos/servicios')).res.headers.get('cache-control');
    expect(await cache()).toBe('public, max-age=60');
    await s.encender();
    expect(await cache()).toBe('private, max-age=60');
  });

  it('E · sin saber de dónde pide (sin país o red anónima) queda la frase de siempre', async () => {
    const s = await escena();
    await s.encender();
    expect((await s.yo('GET', '/datos/camiones/ciudades')).datos.desdeFuera).toBe(false);
    for (const x of ['XX', 'T1'])
      expect((await desde(s, x, 'GET', '/datos/camiones/ciudades')).datos.desdeFuera).toBe(false);
  });
});

/** Otras ciudades de pruebas de Venezuela, con Camiones encendido, y camiones puestos en cada una. */
const CIUDADES = {
  maturin: { id: 'VE-MON-MATURIN', nombre: 'Maturín', lat: 9.7457, lng: -63.1832 },
  // A unos 65 km de Caracas en línea recta.
  cercana: { id: 'VE-ARA-VICTORIA', nombre: 'La Victoria', lat: 10.2283, lng: -67.3336 },
  valencia: { id: 'VE-CAR-VALENCIA-P', nombre: 'Valencia', lat: 10.162, lng: -68.0077 },
} as const;
type Ciudad = (typeof CIUDADES)[keyof typeof CIUDADES];

async function abrir(s: Escena, z: Ciudad, encendida = true) {
  await sql(
    s,
    `INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 25, 1)`,
    z.id,
    z.nombre,
    z.lat,
    z.lng,
  );
  if (!encendida) return;
  const r = await s.equipo('PUT', `/datos/admin/camiones/zonas/${z.id}`, { activo: true });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  olvidarQuienLoTome(s.m.DB);
}
/** Un camión con base en esa ciudad, desconectado (cuenta el centro de su ciudad). */
async function camioneroEn(s: Escena, z: Ciudad, nombre: string, carroceria = 'camion_350') {
  const c = await s.camionero(nombre, 2_000, carroceria);
  await sql(
    s,
    'UPDATE repartidores SET zona_id = ?, conectado = 0 WHERE usuario_id = ?',
    z.id,
    c.id,
  );
  return c;
}
const ubicar = (s: Escena, c: Camionero, lat: number, lng: number) =>
  sql(
    s,
    "UPDATE repartidores SET conectado = 1, lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    lat,
    lng,
    c.id,
  );
const avisadosDe = async (s: Escena, carga: string) =>
  (
    await s.m.DB.prepare(
      "SELECT conductor_id FROM camiones_avisos WHERE carga_id = ? AND canal = 'aviso'",
    )
      .bind(carga)
      .all<{ conductor_id: string }>()
  ).results
    .map((f) => f.conductor_id)
    .sort();

describe('Bloque 2: a quién le llega una carga', () => {
  it('una carga de Maturín no le llega a un camión de una ciudad lejana', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.maturin);
    const lejos = await s.camionero('Ana Caracas');
    const local = await camioneroEn(s, CIUDADES.maturin, 'Beto Maturín');
    const carga = await s.publicar({ zonaId: CIUDADES.maturin.id });
    expect(await avisadosDe(s, carga)).toEqual([local.id]);
    expect((await cargasDe(lejos)).cargas).toEqual([]);
    expect((await cargasDe(local)).cargas).toHaveLength(1);
    // Conectado y de paso por Maturín, a ese mismo camión de Caracas sí le sirve.
    await ubicar(s, lejos, 9.8, -63.2);
    const otra = await s.publicar({ zonaId: CIUDADES.maturin.id });
    expect(await avisadosDe(s, otra)).toEqual([lejos.id, local.id].sort());
    expect((await cargasDe(lejos)).cargas.map((g: { id: string }) => g.id)).toEqual([otra]);
  });

  it('al camión de una ciudad cercana sí, dentro del radio de Configuración; conectado lejos, no', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.cercana, false);
    const vecino = await camioneroEn(s, CIUDADES.cercana, 'Víctor Vecino');
    const una = await s.publicar();
    expect(await avisadosDe(s, una)).toEqual([vecino.id]);
    // La ve y la contesta aunque Camiones no esté encendido en su propia ciudad.
    const d = await cargasDe(vecino);
    expect(d.abierto).toBe(true);
    expect(d.cargas[0].id).toBe(una);
    expect((await contestar(vecino, una)).estado).toBe(200);
    expect((await vecino.yo('GET', '/datos/conductor/camiones/ficha')).datos.abierto).toBe(true);
    // Conectado de verdad pero en la otra punta del país: manda dónde está hoy.
    await ubicar(s, vecino, CIUDADES.maturin.lat, CIUDADES.maturin.lng);
    expect(await avisadosDe(s, await s.publicar())).toEqual([]);
    // Con el radio más chico, su ciudad ya no queda cerca.
    await sql(s, 'UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', vecino.id);
    await s.equipo('PUT', '/datos/admin/camiones/config', { radioCercaKm: 20 });
    expect(await avisadosDe(s, await s.publicar())).toEqual([]);
  });

  it('dice cuántos de los avisados no son de la ciudad de recogida, en cada respuesta que cuenta avisados', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.cercana);
    const local = await s.camionero('Ana Caracas');
    await camioneroEn(s, CIUDADES.cercana, 'Víctor Vecino');
    const dos = { avisados: 2, avisadosFuera: 1 };
    const p = await s.yo('POST', '/datos/camiones/cargas', CARGA);
    expect(p.datos).toMatchObject(dos);
    const ruta = `/datos/camiones/cargas/${p.datos.id}`;
    const ver = async () => (await s.yo('GET', ruta)).datos;
    expect(await ver()).toMatchObject({ ...dos, carga: dos });
    expect((await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas[0]).toMatchObject(dos);
    // Cambiarla no los cuenta dos veces.
    expect((await s.yo('PUT', ruta, { ...CARGA, queLleva: 'Dos camas' })).datos).toMatchObject(dos);
    // Repetirla: la primera vez y el segundo toque dicen lo mismo.
    await s.yo('POST', `${ruta}/cerrar`);
    for (let i = 0; i < 2; i++)
      expect((await s.yo('POST', `${ruta}/repetir`, { dia: MANANA })).datos).toMatchObject(dos);
    // Dirigida a uno de la ciudad y después abierta a todos: se suma el de fuera.
    const una = await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, camionId: local.camion });
    expect(una.datos).toMatchObject({ avisados: 1, avisadosFuera: 0 });
    const abierta = await s.yo('POST', `/datos/camiones/cargas/${una.datos.id}/abrir`);
    expect(abierta.datos).toMatchObject(dos);
    // Si la recogida pasa a la otra ciudad, el de fuera ahora es el de Caracas.
    await camioneroEn(s, CIUDADES.cercana, 'Wilmer Vecino');
    const otra = await s.yo('PUT', `/datos/camiones/cargas/${una.datos.id}`, {
      ...CARGA,
      zonaId: CIUDADES.cercana.id,
    });
    expect(otra.datos).toMatchObject({ avisados: 3, avisadosFuera: 1 });
  });

  it('al camión con base en el destino, solo con el interruptor encendido', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.maturin);
    const deVuelta = await camioneroEn(s, CIUDADES.maturin, 'Beto Maturín');
    const viaje = {
      entregar: 'Mercado viejo, Maturín',
      entregarLat: CIUDADES.maturin.lat + 0.02,
      entregarLng: CIUDADES.maturin.lng,
    };
    const carga = await s.publicar(viaje);
    expect(await avisadosDe(s, carga)).toEqual([deVuelta.id]);
    expect((await cargasDe(deVuelta)).cargas).toHaveLength(1);
    await s.equipo('PUT', '/datos/admin/camiones/config', { avisarDestino: false });
    expect(await avisadosDe(s, await s.publicar(viaje))).toEqual([]);
  });

  it('con el filtro de kilos en todos los anillos, y sin avisar dos veces a quien cae en dos', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.cercana);
    const chico = await camioneroEn(s, CIUDADES.cercana, 'Chico Cercano', 'pickup');
    const grande = await camioneroEn(s, CIUDADES.cercana, 'Grande Cercano', 'camion_mudanza');
    // La ciudad cercana es además el destino: dos anillos, un solo aviso.
    const carga = await s.publicar({
      pesoKg: 5_000,
      entregarLat: CIUDADES.cercana.lat,
      entregarLng: CIUDADES.cercana.lng,
    });
    expect(await avisadosDe(s, carga)).toEqual([grande.id]);
    expect(await avisosDe(s, grande.id, 'camiones_carga')).toHaveLength(1);
    expect((await cargasDe(chico)).cargas).toEqual([]);
  });

  it('con cero camiones lo dice y ofrece las ciudades más cercanas que sí tienen', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.valencia);
    await abrir(s, CIUDADES.maturin);
    await abrir(s, CIUDADES.cercana);
    await camioneroEn(s, CIUDADES.maturin, 'Beto Maturín');
    const deValencia = await camioneroEn(s, CIUDADES.valencia, 'Vera Valencia');
    const r = await s.yo('POST', '/datos/camiones/cargas', CARGA);
    expect(r.estado).toBe(201);
    expect(r.datos).toMatchObject({ avisados: 0, sinCamiones: true });
    // La cercana no tiene camiones: no se ofrece.
    expect(r.datos.ciudadesCercanas).toEqual([
      {
        zonaId: CIUDADES.valencia.id,
        nombre: CIUDADES.valencia.nombre,
        estado: 'Carabobo',
        camiones: 1,
      },
      {
        zonaId: CIUDADES.maturin.id,
        nombre: CIUDADES.maturin.nombre,
        estado: 'Monagas',
        camiones: 1,
      },
    ]);
    const detalle = (await s.yo('GET', `/datos/camiones/cargas/${r.datos.id}`)).datos;
    expect(detalle.carga.avisados).toBe(0);
    expect(detalle.sinCamiones).toBe(true);
    expect(detalle.ciudadesCercanas).toHaveLength(2);
    // Y a uno de esos le puede avisar directo, aunque su base sea otra ciudad.
    const directo = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      camionId: deValencia.camion,
    });
    expect(directo.estado, JSON.stringify(directo.datos)).toBe(201);
    expect(directo.datos).toMatchObject({ avisados: 1, sinCamiones: false });
    expect((await cargasDe(deValencia)).cargas[0]).toMatchObject({ paraMi: true });
    expect((await contestar(deValencia, directo.datos.id)).estado).toBe(200);
  });

  it('13 · las ciudades con camiones van primero, de más a menos; las demás, después y por nombre', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.maturin);
    await abrir(s, { ...CIUDADES.maturin, id: 'VE-SINA', nombre: 'Acarigua' } as never);
    await abrir(s, { ...CIUDADES.maturin, id: 'VE-SINB', nombre: 'Zaraza' } as never);
    await camioneroEn(s, CIUDADES.maturin, 'Beto Maturín');
    const { ciudades } = (await s.yo('GET', '/datos/camiones/ciudades')).datos;
    expect(ciudades.map((x: { nombre: string }) => x.nombre)).toEqual([
      CIUDADES.maturin.nombre,
      'Acarigua',
      CARACAS,
      'Zaraza',
    ]);
  });

  it('13 · una ciudad cuyo código no dice el estado (VE-CARACAS) nunca sale como «Sin estado»', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, { ...CIUDADES.maturin, id: 'VE-SINESTADO', nombre: 'Caripito' } as never);
    for (const idioma of ['es', 'en']) {
      const r = await s.yo('GET', `/datos/camiones/ciudades?idioma=${idioma}`);
      const suya = r.datos.ciudades.find((x: { id: string }) => x.id === 'VE-SINESTADO');
      expect(suya).toMatchObject({ nombre: 'Caripito', estado: '' });
    }
  });

  it('13 · las ciudades llevan su estado y cuántos camiones tienen', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.maturin);
    await camioneroEn(s, CIUDADES.maturin, 'Beto Maturín');
    await s.camionero('Nino Nuevo', 0, 'camion_cerrado', false);
    expect((await s.yo('GET', '/datos/camiones/ciudades')).datos.ciudades).toEqual([
      {
        id: CIUDADES.maturin.id,
        nombre: CIUDADES.maturin.nombre,
        pais: 'VE',
        lat: CIUDADES.maturin.lat,
        lng: CIUDADES.maturin.lng,
        zonaHoraria: 'America/Caracas',
        estado: 'Monagas',
        camiones: 1,
      },
      {
        id: CCS.id,
        nombre: CARACAS,
        pais: 'VE',
        // C-CAMIONES-CERCA-DE-LA-CIUDAD: con su centro, la app busca las direcciones de ESA ciudad.
        lat: CCS.lat,
        lng: CCS.lng,
        zonaHoraria: 'America/Caracas',
        estado: 'Distrito Capital',
        camiones: 0,
      },
    ]);
  });

  it('15 · la ciudad manda: la carga queda en la ciudad donde de verdad se recoge', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.maturin);
    const r = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      recogerLat: CIUDADES.maturin.lat,
      recogerLng: CIUDADES.maturin.lng,
    });
    expect(r.estado).toBe(201);
    const { id, nombre } = CIUDADES.maturin;
    expect(r.datos.ciudadCorregida).toEqual({ zonaId: id, nombre });
    expect((await s.yo('GET', `/datos/camiones/cargas/${r.datos.id}`)).datos.carga.zonaId).toBe(id);
    // Dentro de la suya no se corrige nada.
    const bien = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      recogerLat: CCS.lat,
      recogerLng: CCS.lng,
    });
    expect(bien.datos.ciudadCorregida).toBeNull();
    // Si en la ciudad verdadera no hay Camiones, se le dice; no se publica en la equivocada.
    await s.equipo('PUT', `/datos/admin/camiones/zonas/${id}`, { activo: false });
    olvidarQuienLoTome(s.m.DB);
    const no = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      recogerLat: CIUDADES.maturin.lat,
      recogerLng: CIUDADES.maturin.lng,
    });
    expect(no.estado).toBe(409);
  });

  it('16 · la carga dice en qué hora se cuenta su día', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar();
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga.zonaHoraria).toBe(
      'America/Caracas',
    );
    expect((await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas[0].zonaHoraria).toBe(
      'America/Caracas',
    );
    expect((await cargasDe(ana)).cargas[0].zonaHoraria).toBe('America/Caracas');
  });
});

describe('Bloque 3: el camionero que vuelve', () => {
  it('17 · ve lo que se perdió: tres como mucho, de siete días, con su motivo y sin escribir en la base', async () => {
    const s = await escena();
    await s.encender();
    await s.equipo('PUT', '/datos/admin/camiones/config', {
      cargasPorClienteDia: 50,
      cargasAbiertasPorCliente: 50,
    });
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const vieja = await s.publicar();
    await sql(
      s,
      "UPDATE camiones_cargas SET estado = 'cerrada', creado_en = datetime('now', '-9 days'), actualizado_en = datetime('now', '-8 days') WHERE id = ?",
      vieja,
    );
    const noQuiso = await s.publicar();
    await ana.yo('POST', `${rutaCarga(noQuiso)}/no-interesa`);
    await s.yo('POST', `/datos/camiones/cargas/${noQuiso}/cerrar`);
    const cerrada = await s.publicar();
    await s.yo('POST', `/datos/camiones/cargas/${cerrada}/cerrar`);
    const vencida = await s.publicar();
    await sql(
      s,
      "UPDATE camiones_cargas SET dia = date('now', '-2 days'), creado_en = datetime('now', '-3 days') WHERE id = ?",
      vencida,
    );
    const { carga: tomada } = await contratar(s, beto);
    const abierta = await s.publicar({ pesoKg: 1_000 });
    const cambios = async () =>
      Number((await s.m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n ?? 0);
    await cargasDe(ana);
    const antes = await cambios();
    const d = await cargasDe(ana);
    expect((await cambios()) - antes).toBe(0);
    expect(d.perdidas.map((p: { id: string; motivo: string }) => [p.id, p.motivo]).sort()).toEqual(
      [
        [tomada, 'tomada'],
        [cerrada, 'vencida'],
        [vencida, 'vencida'],
      ].sort(),
    );
    for (const p of d.perdidas) {
      expect(p.recoger).toBe(CARACAS);
      // Fuera de las ciudades nuestras y sin sector: nunca lo que escribió el cliente (C-CAMIONES-SOLO-SECTOR).
      expect(p.entregar).toBe('Another city');
      expect(p.cuando).toMatch(/^\d{4}-\d{2}-\d{2}/);
      expect(p).toMatchObject({ ciudadRecoger: CARACAS, ciudadEntregar: '' });
      expect(Object.keys(p).sort()).toEqual([
        'ciudadEntregar',
        'ciudadRecoger',
        'cuando',
        'entregar',
        'estabaConectado',
        'id',
        'motivo',
        'recoger',
      ]);
    }
    expect(d.cargas[0]).toMatchObject({ id: abierta, pesoKg: 1_000, camion: { id: ana.camion } });
    expect(d.cargas[0].camion.nombre).not.toBe('');
    // Con una más, siguen siendo tres.
    const cuarta = await s.publicar();
    await s.yo('POST', `/datos/camiones/cargas/${cuarta}/cerrar`);
    expect((await cargasDe(ana)).perdidas).toHaveLength(3);
  });

  it('17 · el precio que mandó y nadie tomó pasa a «ya venció» si la carga vence, se cierra o la toma otro', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Camionero');
    const cerrada = await s.publicar();
    await contestar(ana, cerrada, 18_000);
    // Mientras vale, los dos ven hasta cuándo, y es el mismo momento.
    const mia = (await cargasDe(ana)).cargas[0];
    const suya = (await s.yo('GET', `/datos/camiones/cargas/${cerrada}`)).datos.carga;
    expect(mia.venceEn).toBe(suya.venceEn);
    expect(Date.parse(mia.venceEn)).toBeGreaterThan(Date.now());
    expect((await cargasDe(ana)).perdidas).toEqual([]);
    await s.yo('POST', `/datos/camiones/cargas/${cerrada}/cerrar`);
    // Contestó una que vio en la lista, sin que le llegara el aviso: también se le dice.
    await sql(s, 'DELETE FROM camiones_avisos WHERE carga_id = ?', cerrada);
    // Lo que retiró no es un precio vencido.
    const retirada = await s.publicar();
    await contestar(ana, retirada, 5_000);
    await ana.yo('DELETE', `${rutaCarga(retirada)}/respuesta`);
    await s.yo('POST', `/datos/camiones/cargas/${retirada}/cerrar`);
    const vencida = await s.publicar();
    await contestar(ana, vencida, 21_000);
    await sql(
      s,
      "UPDATE camiones_cargas SET creado_en = datetime('now', '-7 days', '-1 minute') WHERE id = ?",
      vencida,
    );
    const tomada = await s.publicar();
    await contestar(ana, tomada, 25_000);
    await contestar(beto, tomada, 20_000);
    const p = await beto.yo('POST', `${rutaCarga(tomada)}/acuerdo`, tarjeta(20_000));
    expect((await aceptar(s, p.datos.acuerdo.id)).estado).toBe(200);
    const { perdidas } = await cargasDe(ana);
    expect(new Map(perdidas.map((p: { id: string }) => [p.id, p]))).toEqual(
      new Map(
        [
          [cerrada, 'vencida', 18_000],
          [vencida, 'vencida', 21_000],
          [tomada, 'tomada', 25_000],
        ].map(([id, motivo, miPrecio]) => [
          id,
          expect.objectContaining({ motivo, miPrecio, moneda: 'USD', estabaConectado: null }),
        ]),
      ),
    );
    // Quien se la llevó no la ve como vencida.
    expect((await cargasDe(beto)).perdidas.map((p: { id: string }) => p.id)).not.toContain(tomada);
    // Si uno bloquea al otro, tampoco le salen las que ya vencieron.
    expect(
      (await s.yo('POST', `/datos/camiones/cargas/${tomada}/chat/${ana.id}/bloquear`, {})).estado,
    ).toBe(201);
    expect((await cargasDe(ana)).perdidas).toEqual([]);
  });

  it('17 · lo perdido dice si estaba conectado cuando le llegó el aviso, y si no se sabe no lo afirma', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const perder = async () => {
      const carga = await s.publicar();
      await s.yo('POST', `/datos/camiones/cargas/${carga}/cerrar`);
      return carga;
    };
    const conectado = async (carga: string) =>
      (await cargasDe(ana)).perdidas.find((p: { id: string }) => p.id === carga)?.estabaConectado;
    await ubicar(s, ana, CCS.lat, CCS.lng);
    const una = await perder();
    await sql(s, 'UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', ana.id);
    const otra = await perder();
    // Cuenta el momento del aviso, no el de ahora.
    expect([await conectado(una), await conectado(otra)]).toEqual([true, false]);
    // Un aviso de antes de que se anotara: no se sabe.
    await sql(s, 'UPDATE camiones_avisos SET conectado = NULL WHERE carga_id = ?', otra);
    expect(await conectado(otra)).toBeNull();
  });

  it('17 · la carga dice de qué ciudad a qué ciudad va, y su chat trae el peso', async () => {
    const s = await escena();
    await s.encender();
    await abrir(s, CIUDADES.cercana);
    const ana = await s.camionero('Ana Camionera');
    const punto = { entregarLat: CIUDADES.cercana.lat, entregarLng: CIUDADES.cercana.lng };
    const carga = await s.publicar({ ...punto, pesoKg: 750 });
    const deAqui = { ciudadRecoger: CARACAS, ciudadEntregar: CIUDADES.cercana.nombre };
    expect((await cargasDe(ana)).cargas[0]).toMatchObject({ id: carga, ...deAqui });
    await contestar(ana, carga);
    expect((await ana.yo('GET', `${rutaCarga(carga)}/chat`)).datos.carga.pesoKg).toBe(750);
    // Si el cliente cambia el destino, manda el punto nuevo, aunque la app repita la ciudad de antes.
    await s.yo('PUT', `/datos/camiones/cargas/${carga}`, {
      ...CARGA,
      entregarLat: CCS.lat,
      entregarLng: CCS.lng,
      zonaEntregaId: CIUDADES.cercana.id,
    });
    expect((await cargasDe(ana)).cargas[0].ciudadEntregar).toBe(CARACAS);
    const sinPunto = await s.publicar();
    expect((await cargasDe(ana)).cargas[0]).toMatchObject({
      id: sinPunto,
      ciudadRecoger: CARACAS,
      ciudadEntregar: '',
    });
    await sql(s, 'DELETE FROM camiones_respuestas WHERE carga_id = ?', carga);
    await s.yo('POST', `/datos/camiones/cargas/${carga}/cerrar`);
    expect((await cargasDe(ana)).perdidas[0]).toMatchObject({
      id: carga,
      ciudadRecoger: CARACAS,
      ciudadEntregar: CARACAS,
    });
  });

  it('17 · con dos camiones, dice para cuál es', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera', 2_000, 'pickup');
    const beto = await s.camionero('Beto Mudanzas', 2_000, 'camion_mudanza');
    await sql(
      s,
      "UPDATE vehiculos SET conductor_id = ?, creado_en = datetime('now', '+1 minute') WHERE id = ?",
      ana.id,
      beto.camion,
    );
    const pesada = await s.publicar({ pesoKg: 5_000 });
    const ligera = await s.publicar({ pesoKg: 100 });
    const por = new Map(
      (await cargasDe(ana)).cargas.map((g: { id: string; camion: { id: string } }) => [
        g.id,
        g.camion.id,
      ]),
    );
    expect([por.get(pesada), por.get(ligera)]).toEqual([beto.camion, ana.camion]);
  });

  it('18 · la carga nueva suena una vez por el canal más alto, sin el bucle de las ofertas', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    await sql(
      s,
      "INSERT INTO dispositivos (usuario_id, token, plataforma, app, idioma, capacidades) VALUES (?, 'ExponentPushToken[camion]', 'android', 'repartidor', 'es', 'canal-pedido-nuevo,ofertas-bucle')",
      ana.id,
    );
    const mensajes: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (_u: unknown, init?: { body?: unknown }) => {
      const c = JSON.parse(String(init?.body ?? '[]'));
      mensajes.push(...(Array.isArray(c) ? c : [c]));
      return Response.json({ data: [] });
    });
    const carga = await s.publicar();
    const push = mensajes.find((x) => x.to === 'ExponentPushToken[camion]');
    expect(push, JSON.stringify(mensajes)).toMatchObject({
      channelId: 'pedido_nuevo',
      priority: 'high',
      data: { tipo: 'camiones_carga', cargaId: carga },
    });
  });
});

describe('Bloque 4: lo que les falta a las pantallas', () => {
  it('20 · el flete lleva la foto del camión, el peso y las calificaciones de los dos', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar({ pesoKg: 750 });
    await contestar(ana, carga);
    const p = await ana.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta());
    const acuerdo = p.datos.acuerdo.id as string;
    await aceptar(s, acuerdo);
    const suyo = async () =>
      (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos[0];
    const deElla = async () =>
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0];
    expect(await suyo()).toMatchObject({
      fotoCamion: '',
      pesoKg: 750,
      miCalificacion: null,
      calificacionRecibida: null,
    });
    await sql(
      s,
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, fotos) VALUES (?, ?, json_array('camiones/x/aviso-1'))`,
      ana.camion,
      ana.id,
    );
    // Sin aprobar no sale; aprobada por el equipo, sí (C-CAMIONES-GALERIA).
    expect((await suyo()).fotoCamion).toBe('');
    await sql(
      s,
      `INSERT INTO camiones_permisos (id, vehiculo_id, conductor_id, tipo, archivo, clave, estado)
       VALUES ('aviso-1', ?, ?, 'foto', 'image/jpeg', 'camiones/x/aviso-1', 'aprobado')`,
      ana.camion,
      ana.id,
    );
    expect((await suyo()).fotoCamion).toContain(`/datos/camiones/${ana.camion}/fotos/aviso-1`);
    for (const x of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, x);
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/calificar`, { estrellas: 3 });
    // A ciegas: ella sabe que no ha calificado, pero no lo que le pusieron.
    expect(await suyo()).toMatchObject({ miCalificacion: 3, calificacionRecibida: null });
    expect(await deElla()).toMatchObject({ miCalificacion: null, calificacionRecibida: null });
    await ana.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/calificar`, {
      estrellas: 5,
    });
    expect(await suyo()).toMatchObject({ miCalificacion: 3, calificacionRecibida: 5 });
    expect(await deElla()).toMatchObject({ miCalificacion: 5, calificacionRecibida: 3 });
  });

  it('20 · el cliente cambia su carga abierta: pasa el detector de celular y se enteran los que contestaron', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await proponer(s, ana);
    const cambiar = (extra: object = {}) =>
      s.yo('PUT', `/datos/camiones/cargas/${carga}`, { ...CARGA, ...extra });
    const malo = await cambiar({ queLleva: 'Una nevera, llámame al 0412 555 01 01' });
    expect(malo.estado).toBe(422);
    expect(malo.datos.campo).toBe('queLleva');
    expect((await cambiar({ dia: AYER })).estado).toBe(422);
    // Guardar sin cambiar nada no molesta a nadie ni le quita su acuerdo.
    expect((await cambiar()).estado).toBe(200);
    expect(await avisosDe(s, ana.id, 'camiones_cambio')).toEqual([]);
    const r = await cambiar({ queLleva: 'Una nevera y dos camas', pesoKg: 300 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ id: carga, avisados: 1 });
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga).toMatchObject({
      queLleva: 'Una nevera y dos camas',
      pesoKg: 300,
    });
    expect(await avisosDe(s, ana.id, 'camiones_cambio')).toHaveLength(1);
    // La tarjeta de antes tenía los datos viejos: ya no se acepta.
    expect((await aceptar(s, acuerdo)).estado).toBe(409);
    // Contratada, ya no se cambia.
    const p = await ana.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta());
    await aceptar(s, p.datos.acuerdo.id);
    expect((await cambiar()).estado).toBe(409);
  });

  it('20 · el aviso dice quién, de dónde, a dónde y qué día, en los dos idiomas', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    await s.publicar();
    const [a] = await avisosDe(s, ana.id, 'camiones_carga');
    const dia = (idioma: string) =>
      new Date(`${MANANA}T12:00:00Z`)
        .toLocaleDateString(idioma, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        })
        .replace(/^(\p{L}+), (\d)/u, '$1 $2');
    expect(a?.titulo_es).toBe(`Carga nueva en ${CARACAS}`);
    expect(a?.cuerpo_es).toBe(
      `Paula necesita un camión: de ${CARACAS} a Otra ciudad, ${dia('es')}. Entra a divoox.com/cargas y pon tu precio.`,
    );
    expect(a?.titulo_en).toBe(`New load in ${CARACAS}`);
    expect(a?.cuerpo_en).toBe(
      `Paula needs a truck: from ${CARACAS} to Another city, ${dia('en-US')}. Go to divoox.com/cargas and send your price.`,
    );
    expect(JSON.stringify(a)).not.toContain(CELULAR_CAMION);
  });

  it('21 · cada respuesta lleva las estrellas del conductor y cuántas calificaciones', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    for (const x of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, x);
    await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/calificar`, { estrellas: 4 });
    const respuesta = async () => {
      const carga = await s.publicar();
      await contestar(ana, carga);
      return (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.respuestas[0];
    };
    expect(await respuesta()).toMatchObject({ estrellas: null, calificaciones: 0 });
    await ana.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/calificar`, {
      estrellas: 5,
    });
    expect(await respuesta()).toMatchObject({ estrellas: 4, calificaciones: 1 });
  });

  it('22 · el flete dice en qué hora se cuenta su día, en todas sus respuestas', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    // La hora es la de la ciudad de recogida, no la de quien mira.
    await sql(s, "UPDATE zonas SET zona_horaria = 'America/Bogota' WHERE id = ?", CCS.id);
    const { carga, acuerdo } = await proponer(s, ana);
    const chat = `/datos/camiones/cargas/${carga}/chat/${ana.id}`;
    const suyos = [
      (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.acuerdo,
      (await s.yo('GET', chat)).datos.acuerdo,
      (await ana.yo('GET', `${rutaCarga(carga)}/chat`)).datos.acuerdo,
      (await aceptar(s, acuerdo)).datos.acuerdo,
      (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos[0],
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0],
      (await paso(ana, acuerdo, 'recogida')).datos.acuerdo,
    ];
    expect(suyos.map((a) => a?.zonaHoraria)).toEqual(suyos.map(() => 'America/Bogota'));
    expect((await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas[0].zonaHoraria).toBe(
      'America/Bogota',
    );
  });

  it('23 · la carga dice de qué conductor es el acuerdo que espera al cliente, aunque otro sea más nuevo', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const { carga, acuerdo } = await proponer(s, ana);
    const porAceptar = async () =>
      (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.acuerdoPorAceptar;
    const deAna = {
      conductorId: ana.id,
      conductor: 'Ana',
      camion: expect.any(String),
      precio: 4_000,
    };
    // Ni celular, ni apellido, ni nada más que esos cuatro datos.
    expect(await porAceptar()).toEqual(deAna);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`)).estado).toBe(200);
    // Beto manda el suyo después y el cliente le pide un cambio: el que espera es el de Ana.
    await contestar(beto, carga, 3_000);
    const suyo = await beto.yo('POST', `${rutaCarga(carga)}/acuerdo`, tarjeta(3_000));
    await sql(
      s,
      "UPDATE camiones_acuerdos SET creado_en = datetime('now', '-1 hour') WHERE id = ?",
      acuerdo,
    );
    expect(await porAceptar()).toMatchObject({ conductorId: beto.id, precio: 3_000 });
    await s.yo('POST', `/datos/camiones/acuerdos/${suyo.datos.acuerdo.id}/pedir-cambio`, {
      nota: 'Que sea más temprano',
    });
    expect(await porAceptar()).toEqual(deAna);
    // Contratado, ya no espera nada; y una carga sin acuerdos tampoco.
    expect((await aceptar(s, acuerdo)).estado).toBe(200);
    expect(await porAceptar()).toBeNull();
    const sola = await s.publicar();
    expect(
      (await s.yo('GET', `/datos/camiones/cargas/${sola}`)).datos.acuerdoPorAceptar,
    ).toBeNull();
  });

  it('24 · «Mis cargas» trae el precio, el conductor y el camión de la contratada, y nunca pierde un flete vivo', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera', 5_000);
    const vivo = await contratar(s, ana);
    const terminado = await contratar(s, ana);
    for (const p of ['recogida', 'en-viaje', 'entregado', 'pago-recibido'])
      expect((await paso(ana, terminado.acuerdo, p)).estado).toBe(200);
    await sql(s, "UPDATE camiones_cargas SET creado_en = datetime('now', '-3 days')");
    // Treinta cargas más nuevas que esas dos.
    for (let i = 0; i < 30; i++)
      await sql(
        s,
        `INSERT INTO camiones_cargas (id, cliente_id, zona_id, que_lleva, recoger, entregar, dia, estado)
         VALUES (?, ?, ?, 'Cajas', 'Centro', 'La Guaira', ?, 'cerrada')`,
        `nueva-${i}`,
        s.cliente.id,
        CCS.id,
        MANANA,
      );
    const { cargas } = (await s.yo('GET', '/datos/camiones/cargas/mias')).datos;
    expect(cargas).toHaveLength(31);
    // El flete vivo, después de las treinta; el ya pagado se queda atrás.
    const suya = cargas.at(-1);
    expect(suya).toMatchObject({
      id: vivo.carga,
      estado: 'contratada',
      precio: 4_000,
      moneda: 'USD',
      conductor: 'Ana',
      camion: expect.stringMatching(/.+/),
    });
    expect(cargas[0]).toMatchObject({ precio: null, moneda: null, conductor: null, camion: null });
  });

  it('25 · el dueño recibe los puntos de su carga: cambiarla desde otro teléfono no los pierde', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const recoger = { lat: 10.5, lng: -66.9 };
    const entregar = { lat: 10.6, lng: -66.93 };
    const carga = await s.publicar({
      recogerLat: recoger.lat,
      recogerLng: recoger.lng,
      entregarLat: entregar.lat,
      entregarLng: entregar.lng,
    });
    const ver = async () => (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
    const zonaEntrega = (
      await s.m.DB.prepare('SELECT zona_entrega_id AS z FROM camiones_cargas WHERE id = ?')
        .bind(carga)
        .first<{ z: string | null }>()
    )?.z;
    const g = await ver();
    expect(g).toMatchObject({
      puntoRecoger: recoger,
      puntoEntregar: entregar,
      zonaEntregaId: zonaEntrega,
    });
    // Otro teléfono, sin nada recordado: cambia la nota con lo que le dio el servidor.
    const r = await s.yo('PUT', `/datos/camiones/cargas/${carga}`, {
      ...CARGA,
      queLleva: 'Una nevera y dos camas',
      recogerLat: g.puntoRecoger.lat,
      recogerLng: g.puntoRecoger.lng,
      entregarLat: g.puntoEntregar.lat,
      entregarLng: g.puntoEntregar.lng,
      ...(g.zonaEntregaId ? { zonaEntregaId: g.zonaEntregaId } : {}),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await ver()).toMatchObject({
      puntoRecoger: recoger,
      puntoEntregar: entregar,
      zonaEntregaId: zonaEntrega,
    });
    // Los puntos son solo del dueño: el camionero no los recibe y otra cuenta no abre la carga.
    const deElla = JSON.stringify([
      await cargasDe(ana),
      (await ana.yo('GET', `${rutaCarga(carga)}/chat`)).datos,
    ]);
    expect(deElla).toContain(carga);
    expect(deElla).not.toMatch(/punto(Recoger|Entregar)|zonaEntregaId|10\.5\b|66\.9/);
    expect((await ana.yo('GET', `/datos/camiones/cargas/${carga}`)).estado).toBe(404);
    const sinPuntos = await s.publicar();
    expect((await s.yo('GET', `/datos/camiones/cargas/${sinPuntos}`)).datos).toMatchObject({
      puntoRecoger: null,
      puntoEntregar: null,
      zonaEntregaId: null,
    });
  });
});
