import { createHmac } from 'node:crypto';
import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarCacheTarifas } from '../rutas/tarifasWeb';
import {
  hablaDeCarreras,
  hablaDeSuDinero,
  PIDE_EL_DIA,
  PIDE_LA_CUENTA,
  algoDelPasajero,
  contestaElDato,
  noLePagaron,
  hablaDeSuViaje,
  hablaDeUnViajeSuyo,
} from './comprobarTexto';
import { TEMAS_DE_SU_CUENTA, esSenalEscrita } from './herramientas';
import { usarModeloCamila } from './modelo';
import { responderComoEquipo } from './respuestaEquipo';
import { personaPorId } from './memoria';

/**
 * C-CAMILA-COMPRUEBA (23 dic 2026, orden de Richard por Gerencia) — todos los países. Antes de contestar,
 * Camila mira la cuenta de quien escribe. Una prueba por cada punto de la orden y una por cada lección de
 * la bitácora. Meta y el modelo van SIMULADOS; las personas, los montos y los negocios son inventados.
 */
const SECRETO = 'secreto-de-la-app-de-prueba';
const DE = '584121234567';
const ZONA = 'US-FL-MIAMI';
const PUNTO = { lat: 25.78, lng: -80.2 };

afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  olvidarCacheTarifas();
});

type Rol = 'conductor' | 'pasajero' | 'comercio';

/** Una persona que escribe por WhatsApp con su cuenta ligada. Venezuela, salvo que se diga otra cosa. */
async function escenario(rol: Rol, op: { ia?: string } = {}) {
  const env = {
    META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
    META_WHATSAPP_PHONE_ID: '1000000000000001',
    META_APP_SECRET: SECRETO,
    WHATSAPP_HUELLA_SECRETO: 'huella-de-prueba-'.repeat(3),
    DEEPSEEK_API_KEY: op.ia ? 'llave-de-prueba-1234567890' : undefined,
    SITIO_DE_PRUEBAS: 'si',
  };
  const m = mundo(env);
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const alModelo: string[] = [];
  if (op.ia)
    usarModeloCamila(async (_e, p) => {
      alModelo.push(JSON.stringify(p));
      return { partes: [{ text: op.ia! }], entrada: 10, salida: 10 };
    });
  await q(
    "UPDATE zonas SET nombre = ?, pais = 'VE', moneda = 'USD', zona_horaria = 'America/Caracas', activa = 1 WHERE id = ?",
    'Ciudad Inventada',
    ZONA,
  );
  const yo =
    rol === 'conductor'
      ? await conductorDeMoto(m, PUNTO, ZONA)
      : await m.cuenta(rol === 'comercio' ? 'restaurante' : 'cliente', 'Marina Ejemplo');
  await q(
    "UPDATE usuarios SET idioma = 'es', telefono = ?, telefono_canonico = ? WHERE id = ?",
    `+${DE}`,
    DE,
    yo.id,
  );
  // La ficha de Camila nace con el primer mensaje: aquí se crea antes, con su país y su permiso.
  await q(
    "INSERT OR IGNORE INTO camila_personas (id, usuario_id, nombre) VALUES ('p-' || ?1, ?1, 'Marina Ejemplo')",
    yo.id,
  );
  if (rol === 'conductor')
    await q(
      `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador, activa, activa_desde)
       VALUES ('cc-1', ?, 'VE', 'VES', 'pago_movil', 'Banco', 'Marina Ejemplo', '04120000000', 1, datetime('now', '-1 day'))`,
      yo.id,
    );
  await q(
    "UPDATE camila_personas SET idioma = 'es', pais = 'VE', zona_id = ?, permiso_ia = 1, permiso_ia_version = ? WHERE usuario_id = ?",
    ZONA,
    `explicito-${VERSION_PERMISO_IA_CHAT}`,
    yo.id,
  );
  const salidas: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      salidas.push(
        (JSON.parse(String(init.body)) as { text?: { body: string } }).text?.body ?? '(plantilla)',
      );
      return new Response(JSON.stringify({ messages: [{ id: `wamid.s${salidas.length}` }] }));
    }
    return new Response('{}');
  });
  let n = 0;
  const dice = async (body: string, foto = false) => {
    const cuerpo = JSON.stringify({
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messages: [
                  {
                    ...{ id: `wamid.${++n}`, from: DE },
                    ...(foto
                      ? {
                          type: 'image',
                          image: { id: 'm', mime_type: 'image/jpeg', caption: body },
                        }
                      : { type: 'text', text: { body } }),
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const antes = salidas.length;
    const r = await m.crudo('/datos/whatsapp/aviso', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}`,
      },
      body: cuerpo,
    });
    expect(r.status).toBe(200);
    return salidas.slice(antes).join('\n---\n');
  };
  const casos = async () =>
    (
      await m.DB.prepare(
        "SELECT motivo, resumen FROM camila_casos WHERE estado = 'abierto' ORDER BY creado_en",
      ).all<{ motivo: string; resumen: string }>()
    ).results;
  let v = 0;
  /** Un viaje de Moto en la base, tal como queda en producción. */
  const viaje = async (d: {
    cliente: string;
    conductor?: string;
    vehiculo?: string;
    estado: string;
    actor?: string;
    hace?: number;
    pin?: number;
  }) => {
    const id = `op-${++v}-inventada`;
    const general =
      { asignado: 'asignada', conductor_llego: 'asignada', en_curso: 'en_curso' }[d.estado] ??
      { terminado: 'terminada', sin_conductor: 'sin_conductor', buscando: 'buscando' }[d.estado] ??
      'cancelada';
    const hace = `-${d.hace ?? 10} minutes`;
    await q(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general, creado_en, actualizado_en)
       VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`,
      id,
      d.cliente,
      d.conductor ?? null,
      d.vehiculo ?? null,
      ZONA,
      general,
      hace,
      hace,
    );
    await q(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, pin_recogida, pin_requerido, asignado_en)
       VALUES (?, ?, ?, 'k', 25.78, -80.2, 'Calle Secreta 123', 25.79, -80.21, 'Avenida Secreta 456', '4321', ?, CASE WHEN ? THEN datetime('now', ?) END)`,
      id,
      d.estado,
      d.actor ?? 'sistema',
      d.pin ?? 0,
      d.conductor ? 1 : 0,
      hace,
    );
    return id;
  };
  const oferta = (op: string, vehiculo: string, estado: string, hace: number) =>
    q(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en)
       VALUES (?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`,
      op,
      yo.id,
      vehiculo,
      estado,
      `-${hace} minutes`,
      `-${hace} minutes`,
    );
  const libro = (monto: number, concepto: string, referencia: string | null, hace = 5) =>
    q(
      `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
       VALUES (?, ?, 'prepago', 'VE', 'USD', ?, ?, ?, datetime('now', ?))`,
      `mov-${++v}`,
      yo.id,
      monto,
      concepto,
      referencia,
      `-${hace} minutes`,
    );
  return {
    ...{ m, env, q, yo, dice, casos, viaje, oferta, libro, alModelo, salidas },
    vehiculo: (yo as { vehiculo?: string }).vehiculo ?? '',
  };
}

describe('C-CAMILA-COMPRUEBA, punto 1: «no me llegan carreras»', () => {
  it('lección 1: con una versión menor que la mínima dice que su app es vieja y que la actualice en Google Play', async () => {
    const e = await escenario('conductor');
    await e.q(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app, version) VALUES ('t1', ?, 'android', 'repartidor', '0.1.90')",
      e.yo.id,
    );
    await e.q(
      "INSERT INTO versiones_app (app, ultima, minima) VALUES ('repartidor', '0.1.164', '0.1.164')",
    );
    const r = await e.dice('No me llegan carreras');
    expect(r).toContain('Tu app de Divoox Driver es vieja');
    expect(r).toContain('Actualízala en Google Play');
    expect(await e.casos()).toEqual([]);
  });

  it('lecciones 2 y 3: «cuatro días conectado y no me sonó» con ofertas vencidas: cuántas, a qué hora, volumen y batería', async () => {
    const e = await escenario('conductor');
    const otra = await e.m.cuenta('cliente', 'Persona Ajena');
    for (const hace of [30, 60, 90])
      await e.oferta(
        await e.viaje({ cliente: otra.id, estado: 'sin_conductor', hace }),
        e.vehiculo,
        'vencida',
        hace,
      );
    const r = await e.dice('Tengo cuatro días conectado y no me ha sonado ninguna carrera');
    expect(r).toContain('sí te salieron 3 carreras');
    expect(r).toContain('3 se vencieron');
    expect(r).toMatch(/a las \d{1,2}:\d{2}/);
    expect(r).toContain('Cada una dura pocos segundos');
    expect(r).toContain('volumen alto y la app a la vista');
    expect(r).toContain('Sin restricciones');
    // Nada de quien pidió: ni nombre ni dirección.
    expect(r).not.toMatch(/Persona Ajena|Secreta/);
  });

  it('lección 4: «me sale ajustar mi ubicación» y la ubicación sí llega: lo dice y pide batería, permiso y precisión', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('Me sale ajustar mi ubicación');
    expect(r).toContain('Tu ubicación sí nos está llegando');
    expect(r).toContain('Permitir todo el tiempo');
    expect(r).toContain('Ubicación precisa');
    expect(r).toContain('Sin restricciones');
  });

  it('desconectado: le dice que aparece desconectado y qué tocar, aunque diga que está conectado', async () => {
    const e = await escenario('conductor');
    await e.q('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', e.yo.id);
    await e.q(
      "INSERT INTO historial_conexion (conductor_id, evento, motivo, origen) VALUES (?, 'desconectado', 'sin_senal', 'servidor')",
      e.yo.id,
    );
    const r = await e.dice('Estoy conectado y no me llega ningún viaje');
    expect(r).toContain('apareces desconectado');
    expect(r).toContain('dejó de llegarnos la señal de tu teléfono');
    expect(r).toContain('desliza para conectarte');
    // Con respeto: nunca lo acusa.
    expect(r).not.toMatch(/mentira|mientes|falso|no es cierto/i);
  });

  it('todo en regla y sin ofertas: dice que está listo y que en su ciudad no hubo pedidos', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('No me llegan carreras');
    expect(r).toContain('Revisé tu cuenta y está lista');
    expect(r).toContain('no hubo pedidos de viaje en Ciudad Inventada');
  });
});

