import { queParaLaPersona, fichaFalta, versionMenor } from '@tumbite/compartido';
import { MINUTOS_UBICACION_VIGENTE } from '../operaciones';
import { veredictoTrabajo } from '../puedeTrabajar';
import { queTeFalta } from '../queTeFalta';
import { versionesDe } from '../rutas/versionesApp';
import type { Contexto } from './herramientas';
import type { IdiomaCamila } from './identidad';
import { type Comprobado, cuandoFue, di, minutosDesde, nombreDe, unir } from './comprobarComun';
import type { PideCarreras } from './comprobarTexto';

/**
 * C-CAMILA-COMPRUEBA, punto 1 (23 dic 2026) — todos los países. «No me llegan carreras»: se mira la
 * cuenta del propio conductor con las mismas reglas del reparto y se le dice la causa y qué tocar.
 *
 * Solo lee, con índice y con tope, y solo filas de quien escribe. De los pedidos de su zona sale un
 * número, nunca de quién son ni dónde.
 */
const DIAS_OFERTAS = 3;
/** Tope de viajes del día que se miran para contar los de su zona (entra por el índice de tipo y fecha). */
const VIAJES_MIRADOS = 2000;

type Ficha = {
  conectado: number;
  ubicacion_en: string | null;
  zona_id: string | null;
  ciudad: string | null;
  zona_horaria: string | null;
  ocupado: string | null;
};
type Telefono = { activo: number; plataforma: string; version: string | null; visto_en: string };
type Oferta = { estado: string; creada_en: string };

/** Lo que dice un conductor que no recibe carreras, por la razón de su desconexión. */
const POR_QUE_SE_DESCONECTO = new Map<string, [string, string]>([
  [
    'sin_senal',
    [
      'porque dejó de llegarnos la señal de tu teléfono',
      'because we stopped getting your phone’s signal',
    ],
  ],
  [
    'ofertas_sin_respuesta',
    [
      'porque te sonaron varias carreras seguidas y ninguna se contestó',
      'because several trips in a row rang and none was answered',
    ],
  ],
  ['conductor', ['desde tu teléfono', 'from your phone']],
  [
    'otra_sesion',
    [
      'porque tu cuenta se abrió en otro teléfono',
      'because your account was opened on another phone',
    ],
  ],
  ['bloque_flex', ['por tu bloque de Flex', 'because of your Flex block']],
]);

const sinPunto = (s: string) => s.replace(/\.$/, '');

const BATERIA = (i: IdiomaCamila) =>
  di(
    i,
    'En los ajustes de tu teléfono, en la batería de Divoox Driver, elige «Sin restricciones».',
    'In your phone settings, in the battery section of Divoox Driver, choose “Unrestricted”.',
  );
const UBICACION = (i: IdiomaCamila) =>
  di(
    i,
    'En los permisos de Divoox Driver, deja la ubicación en «Permitir todo el tiempo» y con «Ubicación precisa» encendida.',
    'In Divoox Driver’s permissions, set location to “Allow all the time” with “Precise location” on.',
  );