describe('C-CAMILA-COMPRUEBA, punto 2: el viaje del pasajero', () => {
  const conConductor = async (e: Awaited<ReturnType<typeof escenario>>) =>
    conductorDeMoto(e.m, PUNTO, ZONA);

  it('lección 8: «no ha llegado» con viaje en curso: en qué va su conductor y con qué botones hablarle', async () => {
    const e = await escenario('pasajero');
    const c = await conConductor(e);
    await e.viaje({ cliente: e.yo.id, conductor: c.id, vehiculo: c.vehiculo, estado: 'asignado' });
    const r = await e.dice('No ha llegado, no lo veo');
    expect(r).toContain('Tu conductor aceptó hace 10 minutos y va hacia ti');
    expect(r).toContain('«Llamar»');
    expect(r).toContain('«Escribirle al conductor»');
    // Nada de la otra persona ni del trayecto.
    expect(r).not.toMatch(/Conductor Moto|Secreta|25\.78/);
  });

  it('lección 7: «cancelé, demora mucho»: reconoce la espera y dice que no se le cobró nada', async () => {
    const e = await escenario('pasajero');
    await e.viaje({ cliente: e.yo.id, estado: 'cancelado', actor: 'cliente' });
    const r = await e.dice('Cancelé porque demora mucho el conductor');
    expect(r).toMatch(/Lamento esa espera|cancelado desde tu cuenta/);
    expect(r).toContain('No se te cobró nada ni debes nada por ese viaje');
    const s = await escenario('pasajero');
    await s.viaje({ cliente: s.yo.id, estado: 'cancelado', actor: 'cliente' });
    expect(await s.dice('26 minutos, no puedo esperar tanto')).toContain('Lamento esa espera');
  });

  it('lección 7: si quedó un cargo, dice el monto y lo pasa al equipo; no promete devolverlo', async () => {
    const e = await escenario('pasajero');
    const id = await e.viaje({ cliente: e.yo.id, estado: 'cancelado', actor: 'cliente' });
    await e.q(
      "INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda) VALUES ('d1', ?, ?, 'cancelacion', 80, 'USD')",
      e.yo.id,
      id,
    );
    const r = await e.dice('El conductor canceló mi viaje');
    expect(r).toContain('quedó un cargo pendiente de $0.80');
    expect(r).not.toMatch(/devolv|reembols/i);
    const [caso] = await e.casos();
    expect(caso?.motivo).toBe('dinero');
    expect(caso?.resumen).toContain('Comprobado:');
  });

  it('lección 9: «no solicité eso»: qué pedido salió y a qué hora, pregunta y abre caso', async () => {
    const e = await escenario('pasajero');
    await e.viaje({ cliente: e.yo.id, estado: 'cancelado', actor: 'cliente' });
    const r = await e.dice('Yo no solicité eso');
    expect(r).toMatch(/un viaje de Moto pedido hoy a las|un viaje de Moto pedido ayer a las/);
    expect(r).toContain('¿Alguien más usa tu teléfono o tu cuenta?');
    expect(await e.casos()).toHaveLength(1);
  });

  it('lección 10: «el viaje se hizo, pagué en efectivo» y el conductor lo soltó: no debe nada, pregunta y caso de dinero', async () => {
    const e = await escenario('pasajero');
    const id = await e.viaje({ cliente: e.yo.id, estado: 'sin_conductor' });
    await e.q(
      "INSERT INTO eventos_operacion (operacion_id, tipo, estado_nuevo, actor_rol) VALUES (?, 'transicion', 'buscando', 'conductor')",
      id,
    );
    const r = await e.dice('El viaje sí se hizo, le pagué en efectivo al conductor');
    expect(r).toContain('un conductor que lo tomó y después lo soltó');
    expect(r).toContain('ni debes nada por ese viaje');
    expect(r).toContain('¿Te llevó el mismo conductor');
    const [caso] = await e.casos();
    expect(caso?.motivo).toBe('dinero');
    expect(caso?.resumen).toContain('soltado por el conductor');
  });

  it('lección 13: «no estaba en el sitio, pero la carrera sí se hizo»: qué marcó el conductor, no debe nada y caso', async () => {
    const e = await escenario('pasajero');
    await e.viaje({ cliente: e.yo.id, estado: 'no_show', actor: 'conductor' });
    const r = await e.dice('Me aparece que no estaba en el sitio pero la carrera sí se hizo');
    expect(r).toContain('el conductor marcó que llegó y no te encontró en el punto');
    expect(r).toContain('ni debes nada');
    expect((await e.casos())[0]?.motivo).toBe('dinero');
  });

  it('lección 11: «no recibí el código de 4 dígitos»: el viaje ya no necesita código, con viaje y sin él', async () => {
    const e = await escenario('pasajero');
    const sin = await e.dice('No recibí el código de 4 dígitos para el viaje');
    expect(sin).toContain('El viaje ya no necesita código');
    const c = await conConductor(e);
    await e.viaje({ cliente: e.yo.id, conductor: c.id, vehiculo: c.vehiculo, estado: 'asignado' });
    const con = await e.dice('El conductor me pide el código del viaje');
    expect(con).toContain('Tu viaje no necesita código');
    // El código para entrar o confirmar el celular es otra cosa.
    expect(hablaDeSuViaje('No me llega el código para confirmar mi cuenta')).toBeNull();
  });

  it('punto 4: si no hay ningún viaje, lo dice con respeto y pregunta; no lo da por cierto', async () => {
    const e = await escenario('pasajero');
    const r = await e.dice('Me cancelaron el viaje');
    expect(r).toContain('no veo ningún viaje ni pedido tuyo');
    expect(r).toContain('¿Lo pediste desde otra cuenta');
    expect(r).not.toMatch(/mentira|mientes|falso|no es cierto/i);
  });
});

describe('C-CAMILA-COMPRUEBA, punto 3: el dinero', () => {
  it('lección 12: «me descontó y no tuve carrera»: hora, monto y lo que volvió; si no volvió, caso con lo comprobado', async () => {
    const e = await escenario('conductor');
    await e.libro(500, 'recarga', 'compra:1', 600);
    await e.libro(-45, 'reserva_viaje:ride', `reserva_viaje:op-x:${e.yo.id}`, 60);
    await e.libro(
      45,
      'devolucion_viaje:cancelado_por_pasajero',
      `reserva_viaje:op-x:${e.yo.id}:v`,
      50,
    );
    const r = await e.dice('Me descontó del saldo y no tuve ninguna carrera');
    expect(r).toContain('$0.45');
    expect(r).toContain('volvieron completos');
    expect(r).toMatch(/a las \d{1,2}:\d{2}/);
    // Todo volvió: no hace falta nadie.
    expect(await e.casos()).toEqual([]);
    // Un viaje que no quedó hecho y cuya comisión no volvió: lo decide una persona.
    const otra = await e.m.cuenta('cliente', 'Persona Ajena');
    const op = await e.viaje({ cliente: otra.id, estado: 'cancelado', actor: 'cliente' });
    await e.libro(-60, 'reserva_viaje:ride', `reserva_viaje:${op}:${e.yo.id}`, 9);
    const dos = await e.dice('Me quitaron 60 de comisión y no tuve ninguna carrera');
    expect(dos).toContain('comisión de $0.60');
    expect(dos).not.toMatch(/te (los |lo )?(devolvemos|vamos a devolver)/);
    const [caso] = await e.casos();
    expect(caso?.motivo).toBe('dinero');
    expect(caso?.resumen).toContain('Comprobado:');
  });

  it('la recarga: pendiente dice que está en revisión; rechazada, el motivo', async () => {
    const e = await escenario('conductor');
    const recarga = (id: string, estado: string, motivo: string | null, hace: number) =>
      e.q(
        `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, referencia, banco_origen, captura, estado, motivo, creado_en)
         VALUES (?, ?, ?, 'ag', 500, 'USD', ?, '0102', 'c', ?, ?, datetime('now', ?))`,
        id,
        e.yo.id,
        ZONA,
        `REF${id}`,
        estado,
        motivo,
        `-${hace} minutes`,
      );
    await recarga('1', 'rechazada', 'La referencia no coincide', 200);
    expect(await e.dice('No me ha llegado la recarga')).toContain('La referencia no coincide');
    await recarga('2', 'pendiente', null, 10);
    expect(await e.dice('¿Qué pasó con mi recarga? No aparece')).toContain('está en revisión');
  });

  it('el retiro: pendiente dice que todavía no ha salido', async () => {
    const e = await escenario('conductor');
    await e.q(
      `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
       VALUES ('r1', ?, ?, 'VE', 'USD', 1200, '0102', 'V00000000', '04120000000')`,
      e.yo.id,
      ZONA,
    );
    const r = await e.dice('No me ha llegado el retiro');
    expect(r).toContain('Tu retiro de $12.00');
    expect(r).toContain('todavía no ha salido');
    // Los datos de la cuenta no se repiten en el chat.
    expect(r).not.toMatch(/V00000000|04120000000/);
  });

  it('lección 20: «¿cómo recargo para poder trabajar?»: primero lo que ya tiene; sin pago móvil, que no transfiera', async () => {
    const e = await escenario('conductor');
    await e.libro(100, 'regalo_nuevo', 'regalo:1');
    const r = await e.dice('¿Cómo hago para recargar para poder trabajar?');
    expect(r).toContain('Ya tienes $1.00 en tu saldo para trabajar');
    expect(r).toContain('no necesitas recargar para empezar');
    expect(r).toContain('no transfieras a ningún número');
    expect(r).toContain('Escríbeme cuando te quede poco');
    expect(await e.casos()).toEqual([]);
  });

  it('no mueve dinero: después de las tres preguntas el libro queda igual', async () => {
    const e = await escenario('conductor');
    await e.libro(100, 'regalo_nuevo', 'regalo:1');
    const suma = async () =>
      e.m.DB.prepare('SELECT COUNT(*) AS n, SUM(monto) AS s FROM libro').first();
    const antes = await suma();
    await e.dice('No me ha llegado el regalo');
    await e.dice('Me quitaron saldo sin tener carrera');
    await e.dice('No me ha llegado el retiro');
    expect(await suma()).toEqual(antes);
  });
});