export async function comprobarCarreras(
  c: Contexto,
  pide: PideCarreras,
): Promise<Comprobado | null> {
  const id = c.persona.usuario_id;
  if (!id) return null;
  const i = c.idioma;
  const db = c.db;
  const ficha = await db
    .prepare(
      `SELECT r.conectado, r.ubicacion_en, r.zona_id, z.nombre AS ciudad, z.zona_horaria,
              (SELECT o.tipo FROM conductor_ocupacion o WHERE o.conductor_id = r.usuario_id) AS ocupado
         FROM repartidores r LEFT JOIN zonas z ON z.id = r.zona_id WHERE r.usuario_id = ?`,
    )
    .bind(id)
    .first<Ficha>();
  if (!ficha) return null;
  const tz = ficha.zona_horaria ?? 'America/Caracas';
  const [falta, veredicto, telefonos, ofertas, comidas, salida] = await Promise.all([
    // Sin `env` esta lectura no estrena el plazo de papeles: preguntar nunca escribe.
    queTeFalta(db, id),
    veredictoTrabajo(db, id),
    db
      .prepare(
        `SELECT activo, plataforma, version, visto_en FROM dispositivos
          WHERE usuario_id = ? AND (app = 'repartidor' OR app IS NULL) ORDER BY visto_en DESC LIMIT 5`,
      )
      .bind(id)
      .all<Telefono>(),
    db
      .prepare(
        `SELECT estado, creada_en FROM ofertas_operacion
          WHERE conductor_id = ? AND creada_en >= datetime('now', '-${DIAS_OFERTAS} days')
          ORDER BY creada_en DESC LIMIT 60`,
      )
      .bind(id)
      .all<Oferta>(),
    db
      .prepare(
        `SELECT estado, creada_en FROM ofertas
          WHERE repartidor_id = ? AND creada_en >= datetime('now', '-${DIAS_OFERTAS} days')
          ORDER BY creada_en DESC LIMIT 60`,
      )
      .bind(id)
      .all<Oferta>(),
    db
      .prepare(
        "SELECT motivo, en FROM historial_conexion WHERE conductor_id = ? AND evento = 'desconectado' ORDER BY en DESC LIMIT 1",
      )
      .bind(id)
      .first<{ motivo: string; en: string }>(),
  ]);
  const conectado = Number(ficha.conectado) === 1;
  const senal = ficha.ubicacion_en ? minutosDesde(ficha.ubicacion_en) : null;
  const llegaSenal = senal !== null && senal <= MINUTOS_UBICACION_VIGENTE;
  const telefono = telefonos.results[0] ?? null;
  const todas = [...ofertas.results, ...comidas.results].sort((a, b) =>
    b.creada_en.localeCompare(a.creada_en),
  );
  const perdidas = todas.filter((o) => o.estado === 'vencida');
  const tomadas = todas.filter((o) => o.estado === 'aceptada').length;
  const rechazadas = todas.filter((o) => o.estado === 'rechazada').length;

  // Lo que le falta para recibir, menos lo que se dice aparte (saldo, señal y conectarse).
  const APARTE = new Set(['ubicacion_vieja', 'desconectado', 'sin_saldo', 'sin_restaurantes']);
  const papeles = falta.faltas.filter((f) => !APARTE.has(f.clave) && !f.noFrena);
  const fichas = papeles.map((f) =>
    fichaFalta(
      { clave: f.clave, quien: f.quien === 'divoox' ? 'divoox' : 'conductor', falta: f.clave },
      i,
    ),
  );
  const versiones =
    telefono?.plataforma === 'android' && telefono.version
      ? await versionesDe(db, c.env, 'repartidor', 'android')
      : null;
  const vieja = Boolean(
    versiones?.minima && telefono?.version && versionMenor(telefono.version, versiones.minima),
  );

  const causas: string[] = [];
  const nota: string[] = [];
  if (falta.enEspera) {
    causas.push(
      di(
        i,
        'En tu ciudad todavía no hay viajes, por eso no te suena nada. Tu registro queda guardado y te avisamos apenas abramos ahí.',
        'There are no trips in your city yet, so nothing rings. Your registration is saved and we’ll let you know as soon as we open there.',
      ),
    );
    nota.push('su ciudad no está abierta');
  } else if (!veredicto.aptos.length && fichas.length) {
    const suyas = fichas.filter((f) => !f.loHaceDivoox);
    if (suyas.length) {
      causas.push(
        di(
          i,
          `Todavía no puedes recibir carreras porque te falta: ${unir(
            suyas.map((f) => sinPunto(queParaLaPersona(f.que, i)).toLowerCase()),
            i,
          )}. ${suyas[0]!.frase}`,
          `You can’t get trips yet because you still need: ${unir(
            suyas.map((f) => sinPunto(queParaLaPersona(f.que, i)).toLowerCase()),
            i,
          )}. ${suyas[0]!.frase}`,
        ),
      );
    } else
      causas.push(
        di(
          i,
          'De tu parte no falta nada: tu cuenta está en revisión de nuestro equipo y por eso todavía no te suenan carreras. Te avisamos en la app apenas quede lista.',
          'You have nothing left to do: our team is reviewing your account, and that is why trips don’t ring yet. We’ll let you know in the app as soon as it’s ready.',
        ),
      );
    nota.push(`no apto: ${papeles.map((f) => f.clave).join(', ')}`);
  } else {
    if (vieja) {
      causas.push(
        di(
          i,
          'Tu app de Divoox Driver es vieja, y con esa versión no se puede trabajar. Actualízala en Google Play y vuelve a entrar.',
          'Your Divoox Driver app is out of date and you can’t work with that version. Update it on Google Play and open it again.',
        ),
      );
      nota.push(`versión ${telefono?.version} menor que la mínima ${versiones?.minima}`);
    }
    if (ficha.ocupado && causas.length < 2) {
      causas.push(
        di(
          i,
          'Tienes un viaje o una entrega sin terminar, y mientras siga abierto no te suena otro. Ábrelo en Divoox Driver y ciérralo.',
          'You have a trip or delivery that isn’t finished, and while it’s open no other one rings. Open it in Divoox Driver and complete it.',
        ),
      );
      nota.push(`ocupado con ${ficha.ocupado}`);
    }
    if (veredicto.sinSaldo && !veredicto.servicios.length && causas.length < 2) {
      causas.push(
        di(
          i,
          'Tu saldo no alcanza para la comisión de una carrera, por eso no te suenan. Toca «Recargar saldo» en el inicio de Divoox Driver.',
          'Your balance doesn’t cover the fee for a trip, so none ring. Tap “Add balance” on the Divoox Driver home screen.',
        ),
      );
      nota.push('sin saldo para la comisión');
    }
    if (!conectado && causas.length < 2) {
      const [es, en] = POR_QUE_SE_DESCONECTO.get(salida?.motivo ?? '') ?? ['', ''];
      const desde = salida
        ? di(
            i,
            `, y saliste ${cuandoFue(salida.en, tz, i)} ${es}`,
            `, and you went offline ${cuandoFue(salida.en, tz, i)} ${en}`,
          ).trimEnd()
        : '';
      causas.push(
        di(
          i,
          `Ahora mismo apareces desconectado${desde}. Abre Divoox Driver y desliza para conectarte: sin eso no suena ninguna carrera.`,
          `Right now you show as offline${desde}. Open Divoox Driver and slide to go online: no trip rings without that.`,
        ),
      );
      nota.push(`desconectado${salida ? ` (${salida.motivo})` : ''}`);
      if (salida?.motivo === 'sin_senal' && causas.length < 2) causas.push(BATERIA(i));
    } else if (conectado && !llegaSenal && causas.length < 2) {
      causas.push(
        di(
          i,
          `Estás conectado, pero ${ficha.ubicacion_en ? `tu última ubicación nos llegó ${cuandoFue(ficha.ubicacion_en, tz, i)}` : 'no nos ha llegado tu ubicación'}, y sin ella no te puede sonar una carrera. ${UBICACION(i)} ${BATERIA(i)}`,
          `You’re online, but ${ficha.ubicacion_en ? `we last got your location ${cuandoFue(ficha.ubicacion_en, tz, i)}` : 'we haven’t received your location'}, and without it no trip can ring. ${UBICACION(i)} ${BATERIA(i)}`,
        ),
      );
      nota.push(`conectado sin ubicación vigente (${senal ?? '—'} min)`);
    }
    if (telefono && !telefonos.results.some((x) => Number(x.activo) === 1) && causas.length < 2) {
      causas.push(
        di(
          i,
          'Tu teléfono tiene apagados los avisos de Divoox Driver. Enciéndelos en los ajustes del teléfono, en las notificaciones de la app, y toca «Probar el timbre» en Cuenta.',
          'Your phone has Divoox Driver notifications turned off. Turn them on in your phone settings, under the app’s notifications, and tap “Test the ring” in Account.',
        ),
      );
      nota.push('avisos apagados');
    }
  }

  // Dice que no lo deja conectarse y nada de su cuenta lo frena: repetirle «conéctate» no le sirve.
  const nadaLoFrena = pide === 'no_conecta' && nota.every((n) => n.startsWith('desconectado'));
  if (nadaLoFrena && !conectado) {
    causas.length = 0;
    causas.push(
      di(
        i,
        'Revisé tu cuenta y nada te frena para conectarte: estás aprobado y tu saldo alcanza. Cierra Divoox Driver por completo, ábrela otra vez y desliza para conectarte. ¿Qué te sale en la pantalla cuando deslizas?',
        'I checked your account and nothing is stopping you from going online: you’re approved and your balance is enough. Close Divoox Driver completely, open it again and slide to go online. What shows on the screen when you slide?',
      ),
    );
    nota.push('dice que no lo deja conectarse');
  }

  const lineas: string[] = [];
  if (pide === 'ubicacion' && llegaSenal)
    lineas.push(
      di(
        i,
        `Tu ubicación sí nos está llegando: la última fue ${cuandoFue(ficha.ubicacion_en!, tz, i)}. Para que no se corte: ${UBICACION(i)} ${BATERIA(i)}`,
        `We are getting your location: the last one was ${cuandoFue(ficha.ubicacion_en!, tz, i)}. To keep it from dropping: ${UBICACION(i)} ${BATERIA(i)}`,
      ),
    );
  lineas.push(...causas);

  // Las ofertas que sí le salieron: lo que cuenta y lo que hay pueden no coincidir, y se le muestra.
  if (todas.length) {
    const horas = unir(
      (perdidas.length ? perdidas : todas).slice(0, 3).map((o) => cuandoFue(o.creada_en, tz, i)),
      i,
    );
    const n = todas.length;
    const cuantas = di(
      i,
      `En estos ${DIAS_OFERTAS} días sí te ${n === 1 ? 'salió una carrera' : `salieron ${n} carreras`}`,
      `In the last ${DIAS_OFERTAS} days ${n === 1 ? 'one trip was' : `${n} trips were`} offered to you`,
    );
    if (perdidas.length)
      lineas.push(
        di(
          i,
          `${cuantas} y ${perdidas.length === 1 ? 'una se venció' : `${perdidas.length} se vencieron`} sin respuesta: ${perdidas.length > 3 ? 'las últimas, ' : ''}${horas}. Cada una dura pocos segundos: deja el volumen alto y la app a la vista.${causas.length ? '' : ` ${BATERIA(i)}`}`,
          `${cuantas} and ${perdidas.length === 1 ? 'one expired' : `${perdidas.length} expired`} without an answer: ${perdidas.length > 3 ? 'the latest, ' : ''}${horas}. Each one lasts only a few seconds: keep the volume up and the app on screen.${causas.length ? '' : ` ${BATERIA(i)}`}`,
        ),
      );
    else if (tomadas || rechazadas)
      lineas.push(
        di(
          i,
          `${cuantas}: aceptaste ${tomadas}${rechazadas ? ` y rechazaste ${rechazadas}` : ''}. La última fue ${cuandoFue(todas[0]!.creada_en, tz, i)}.`,
          `${cuantas}: you accepted ${tomadas}${rechazadas ? ` and declined ${rechazadas}` : ''}. The latest was ${cuandoFue(todas[0]!.creada_en, tz, i)}.`,
        ),
      );
    else lineas.push(`${cuantas}. ${di(i, 'La última fue', 'The latest was')} ${horas}.`);
  }
  nota.push(
    `ofertas en ${DIAS_OFERTAS} días: ${todas.length} (vencidas ${perdidas.length}, aceptadas ${tomadas}, rechazadas ${rechazadas})`,
  );

  if (!causas.length) {
    const activos = unir(
      veredicto.servicios.map((s) => nombreDe(s, i)),
      i,
    );
    lineas.unshift(
      di(
        i,
        `Revisé tu cuenta y está lista: estás conectado${activos ? ` con ${activos}` : ''} y tu ubicación nos llega bien.`,
        `I checked your account and it’s ready: you’re online${activos ? ` with ${activos}` : ''} and your location is coming through.`,
      ),
    );
    if (veredicto.noRecibe.length)
      lineas.push(
        di(
          i,
          `${unir(
            veredicto.noRecibe.map((s) => nombreDe(s, i)),
            i,
          )} no te suena porque tu saldo no alcanza para la comisión. Toca «Recargar saldo» en Inicio.`,
          `${unir(
            veredicto.noRecibe.map((s) => nombreDe(s, i)),
            i,
          )} won’t ring because your balance doesn’t cover the fee. Tap “Add balance” on Home.`,
        ),
      );
    if (!todas.length && ficha.zona_id) {
      const { n: z, todos } = await pedidosDeLaZona(c, ficha.zona_id);
      const donde = ficha.ciudad ?? di(i, 'tu ciudad', 'your city');
      lineas.push(
        z === 0 && !todos
          ? di(
              i,
              'Las carreras se ofrecen al conductor que está más cerca de quien pide. Acércate a las zonas con más gente y deja la app a la vista.',
              'Trips go to the driver closest to the rider. Move toward busier areas and keep the app on screen.',
            )
          : z === 0
            ? di(
                i,
                `En las últimas 24 horas no hubo pedidos de viaje en ${donde}. Déjala conectada: apenas alguien pida cerca de ti, te suena.`,
                `There were no trip requests in ${donde} in the last 24 hours. Stay online: as soon as someone nearby requests one, it rings.`,
              )
            : di(
                i,
                `En ${donde} hubo ${todos ? '' : 'al menos '}${z === 1 ? 'un pedido' : `${z} pedidos`} en las últimas 24 horas, y se ofrecen al conductor que está más cerca. Acércate a las zonas con más gente y deja la app a la vista.`,
                `There ${z === 1 ? 'was' : 'were'} ${todos ? '' : 'at least '}${z === 1 ? 'one request' : `${z} requests`} in ${donde} in the last 24 hours, and they go to the closest driver. Move toward busier areas and keep the app on screen.`,
              ),
      );
      nota.push(`pedidos en su zona en 24 h: ${z}${todos ? '' : ' o más'}`);
    }
  }
  return {
    tema: 'carreras',
    respuesta: lineas.join('\n\n'),
    resumen: `${conectado ? 'conectado' : 'desconectado'}; ${nota.join('; ')}`,
    caso: null,
    leTocaASuTelefono: causas.length > 0 && !nadaLoFrena,
  };
}

/** Cuántos viajes se pidieron en su zona en 24 horas, y si se alcanzaron a mirar todos (hay tope). */
async function pedidosDeLaZona(c: Contexto, zona: string): Promise<{ n: number; todos: boolean }> {
  const f = await c.db
    .prepare(
      `SELECT COUNT(*) AS mirados, COALESCE(SUM(zona_id = ?), 0) AS n FROM (
         SELECT zona_id FROM operaciones
          WHERE tipo_operacion = 'viaje_pasajero' AND creado_en >= datetime('now', '-1 day')
          ORDER BY creado_en DESC LIMIT ${VIAJES_MIRADOS})`,
    )
    .bind(zona)
    .first<{ mirados: number; n: number }>();
  return { n: Number(f?.n ?? 0), todos: Number(f?.mirados ?? 0) < VIAJES_MIRADOS };
}