describe('C-CAMILA-COMPRUEBA: lo que se contesta con textos revisados', () => {
  it('lección 5: «¿y en carro?» y «¿tarifa mínima?» seguidas: cada una con el mínimo de SU servicio', async () => {
    const e = await escenario('pasajero');
    await e.q(
      "INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('moto', 1), ('carro', 1)",
    );
    await e.q(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('pasajeros_pais:VE', ?)",
      JSON.stringify({
        servicios: ['moto', 'carro'],
        solicitudMarca: 'solicitud de prueba',
        abiertoPor: 'prueba',
        abiertoEn: '2026-11-16',
      }),
    );
    for (const [s, minimo] of [
      ['moto', 100],
      ['carro', 300],
    ] as const) {
      await e.q(
        `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES (?, ?, 'disponible')
           ON CONFLICT DO UPDATE SET estado = 'disponible'`,
        s,
        ZONA,
      );
      await e.q("UPDATE servicios SET estado = 'disponible' WHERE id = ?", s);
      await e.q('DELETE FROM tarifas_viaje WHERE servicio_id = ? AND zona_id = ?', s, ZONA);
      await e.q(
        `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
           por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo, de_prueba)
         VALUES (?, ?, ?, 'USD', 50, 20, 5, ?, 120, 0, 120, 0, 0, 10000, 5, 0)`,
        `tar-${s}`,
        s,
        ZONA,
        minimo,
      );
    }
    // Su ficha no tiene ciudad: sale de su último viaje.
    await e.viaje({ cliente: e.yo.id, estado: 'terminado', hace: 300 });
    const moto = await e.dice('¿Cuánto cuesta una moto?');
    expect(moto).toContain('Un viaje en Moto en Ciudad Inventada cuesta como mínimo');
    const carro = await e.dice('¿Y en carro?');
    expect(carro).toContain('Un viaje en Carro en Ciudad Inventada cuesta como mínimo');
    expect(carro).toContain('lo ves en la app antes de pedir');
    // La segunda pregunta seguida también se contesta: nunca queda callada.
    expect(await e.dice('¿Tarifa mínima?')).toContain('Es lo mismo que te acabo de escribir');
  });

  it('lección 6: el pasajero que pregunta cómo paga: al conductor, al llegar; no recarga nada', async () => {
    const e = await escenario('pasajero');
    // Todavía sin ciudad ni país en su ficha: el país sale del número con el que escribe.
    await e.q(
      "UPDATE camila_personas SET pais = '', telefono = ? WHERE usuario_id = ?",
      DE,
      e.yo.id,
    );
    for (const t of ['¿Cómo pago cuando agarre la carrera?', '¿Cómo pago a la aplicación?']) {
      const r = await e.dice(t);
      expect(r, t).toMatch(/Le pagas directo a tu conductor|Es lo mismo que te acabo de escribir/);
      expect(r, t).not.toContain('punto de venta');
    }
  });

  it('cortes de pago: el pasajero le paga directo al conductor; no hay cortes', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('¿Cuándo son los cortes de pago?');
    expect(r).toContain('No hay cortes de pago');
    expect(r).toContain('el pasajero te paga directo a ti');
  });

  it('lecciones 14 y 18: uniforme, camisa, bolso, casco y calcomanía, sin caso y sin «ya les pasé tu pregunta»', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('¿Dan uniforme?');
    expect(r).toContain('la app no te pide uniforme, bolso ni calcomanía');
    expect(r).toContain('divoox.com/es/brand');
    expect(r).toContain('Todo para la imprenta');
    expect(r).toContain('negra, de manga larga');
    expect(r).toContain('una sola de muestra');
    expect(r).toContain('Tu Gerente de Zona te dice');
    expect(r).not.toMatch(/ya les pasé|lo confirma el equipo/);
    expect(await e.casos()).toEqual([]);
    const s = await escenario('conductor');
    expect(await s.dice('Quiero mandar a hacer las camisas')).toContain('divoox.com/es/brand');
  });

  it('lección 15: «no consigo dónde mandar los papeles» desde la app de pedir: en Divoox Driver, «Empieza a repartir»', async () => {
    const e = await escenario('pasajero');
    const r = await e.dice('No consigo dónde mandar los papeles');
    expect(r).toContain('Divoox Driver');
    expect(r).toContain('«Empieza a repartir»');
  });

  it('lecciones 16 y 19: «solo sale Restaurante» y «es licorería»: qué está abierto hoy, que no se registre mal, y queda anotado', async () => {
    const e = await escenario('comercio');
    const uno = await e.dice('Solo me sale la opción de Restaurante');
    expect(uno).toContain('se registra: Restaurante');
    expect(uno).toContain('¿Qué vende tu negocio?');
    const dos = await e.dice('Es licorería');
    expect(dos).toContain('Licorería todavía no está abierto');
    expect(dos).toContain('No te registres como restaurante');
    const casos = await e.casos();
    expect(casos).toHaveLength(1);
    expect(casos[0]?.resumen).toContain('Licorería');
  });

  it('lección 17: «¿cómo se mueve?» en una ciudad abierta: nunca dice que no tiene servicio', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('¿Cómo se mueve la cosa en Ciudad Inventada? No me llegan carreras');
    expect(r).not.toMatch(/no tiene servicio|todavía no hay viajes/);
  });
});

describe('C-CAMILA-COMPRUEBA: los límites', () => {
  it('solo mira la cuenta ligada: el viaje de otra persona no aparece', async () => {
    const e = await escenario('pasajero');
    const otra = await e.m.cuenta('cliente', 'Persona Ajena');
    await e.viaje({ cliente: otra.id, estado: 'cancelado', actor: 'cliente' });
    expect(await e.dice('Me cancelaron el viaje')).toContain('no veo ningún viaje ni pedido tuyo');
  });

  it('mirar no escribe: solo cambian la conversación y, si toca, el caso', async () => {
    const e = await escenario('conductor');
    await e.libro(100, 'regalo_nuevo', 'regalo:1');
    const tablas = (
      await e.m.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      ).all<{ name: string }>()
    ).results.map((t) => t.name);
    const foto = async () => {
      const f: Record<string, string> = {};
      for (const t of tablas)
        f[t] = JSON.stringify((await e.m.DB.prepare(`SELECT * FROM "${t}"`).all()).results);
      return f;
    };
    // La primera pasada crea lo de siempre (caché, contadores del día); se mide la segunda.
    await e.dice('No me llegan carreras');
    const antes = await foto();
    await e.dice('No me ha llegado el regalo');
    const despues = await foto();
    const cambio = tablas.filter((t) => antes[t] !== despues[t]).sort();
    expect(
      cambio.filter((t) => !/^camila_|^soporte_|^config$|^whatsapp|^limites|^intentos/.test(t)),
    ).toEqual([]);
  });

  it('lo comprobado no llega al proveedor: ni al contestarlo ni en el historial de la siguiente pregunta', async () => {
    const e = await escenario('conductor', { ia: 'Claro, te explico.' });
    await e.libro(137, 'recarga', 'compra:1');
    const r = await e.dice('No me ha llegado el retiro');
    expect(r).toContain('$1.37');
    expect(e.alModelo).toEqual([]);
    await e.dice('¿Cómo cambio la foto de mi vehículo en la aplicación de conductores?');
    expect(e.alModelo.length).toBeGreaterThan(0);
    expect(e.alModelo.join('\n')).not.toContain('1.37');
  });

  it('dentro de la app, con permiso, lo comprobado tampoco viaja en el historial', async () => {
    const e = await escenario('conductor', { ia: 'Claro, te explico.' });
    await e.libro(137, 'recarga', 'compra:1');
    const enApp = async (texto: string) =>
      (await e.m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'web' }, e.yo.token)).datos
        .respuesta as string;
    expect(await enApp('No me ha llegado el retiro')).toContain('$1.37');
    await enApp('¿Cómo cambio la foto de mi vehículo en la aplicación de conductores?');
    const todo = e.alModelo.join('\n');
    // Sí hay historial (la prueba mira algo de verdad), pero esa respuesta va omitida.
    expect(todo).toContain('No me ha llegado el retiro');
    expect(todo).toContain('[respuesta omitida]');
    expect(todo).not.toContain('1.37');
  });

  it('si insiste con lo mismo, el caso se abre con lo ya comprobado', async () => {
    const e = await escenario('pasajero');
    await e.dice('Me cancelaron el viaje');
    expect(await e.casos()).toEqual([]);
    const r = await e.dice('Que me cancelaron mi viaje, le digo');
    expect(r).toContain('le pasé tu caso a nuestro equipo');
    expect((await e.casos())[0]?.resumen).toContain('Comprobado:');
  });

  it('las palabras: lo que es de cada cosa y lo que no', () => {
    expect(hablaDeCarreras('No me llega el código')).toBeNull();
    expect(hablaDeCarreras('No me deja conectarme')).toBe('no_conecta');
    expect(hablaDeSuViaje('¿Cómo cancelo mi pedido?')).toBe('como_cancelo');
    expect(hablaDeSuDinero('¿Cuánto cuesta una moto?')).toBe(false);
  });
});

describe('C-CAMILA-COMPRUEBA: la puerta del equipo no deja a nadie sin respuesta', () => {
  const persona = async (e: Awaited<ReturnType<typeof escenario>>) => {
    const f = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(e.yo.id)
      .first<{ id: string }>();
    return (await personaPorId(e.m.DB, f!.id))!;
  };
  const contesta = async (
    e: Awaited<ReturnType<typeof escenario>>,
    texto: string,
    autor = 'puerta:gerencia',
  ) =>
    responderComoEquipo(
      { ...e.env, DB: e.m.DB } as unknown as Env,
      e.m.DB,
      await persona(e),
      texto,
      autor,
    );

  it('el equipo contestó por la puerta y la persona responde: Camila sigue el hilo', async () => {
    const e = await escenario('conductor');
    await e.dice('Hola');
    await contesta(e, 'Tu moto ya está aprobada.');
    expect((await persona(e)).humano_hasta).toBeNull();
    expect(await e.dice('No me llegan carreras')).toContain('Revisé tu cuenta');
  });

  it('si el equipo le hizo una pregunta, lo que contesta vuelve al equipo con su caso', async () => {
    const e = await escenario('conductor');
    await e.dice('Hola');
    await contesta(e, '¿De qué color es tu moto?');
    const r = await e.dice('Azul con blanco');
    expect(r).toContain('Gracias por contestar');
    expect((await e.casos())[0]?.resumen).toContain('Azul con blanco');
  });

  it('desde el panel sigue la pausa de 12 horas, y la puerta no le quita el hilo a esa persona', async () => {
    const e = await escenario('conductor');
    await e.dice('Hola');
    await contesta(e, 'Te atiendo yo.', 'usuario-del-panel');
    const hasta = (await persona(e)).humano_hasta;
    expect(hasta).not.toBeNull();
    await contesta(e, 'Un dato más.');
    expect((await persona(e)).humano_hasta).toBe(hasta);
    expect(await e.dice('No me llegan carreras')).toBe('');
  });
});

describe('C-CAMILA-COMPRUEBA: la segunda pregunta seguida', () => {
  it('otra pregunta con la misma respuesta no queda callada; el mismo texto sin pregunta no se repite', async () => {
    const e = await escenario('conductor');
    expect(await e.dice('¿Dan uniforme?')).toContain('la app no te pide uniforme');
    expect(await e.dice('¿Y chaleco?')).toContain('Es lo mismo que te acabo de escribir arriba');
    expect(await e.dice('Chaleco')).toBe('');
  });
});

/**
 * Los trece fallos que encontró el dueño del módulo (23 dic 2026), con su frase exacta. Regla de fondo:
 * lo que Camila no vio no lo niega, y una pregunta o un «todo bien» no es una queja.
 */
describe('C-CAMILA-COMPRUEBA: los trece fallos de la revisión del dueño', () => {
  it('1: «mi restaurante, vendo comida y también agua» recibe los pasos de siempre, no un «no te registres»', async () => {
    const e = await escenario('pasajero');
    for (const frase of [
      'Quiero registrar mi restaurante, vendo comida y también agua, ¿cómo hago?',
      '¿Cómo registro mi restaurante en su tienda de aplicaciones?',
    ])
      expect(await e.dice(frase)).not.toMatch(/No te registres|todavía no está abierto/);
    expect(await e.casos()).toEqual([]);
    // Con solo el suyo, y cerrado, se le sigue diciendo claro.
    expect(await e.dice('Solo me sale restaurante y lo mío es una licorería')).toContain(
      'No te registres como restaurante',
    );
  });

  it('2: el conductor dice «el cliente no llegó»: se mira su viaje, nunca los pedidos de su ciudad', async () => {
    const e = await escenario('conductor');
    expect(await e.dice('El cliente no llegó')).not.toMatch(/no hubo pedidos|estás conectado/i);
    const otra = await e.m.cuenta('cliente', 'Persona Ajena');
    const op = await e.viaje({
      cliente: otra.id,
      conductor: e.yo.id,
      vehiculo: e.vehiculo,
      estado: 'no_show',
      hace: 15,
    });
    await e.q(
      `INSERT INTO asignaciones_operacion (operacion_id, conductor_id, vehiculo_id, clave, inicio, fin, resultado)
       VALUES (?, ?, ?, 'k-1', datetime('now', '-15 minutes'), datetime('now', '-2 minutes'), 'no_show')`,
      op,
      e.yo.id,
      e.vehiculo,
    );
    expect(await e.dice('El pasajero no llegó')).toContain('el pasajero no se presentó');
    expect(await e.dice('Me quitaron la carrera')).toContain('Tu último viaje de Moto');
  });

  it('3: una comisión de comida, una venta anulada o un ajuste se ven, y lo que no se explica solo va al equipo', async () => {
    const e = await escenario('conductor');
    await e.libro(500, 'recarga_agente', 'venta-agente:1', 60);
    await e.libro(-150, 'reserva_comision', 'reserva:ped-1:1:prepago', 40);
    const r = await e.dice('Me descontaron del saldo y no hice nada');
    expect(r).toContain('$1.50');
    expect(r).toContain('comisión de un pedido');
    expect(r).not.toContain('no veo ningún descuento');
    await e.libro(-300, 'recarga_agente_anulada', 'venta-agente-anulada:1', 5);
    const dos = await e.dice('Me quitaron el saldo');
    expect(dos).toContain('$3.00');
    expect(dos).toContain('se anuló una recarga');
    const [caso] = await e.casos();
    expect(caso?.motivo).toBe('dinero');
    expect(caso?.resumen).not.toContain('sin descuentos');
  });

  it('3: si no se ve ningún descuento y la persona dice que sí, lo mira una persona', async () => {
    const e = await escenario('conductor');
    expect(await e.dice('Me descontaron del saldo y no hice nada')).toContain('no veo ningún');
    expect((await e.casos()).map((c) => c.motivo)).toEqual(['dinero']);
  });

  it('4: «¿cuánto debo?» con un cargo en revisión: no dice que no debe nada', async () => {
    const e = await escenario('pasajero');
    expect(await e.dice('¿Cuánto debo?')).toContain('No debes nada');
    const op = await e.viaje({ cliente: e.yo.id, estado: 'cancelado', actor: 'cliente', hace: 60 });
    await e.q(
      "INSERT INTO llegadas_viaje (operacion_id, cargo_motivo, cargo_monto, cargo_moneda, cargo_estado) VALUES (?, 'cancelacion', 100, 'USD', 'revision')",
      op,
    );
    const r = await e.dice('¿Tengo una deuda?');
    expect(r).not.toContain('No debes nada');
    expect(r).toContain('en revisión');
  });

  it.each([
    ['le di efectivo al chofer y no me dio vuelto', 'dinero'],
    ['el motorizado se fue con mi paquete', 'ayuda'],
    ['dejé mi bolso en el carro', 'ayuda'],
  ])('5: «%s»: nunca «no tienes nada pendiente», y va al equipo', async (frase, motivo) => {
    for (const conViaje of [true, false]) {
      const e = await escenario('pasajero');
      if (conViaje) await e.viaje({ cliente: e.yo.id, estado: 'terminado', hace: 40 });
      expect(await e.dice(frase)).not.toMatch(/nada pendiente|desde otra cuenta/);
      expect((await e.casos()).map((c) => c.motivo)).toEqual([motivo]);
    }
  });

  it('6: una frase normal no es una queja', () => {
    for (const frase of [
      'El conductor me dejó en mi casa, todo bien, gracias',
      '¿Qué pasa si el conductor cancela?',
      'si cancelo el viaje me cobran?',
      'what happens if the driver cancels',
      'mi moto se fue al taller',
      'perdí mi teléfono y no puedo entrar a mi cuenta',
      'se quedó el teléfono pegado',
      'I did not change my password',
    ])
      expect([frase, hablaDeSuViaje(frase)]).toEqual([frase, null]);
    for (const frase of [
      'no me deja iniciar sesion',
      'no puedo completar mi registro',
      'no me lleguen mas notificaciones',
    ])
      expect([frase, hablaDeUnViajeSuyo(frase), hablaDeCarreras(frase)]).toEqual([
        frase,
        false,
        null,
      ]);
    // Las de verdad se siguen entendiendo.
    expect(hablaDeSuViaje('el conductor me dejó botado')).toBe('cancelado');
    expect(hablaDeSuViaje('el conductor se fue sin mi')).toBe('cancelado');
    expect(hablaDeUnViajeSuyo('no me deja finalizar el viaje')).toBe(true);
  });

  it('6: no encontrar nada no cuenta como resuelto: el caso «no supe» sigue abierto', async () => {
    const e = await escenario('pasajero');
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(e.yo.id)
      .first<string>('id');
    await e.q(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('k1', ?, 'algo', 'no_supo')",
      id,
    );
    expect(await e.dice('Mi conductor no llega')).toContain('no veo ningún viaje');
    expect(await e.casos()).toHaveLength(1);
  });

  it('7: la recarga por código o con tarjeta se ve', async () => {
    for (const concepto of ['recarga_codigo', 'recarga_stripe']) {
      const e = await escenario('conductor');
      await e.libro(500, concepto, 'canje:1', 30);
      const r = await e.dice('Recargué y no me aparece');
      expect(r).toContain('Tu última recarga fue de $5.00');
      expect(r).not.toContain('No veo ninguna recarga');
    }
  });

  it('8: «¿cuándo me depositan mi retiro?» se contesta con su retiro, no con los cortes de pago', async () => {
    const e = await escenario('conductor');
    await e.q(
      `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
       VALUES ('r1', ?, ?, 'VE', 'USD', 1200, '0102', 'V00000000', '04120000000')`,
      e.yo.id,
      ZONA,
    );
    const r = await e.dice('¿Cuándo me depositan mi retiro?');
    expect(r).toContain('Tu retiro de $12.00');
    expect(r).not.toMatch(/cortes? de pago/i);
  });

  it('9: la señal escrita como texto nunca le sale a la persona, con cualquier tema', () => {
    for (const tema of TEMAS_DE_SU_CUENTA) {
      expect([tema, esSenalEscrita(`cuenta: ${tema}`)]).toEqual([tema, true]);
      expect([tema, esSenalEscrita(`Claro.\n[cuenta: ${tema}]`)]).toEqual([tema, true]);
    }
    expect(esSenalEscrita('Para crear tu cuenta: abre la app')).toBe(false);
  });

  it('10: un reclamo de dinero con otro caso abierto queda en ese caso, como dinero', async () => {
    const e = await escenario('conductor');
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(e.yo.id)
      .first<string>('id');
    await e.q(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES ('k1', ?, 'un viaje · Comprobado: último viaje', 'ayuda')",
      id,
    );
    await e.dice('Recargué 20 dólares y no me aparece el saldo');
    const casos = await e.casos();
    expect(casos).toHaveLength(1);
    expect(casos[0]?.motivo).toBe('dinero');
    expect(casos[0]?.resumen).toContain('Recargué 20 dólares');
    expect(casos[0]?.resumen).toContain('un viaje · Comprobado: último viaje');
    // Repetirlo no hace crecer el caso sin fin.
    for (let k = 0; k < 6; k++) await e.dice(`Recargué ${k} dólares y no me aparece el saldo`);
    expect((await e.casos())[0]!.resumen.length).toBeLessThan(1600);
  });

  it('11: con muchos viajes en otras ciudades, el de la suya se cuenta', async () => {
    const e = await escenario('conductor');
    const otra = await e.m.cuenta('cliente', 'Persona Ajena');
    await e.viaje({ cliente: otra.id, estado: 'sin_conductor', hace: 300 });
    await e.q(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region) VALUES ('Z-LEJOS', 'Otra Ciudad', 'VE', 'USD', 'America/Caracas', 8, -70, 30, 1, 'L')",
    );
    await e.q(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 450)
       INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, creado_en, actualizado_en)
       SELECT 'lejos-' || i, 'moto', 'viaje_pasajero', ?, 'Z-LEJOS', 'cancelada',
              datetime('now', '-60 minutes'), datetime('now', '-60 minutes') FROM n`,
      otra.id,
    );
    const r = await e.dice('No me llegan carreras');
    expect(r).toContain('hubo un pedido');
    expect(r).not.toMatch(/no hubo pedidos|No te ha sonado porque/);
  });

  it('12: con una foto y la señal del modelo, lo comprobado conserva su marca: no vuelve al proveedor', async () => {
    const e = await escenario('conductor', { ia: 'nada' });
    usarModeloCamila(async (_e, p) => {
      e.alModelo.push(JSON.stringify(p));
      const nombre = p.herramientas.some((h) => h.name === 'dato_de_su_cuenta')
        ? 'dato_de_su_cuenta'
        : 'revisar_su_cuenta';
      return {
        partes: [{ functionCall: { name: nombre, args: { tema: 'dinero' } } }],
        entrada: 10,
        salida: 10,
      };
    });
    await e.libro(777, 'recarga_codigo', 'canje:9', 60);
    const r = await e.dice('Miren esto, tengo un problema y no funciona como antes', true);
    expect(e.alModelo.length).toBeGreaterThan(0);
    expect(r).toContain('$7.77');
    const marca = await e.m.DB.prepare(
      "SELECT herramienta FROM camila_mensajes WHERE autor = 'camila' ORDER BY rowid DESC LIMIT 1",
    ).first<string>('herramienta');
    expect(marca).toMatch(/^comprobado:dinero/);
    e.alModelo.length = 0;
    await e.dice('Otra pregunta que no tiene nada que ver con lo de antes');
    expect(e.alModelo.join('')).not.toContain('7.77');
  });

  it('13: otra queja del mismo viaje no recibe «ya lo había revisado»; repetir la misma, sí', async () => {
    const e = await escenario('pasajero');
    await e.viaje({ cliente: e.yo.id, estado: 'cancelado', actor: 'conductor', hace: 40 });
    await e.dice('El conductor canceló el viaje');
    const otra = await e.dice('Llevo 40 minutos esperando');
    expect(otra).not.toContain('Ya lo había revisado');
    expect(await e.dice('Llevo 45 minutos esperando')).toContain('Ya lo había revisado');
  });
});

describe('C-CAMILA-COMPRUEBA: la segunda vuelta del dueño', () => {
  it.each([
    'excelente servicio, se quedó con mi vuelto',
    'todo bien el viaje, solo que olvidé mi bolso en el carro',
    'qué hago cuando el chofer se queda con mi teléfono',
  ])('«%s»: abre su caso', async (frase) => {
    const e = await escenario('pasajero');
    await e.viaje({ cliente: e.yo.id, estado: 'terminado', hace: 40 });
    const r = await e.dice(frase);
    expect(r).not.toContain('Divoox es una app');
    expect(await e.casos()).toHaveLength(1);
  });

  it.each([
    'qué hago si el conductor no llega',
    'que pasa cuando el conductor me cancela a cada rato',
  ])('«%s»: es de su viaje', (frase) => {
    expect(hablaDeSuViaje(frase)).not.toBeNull();
  });

  it.each([
    'no me dieron opción de cambio de dirección',
    '¿Qué pasa si cancelo un viaje?',
    'excelente servicio, todo bien',
    '¿Qué pasa si me cancelan el viaje?',
    'perdí los documentos del carro',
  ])('«%s»: no es una queja de su viaje', (frase) => {
    expect(hablaDeSuViaje(frase)).toBeNull();
  });

  it('una recarga anulada no se cuenta como acreditada', async () => {
    const e = await escenario('conductor');
    await e.libro(500, 'recarga_agente', 'venta-agente:7', 60);
    await e.libro(-500, 'recarga_agente_anulada', 'venta-agente-anulada:7', 30);
    const r = await e.dice('no me aparece la recarga');
    expect(r).toMatch(/recarga de \$5\.00.* se anuló/);
    expect(r).not.toContain('ya está en tu saldo');
    expect((await e.casos())[0]?.resumen).toMatch(/anulada/);
  });

  it('con una anulada vieja, la buena de después es la que cuenta', async () => {
    const e = await escenario('conductor');
    await e.libro(500, 'recarga_agente', 'venta-agente:7', 90);
    await e.libro(-500, 'recarga_agente_anulada', 'venta-agente-anulada:7', 60);
    await e.libro(800, 'recarga_codigo', 'canje:1', 10);
    const r = await e.dice('no me aparece la recarga');
    expect(r).toContain('$8.00');
    expect(r).not.toContain('se anuló');
  });

  it('13 en dinero: la recarga después de un descuento no es insistir; repetir la misma, sí', async () => {
    const e = await escenario('conductor');
    await e.dice('me descontaron del saldo y no hice nada');
    const r = await e.dice('recargué 20 dólares y no me aparece el saldo');
    expect(r).not.toContain('Ya lo había revisado');
    expect(await e.dice('recargué 20 dólares y no me aparece')).toContain('Ya lo había revisado');
  });

  it('una licorería que dice «no es un restaurante» sabe que todavía no está abierta', async () => {
    const e = await escenario('pasajero');
    const con = await e.dice('tengo una licorería, no es un restaurante, ¿me puedo registrar?');
    const e2 = await escenario('pasajero');
    expect(con).toBe(await e2.dice('tengo una licorería, ¿me puedo registrar?'));
    expect(con).toMatch(/licorer/i);
  });

  it('«¿cuándo me depositan mi retiro?» no habla de recargas', async () => {
    const e = await escenario('conductor');
    expect(await e.dice('¿Cuándo me depositan mi retiro?')).not.toMatch(/recarga/i);
  });

  it('algo del pasajero en su vehículo: se guarda, y el caso lo dice al derecho', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('se me quedó el teléfono del cliente en la moto');
    expect(r).toContain('Guárdalo contigo');
    expect((await e.casos())[0]?.resumen).toContain('algo del pasajero quedó en su vehículo');
    expect(algoDelPasajero('el cliente dejó el teléfono apagado')).toBe(false);
    expect(algoDelPasajero('un pasajero olvidó su bolso')).toBe(true);
  });

  it('«el cliente no llegó», sin viajes: se le dice y se le pide el día', async () => {
    const e = await escenario('conductor');
    const r = await e.dice('El cliente no llegó');
    expect(r).toContain('no veo ningún viaje aceptado');
    expect(r).not.toMatch(/bono|meta/i);
  });

  it('un cargo en revisión de hace más de un mes también cuenta', async () => {
    const e = await escenario('pasajero');
    const op = await e.viaje({ cliente: e.yo.id, estado: 'cancelado', hace: 60 * 24 * 45 });
    await e.q(
      "INSERT INTO llegadas_viaje (operacion_id, cargo_motivo, cargo_monto, cargo_moneda, cargo_estado) VALUES (?, 'cancelacion', 100, 'USD', 'revision')",
      op,
    );
    const r = await e.dice('¿Debo algo?');
    expect(r).toContain('en revisión');
    expect(r).not.toMatch(/no debes nada/i);
  });

  it('un caso muy largo conserva el principio y suma lo nuevo', async () => {
    const e = await escenario('conductor');
    await e.dice('me descontaron del saldo y no hice nada');
    await e.q("UPDATE camila_casos SET resumen = 'PRINCIPIO ' || printf('%.950c', 'x')");
    await e.dice('recargué 20 dólares y no me aparece el saldo');
    const [caso] = await e.casos();
    expect(caso?.resumen).toMatch(/^PRINCIPIO/);
    expect(caso?.resumen).toContain('También: ');
    expect(caso?.resumen.length).toBeLessThan(1400);
  });

  it.each([
    '¿En la moto se lleva un paquete?',
    '¿el motorizado se lleva una maleta?',
    '¿se lleva las cosas del mercado?',
    'si mando por moto, ¿se lleva el paquete hasta la puerta?',
    '¿qué pasa si el conductor no quiso dar vuelto?',
    '¿se va con mi paquete a otra ciudad?',
  ])('tercera vuelta: «%s» es una pregunta, no una queja', async (frase) => {
    expect(hablaDeSuViaje(frase)).toBeNull();
    const e = await escenario('pasajero');
    expect(await e.dice(frase)).not.toContain('Lamento');
    expect(await e.casos()).toHaveLength(0);
  });

  it.each([
    'el chofer se quedó con mi maleta',
    'el motorizado se llevó el paquete',
    'el conductor se queda con mi teléfono',
  ])('«%s»: sigue siendo suyo y perdido', (frase) => {
    expect(hablaDeSuViaje(frase)).toBe('perdido');
  });

  it('contesta el día que se le preguntó: el dato llega al equipo', async () => {
    const e = await escenario('conductor');
    await e.dice('El cliente no llegó');
    expect(await e.casos()).toHaveLength(0);
    const r = await e.dice('fue ayer a las 3 de la tarde');
    expect(r).toContain('Gracias por el dato');
    const [caso] = await e.casos();
    expect(caso?.resumen).toContain('fue ayer a las 3 de la tarde');
  });

  it.each([
    'como borro mi cuenta',
    'quiero recargar mi cuenta con 10 dolares',
    'quiero ser conductor, ya tengo cuenta',
    'ok gracias, hasta mañana',
    'necesito una moto, el numero de mi casa es 12',
  ])('cuarta vuelta, pasajero: «%s» no es el dato que se pidió', async (frase) => {
    const e = await escenario('pasajero');
    expect(await e.dice('el conductor no llega')).toContain('otra cuenta');
    expect(await e.dice(frase)).not.toContain('Gracias por el dato');
  });

  it.each(['como retiro hoy mi dinero', 'gracias, hasta mañana', 'ok', 'hoy no trabajo'])(
    'cuarta vuelta, conductor: «%s» no es el dato que se pidió',
    async (frase) => {
      const e = await escenario('conductor');
      expect(await e.dice('El cliente no llegó')).toContain('¿Qué día fue');
      expect(await e.dice(frase)).not.toContain('Gracias por el dato');
    },
  );

  it.each([
    [PIDE_EL_DIA[0], 'ayer'],
    [PIDE_EL_DIA[0], 'El lunes pasado, como a las 3:30 p.m.'],
    [PIDE_EL_DIA[0], 'hace dos días en la mañana'],
    [PIDE_EL_DIA[0], 'fue el 21 de diciembre a las 8 de la noche'],
    [PIDE_EL_DIA[1], 'It was yesterday around 3 pm'],
    ...[
      'esta mañana',
      'esta tarde como a las 2',
      'ayer a las 3pm',
      'hoy a las 10am',
      'ayer mismo',
      'a la una',
      'hace rato',
      'el 22/12 a las 8:30 pm',
      'yesterday at 3pm',
    ].map((x): [string, string] => [PIDE_EL_DIA[0], x]),
    ...[
      '04120000000',
      'si, con el 04140000000',
      'con el correo ejemplo@ejemplo.com',
      'desde el teléfono de mi esposa',
    ].map((x): [string, string] => [PIDE_LA_CUENTA[0], x]),
    [PIDE_LA_CUENTA[0], 'no, de esta misma cuenta'],
    [PIDE_LA_CUENTA[0], 'Sí, con otro número: 0414-0000000'],
    [PIDE_LA_CUENTA[1], 'Yes, from another account'],
  ])('«%s» → «%s»: ese sí es el dato', (pregunta, frase) => {
    expect(contestaElDato(pregunta, frase)).toBe(true);
  });

  it.each([
    'una',
    'mañana',
    'no',
    'sí',
    'ok',
    'hasta mañana',
    'hoy quiero retirar',
    'mi cuenta no abre',
  ])('«%s»: no es el dato', (frase) => {
    expect(contestaElDato(PIDE_EL_DIA[0], frase)).toBe(false);
    expect(contestaElDato(PIDE_LA_CUENTA[0], frase)).toBe(false);
  });

  it.each([
    'el pasajero no pagó',
    'el cliente no ha pagado el viaje',
    'el pasajero no me pagó sino la mitad',
    'el pasajero no me pagó',
    'los pasajeros no me pagaron',
    'el cliente se fue sin pagar',
    'no puedo cobrar, el pasajero no me quiso pagar',
    'el cliente no me transfirió',
    'the passenger never paid',
  ])('quinta vuelta: «%s» abre su caso de dinero', async (frase) => {
    const e = await escenario('conductor');
    expect(await e.dice(frase)).toMatch(/Lamento que te pasara|sorry that happened/);
    expect((await e.casos())[0]?.motivo).toBe('dinero');
  });

  it.each([
    'el cliente no tiene pago movil',
    'el pasajero no pagó en efectivo sino con pago móvil',
    '¿Qué pasa si el cliente no paga?',
    'el cliente quiere pagar en efectivo porque está sin pago movil',
    'no me pagaron el bono por invitar un pasajero',
    '¿puedo cancelar si el pasajero no quiere pagar en bolivares?',
  ])('«%s»: no es un viaje sin pagar', (frase) => {
    expect(noLePagaron(frase)).toBe(false);
  });

  it('el pasajero dice que lo pidió con otro número: también llega al equipo', async () => {
    const e = await escenario('pasajero');
    expect(await e.dice('El conductor canceló el viaje')).toContain('otra cuenta');
    await e.dice('sí, con otro número');
    expect(await e.casos()).toHaveLength(1);
  });

  it('«olvidó su cartera y no me pagó» es de dinero, no un objeto que guardar', async () => {
    const e = await escenario('conductor');
    expect(await e.dice('el cliente dijo que olvidó su cartera y no me pagó')).not.toContain(
      'Guárdalo contigo',
    );
    expect((await e.casos())[0]?.motivo).toBe('dinero');
  });

  it.each(['el pasajero no me pagó', 'el cliente no me quiso pagar la carrera'])(
    '«%s»: caso de dinero con su viaje comprobado',
    async (frase) => {
      const e = await escenario('conductor');
      const r = await e.dice(frase);
      expect(r).toContain('Lamento que te pasara');
      const [caso] = await e.casos();
      expect(caso?.motivo).toBe('dinero');
      expect(caso?.resumen).toContain('Comprobado: dice que el pasajero no le pagó');
    },
  );

  it('«¿qué hago si el cliente no me quiere pagar?» es una pregunta: no abre un caso', async () => {
    const e = await escenario('conductor');
    await e.dice('¿Qué hago si el cliente no me quiere pagar?');
    expect(await e.casos()).toHaveLength(0);
  });

  it('«sigo sin ver la recarga» no recibe la guía de cómo recargar', async () => {
    const e = await escenario('conductor');
    expect(await e.dice('sigo sin ver la recarga')).toContain('No veo ninguna recarga');
  });
});
