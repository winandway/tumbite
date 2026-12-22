import { aclarar, ubicar } from './aclarar';
import { nuevoId } from '../cripto';
import { normalizar } from './conocimiento';
import { conFirma, pideHumano, estaMolesta } from './identidad';
import { esCasoDeDinero } from './dinero';
import { habilitada, pedirResultado, confirmaResultado } from './inteligencia';
import { respuestaFrecuente } from './frecuentes';

type Idioma = 'es' | 'en';
// Solo instrucciones públicas. Nunca se identifica a nadie por el correo de un formulario.
export function orientacion(texto: string, idioma: Idioma) {
  if (texto.length > 320) return null;
  const t = normalizar(texto)
    .replace(/^(hola|buenas|hi|hello) /, '')
    .replace(/ (por favor|please)$/, '')
    .replace(
      / (?:ya que |porque )?(?:hice el registro pero )?me registre como cliente(?: sin saber| por error)$/,
      '',
    );
  if (
    t.length > 180 ||
    pideHumano(texto) ||
    estaMolesta(texto) ||
    esCasoDeDinero(texto) ||
    /[@$]|https?:|\d{4}/i.test(texto)
  )
    return null;
  const pasos = ubicar(t, idioma);
  if (pasos) return pasos;
  if (/^(estoy probando la (app|aplicacion)|i am testing the app)$/.test(t))
    return idioma === 'en'
      ? 'Your test message reached support. If something went wrong, tell me which screen you were on and what happened.'
      : 'Tu mensaje de prueba llegó a soporte. Si algo falló, dime en qué pantalla estabas y qué ocurrió.';
  const elegir = (es: string, en: string) => (idioma === 'en' ? en : es);
  if (
    /^(?:(?:se me olvido|olvide|(?:no|n) (?:me )?acuerdo de|no recuerdo) (?:mi |la )?(?:clave|contrasena)(?: (?:cm|como|de) conductor)?|(?:no me deja entrar a la (?:app|aplicacion) )?(?:me dice q |me dice que )?(?:tengo )?(?:la |mi )?contrasena (?:es )?(?:erronea|incorrecta)|(?:i )?forgot (?:my )?password|how (?:do|can) i reset my password)$/.test(
      t,
    )
  )
    return elegir(
      'En la pantalla de inicio de sesión de la app que usas, toca «¿Olvidaste tu contraseña?» y sigue las instrucciones con el correo de registro. Revisa también la carpeta de spam. Nunca compartas tu contraseña ni el código. Si ya no tienes acceso a ese correo, responde aquí sin incluir datos privados.',
      'On the sign-in screen of the app you use, tap “Forgot your password?” and follow the steps with your registered email. Check spam too. Never share your password or code. If you no longer have access to that email, reply here without personal details.',
    );
  if (
    /^(?:quiero |quisiera |como |como hago para |como puedo )?cambiar (?:de |mi |la )?ciudad(?: como (?:hacerlo|hago))?$|^how (?:do|can) i change my city$/.test(
      t,
    )
  )
    return elegir(
      'Si en Inicio aparece «Tu ciudad», toca el selector y elige tu ubicación. Para pedir un viaje, verifica el punto de recogida en el mapa. Si necesitas cambiar la ciudad de registro y no ves el selector, responde con la ciudad y el país de destino e indica si usas Divoox o Driver.',
      'If you see “Your city” on Home, select your location there. For a ride, check the pickup point on the map. If you need to change your registered city and the selector is missing, reply with your destination city, country and whether you use Divoox or Driver.',
    );
  if (
    /^(?:como (?:envio la informacion a un referido|invito a un amigo|comparto mi codigo)|how do i invite a friend)$/.test(
      t,
    )
  )
    return elegir(
      'En Divoox abre Cuenta → Invita a un amigo y comparte tu código. Si la opción no aparece, responde indicando tu ciudad para revisar la disponibilidad.',
      'In Divoox, open Account → Invite a friend and share your code. If the option is missing, reply with your city so we can check availability.',
    );
  if (
    /^(?:cual es el codigo (?:opcional |de invitacion )?si un amigo me invito(?: cual es el codigo){0,2}|where do i get an invitation code)$/.test(
      t,
    )
  )
    return elegir(
      'Ese código te lo comparte la persona que te invitó. Pídele su código de invitación. Si el campo aparece como opcional y no tienes uno, puedes seguir sin llenarlo. No uses el código de verificación.',
      'Ask the person who invited you for their referral code. If the field is optional and you have no referral code, you can leave it blank. Do not use your verification code.',
    );
  if (
    /^(?:quiero (?:ser|meterme a) conduc?tor(?: de divoox)?(?: yo tengo moto y licencia)?|como (?:hago para )?cambiar mi cuenta a conductor|i want to (?:be|become) a driver)$/.test(
      t,
    )
  )
    return respuestaFrecuente('trabajar', idioma, null);
  if (
    /^(?:quiero pedir (?:un )?(?:delivery|comida)(?: como hago)?|como (?:pido|pedir) comida|how do i order food)$/.test(
      t,
    )
  )
    return elegir(
      'En la app de clientes Divoox, revisa «Entregar en», abre Comida, selecciona el restaurante y agrega los productos al carrito. Verifica la dirección y el total antes de confirmar. Si no ves restaurantes, dime tu ciudad.',
      'In the Divoox customer app, check “Deliver to”, open Food, choose a restaurant and add items to your cart. Review the address and total before confirming. If no restaurants appear, tell me your city.',
    );
  if (
    /^(?:no se como entrar donde se toma[n]? las carreras(?: en el tlf)?|como (?:recibo|acepto) (?:viajes|carreras)|how do i accept rides)$/.test(
      t,
    )
  )
    return elegir(
      'Abre Divoox Driver. Si tu cuenta está habilitada, activa ubicación y notificaciones, toca Conectarme y espera una solicitud para aceptarla. Si no ves el botón, dime qué aviso aparece en Inicio.',
      'Open Divoox Driver. If your account is enabled, turn on location and notifications, go online and wait for a request to accept. If you cannot go online, tell me what the Home screen says.',
    );
  return null;
}
export function enObservacion(motivos: string[], requiereAyuda: boolean, avisos: number) {
  return (
    avisos === 2 &&
    !requiereAyuda &&
    motivos.length > 0 &&
    motivos.every((m) => m === 'sin_conectarse' || m === 'nunca_conectado')
  );
}

type Ticket = {
  id: string;
  usuario_id: string | null;
  codigo: string;
  correo: string;
  idioma: string;
  tipo: 'soporte' | 'queja';
  asunto: string;
  actualizado_en: string;
  asignado_a: string | null;
  datos_json: string;
  ultimo: string;
};
type Avisar = (t: Ticket, texto: string, idioma: Idioma) => Promise<boolean>;
const ultimo =
  '(SELECT id FROM ticket_mensajes WHERE ticket_id=tickets.id ORDER BY creado_en DESC,rowid DESC LIMIT 1)';
// Ambas fotos actuales, una sola unidad aprobada y correo de la cuenta confirmado.
// Se evalúa de nuevo dentro del UPDATE de cierre, después de notificar.
const fotosAprobadas = `EXISTS(SELECT 1 FROM usuarios u JOIN repartidores d ON d.usuario_id=u.id
 JOIN vehiculos v ON v.id=d.vehiculo_activo_id AND v.conductor_id=u.id
 WHERE u.id=tickets.usuario_id AND u.activo=1 AND u.rol='repartidor' AND u.correo=tickets.correo AND u.correo_confirmado_en IS NOT NULL
 AND v.estado='aprobado' AND (SELECT count(*) FROM vehiculos v2 WHERE v2.conductor_id=u.id AND v2.estado NOT IN ('retirado','rechazado'))=1
 AND (SELECT count(distinct vd.tipo) FROM vehiculo_documentos vd WHERE vd.vehiculo_id=v.id AND vd.tipo IN ('foto_placa','foto_frente') AND vd.estado='aprobado')=2
 AND NOT EXISTS(SELECT 1 FROM vehiculo_documentos vd WHERE vd.vehiculo_id=v.id AND vd.tipo IN ('foto_placa','foto_frente') AND vd.estado NOT IN ('aprobado','reemplazado')))`;
const condicion =
  "id=? AND estado='abierto' AND actualizado_en=? AND asignado_a IS ? AND datos_json=? AND " +
  ultimo +
  '=? AND NOT EXISTS(SELECT 1 FROM ticket_adjuntos WHERE ticket_id=tickets.id)';
export async function atenderPendientes(db: D1Database, avisar: Avisar, administradores = '') {
  if (!(await habilitada(db))) return;
  // La primera vuelta del piloto solo asignó tickets abiertos y urgentes, sin actualizar la fecha.
  // Una edición o asignación manual cambia actualizado_en y deja esa fila fuera del rescate.
  const admins = administradores
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const { results } = await db
    .prepare(
      `SELECT id,usuario_id,codigo,correo,idioma,tipo,asunto,actualizado_en,asignado_a,datos_json,${ultimo} ultimo FROM tickets
 WHERE estado='abierto' AND tipo IN ('soporte','queja') AND pedido_id IS NULL AND operacion_id IS NULL
 AND creado_en>=datetime('now','-30 days') AND json_valid(datos_json)
 AND (asignado_a IS NULL OR (prioridad='urgente' AND actualizado_en<'2026-12-21 19:50:00' AND asignado_a IN (SELECT id FROM usuarios WHERE rol='admin' AND correo IN(SELECT value FROM json_each(?)))))
 AND json_extract(datos_json,'$.camila.accion') IN ('equipo','respondio')
 AND COALESCE(json_extract(datos_json,'$.camila.motivo'),'') IN ('','cuenta','no_segura')
 AND COALESCE(json_extract(datos_json,'$.camila.tema'),'')<>'comercio'
 AND NOT EXISTS(SELECT 1 FROM ticket_adjuntos WHERE ticket_id=tickets.id)
 AND (COALESCE(json_extract(datos_json,'$.revisionCamila.ultimo'),'')<>${ultimo}
 OR (tipo='soporte' AND asignado_a IS NULL AND json_extract(datos_json,'$.camila.motivo')='no_segura'
 AND json_extract(datos_json,'$.revisionCamila.resultado')='persona'
 AND json_extract(datos_json,'$.revisionCamila.aclaracion') IS NULL))
 ORDER BY creado_en,id LIMIT 5`,
    )
    .bind(JSON.stringify(admins))
    .all<Ticket>();
  for (const t of results) {
    const { results: ms } = await db
      .prepare(
        'SELECT id,autor,texto FROM ticket_mensajes WHERE ticket_id=? ORDER BY creado_en DESC,rowid DESC LIMIT 9',
      )
      .bind(t.id)
      .all<{ id: string; autor: string; texto: string }>();
    const fin = ms[0];
    if (!fin || fin.id !== t.ultimo) continue;
    const c = JSON.parse(t.datos_json).camila;
    const previa = ms.find((m) => m.autor === 'equipo');
    const propia =
      previa && previa.id === c.mensajeId && ms[1]?.id === previa.id && c.accion === 'respondio';
    const idioma = t.idioma === 'en' ? 'en' : 'es';
    let texto =
      ms.length <= 8 && !previa
        ? orientacion(
            ms
              .map((m) => m.texto)
              .reverse()
              .join(' '),
            idioma,
          )
        : null;
    const aclaracion =
      t.tipo === 'soporte' &&
      !t.asignado_a &&
      ms.length === 1 &&
      fin.autor === 'persona' &&
      (c.motivo === 'no_segura' || c.motivo === 'cuenta')
        ? aclarar(fin.texto, idioma, t.asunto)
        : null;
    if (aclaracion) texto = aclaracion;
    else if (
      propia &&
      c.por === 'aclaracion' &&
      c.entrega === 'aceptada' &&
      ms.length === 3 &&
      fin.autor === 'persona'
    )
      texto = orientacion(fin.texto, idioma);
    const pregunta = normalizar(fin.texto);
    const fotos = !!(
      t.usuario_id &&
      ms.length === 1 &&
      fin.autor === 'persona' &&
      pregunta.length < 160 &&
      /\bplaca\b/.test(pregunta) &&
      /\bfrente\b/.test(pregunta) &&
      /\bpendientes?\b/.test(pregunta) &&
      pregunta
        .split(' ')
        .every((p) =>
          /^(la|las|foto|fotos|de|del|placa|frente|moto|carro|y|ya|han|pasado|hace|dias|dia|horas|[0-9]{1,2}|me|sale|salen|figuran|aparece|aparecen|pendiente|pendientes|igual|siguen|sigue|estan|todavia|en|revision)$/.test(
            p,
          ),
        ) &&
      (await db
        .prepare('SELECT 1 FROM tickets WHERE id=? AND ' + fotosAprobadas)
        .bind(t.id)
        .first())
    );
    if (fotos)
      texto =
        idioma === 'en'
          ? 'Both your license plate and front vehicle photos are now approved. If they still show as pending, reopen Driver and reply here if it continues.'
          : 'Revisé las fotos de la placa y del frente de tu vehículo. Las dos ya están aprobadas. Si todavía aparecen pendientes, vuelve a abrir Driver y responde aquí si el aviso continúa.';
    if (
      t.usuario_id &&
      c.tema === 'trabajar' &&
      previa &&
      previa.id === c.mensajeId &&
      ms.length <= 5 &&
      ms.filter((m) => m.autor === 'equipo').length === 1 &&
      ms
        .filter((m) => m.autor === 'persona')
        .every(
          (m) =>
            !pideHumano(m.texto) &&
            !estaMolesta(m.texto) &&
            !esCasoDeDinero(m.texto) &&
            !/\b(bloque\w*|suspend\w*|accidente|robo|codigo|documento|contraseña|denuncia|pago|fraude|acoso|amenaza|dinero|saldo|cobr\w*)\b/i.test(
              m.texto,
            ),
        ) &&
      ms.some(
        (m) =>
          m.autor === 'persona' && /activar\w* para (poder )?trabajar/.test(normalizar(m.texto)),
      ) &&
      /^(?:que|q) pasos (?:debo|devo) seguir\b/.test(pregunta)
    ) {
      const { veredictoTrabajo } = await import('../puedeTrabajar');
      const u = await db
        .prepare(
          "SELECT u.id FROM usuarios u WHERE u.id=? AND u.correo=? AND u.rol='repartidor' AND u.activo=1 AND u.correo_confirmado_en IS NOT NULL",
        )
        .bind(t.usuario_id, t.correo)
        .first();
      if (u && (await veredictoTrabajo(db, t.usuario_id)).servicios.length)
        texto =
          idioma === 'en'
            ? 'You have a service enabled. Open Driver, turn on location and notifications, and go online. If you cannot, reply with the exact message displayed.'
            : 'Ya tienes un servicio habilitado. Abre Driver, activa la ubicación y las notificaciones y toca Conectarme. Si no te deja, responde con el aviso exacto que te aparece.';
    }
    const confirmado =
      propia && c.por === 'orientacion' && c.entrega === 'aceptada' && confirmaResultado(fin.texto);
    const acuse =
      propia &&
      c.tema === 'trabajar' &&
      ms.length === 3 &&
      /^[a-záéíóúüñ\s¡!.,]+$/i.test(fin.texto) &&
      /^(gracias|ok ya la descargo|ok lo hare gracias|thanks|thank you)$/.test(
        normalizar(fin.texto),
      );
    const args = [t.id, t.actualizado_en, t.asignado_a, t.datos_json, t.ultimo];
    if (!texto || fin.autor !== 'persona') {
      const estado =
        fin.autor === 'persona' && confirmado
          ? 'cerrado'
          : fin.autor === 'persona' && acuse
            ? 'respondido'
            : 'abierto';
      await db
        .prepare(
          `UPDATE tickets SET estado=?,asignado_a=CASE WHEN ?='abierto' THEN asignado_a ELSE NULL END,datos_json=json_set(datos_json,'$.revisionCamila',json_object('ultimo',?,'resultado',?,'aclaracion',1)) WHERE ${condicion}`,
        )
        .bind(
          estado,
          estado,
          t.ultimo,
          estado === 'cerrado' ? 'confirmado' : estado === 'respondido' ? 'acuse' : 'persona',
          ...args,
        )
        .run();
      continue;
    }
    const id = nuevoId();
    const respuesta = conFirma(
      fotos || aclaracion ? texto : pedirResultado(texto, idioma === 'en'),
      idioma,
    );
    const lote = await db.batch([
      db
        .prepare(
          `UPDATE tickets SET datos_json=json_set(datos_json,'$.camila',json(?),'$.revisionCamila',json_object('ultimo',?,'resultado','en_hilo')),actualizado_en=datetime('now') WHERE ${condicion}`,
        )
        .bind(
          JSON.stringify({
            accion: 'respondio',
            anterior: previa?.id,
            por: aclaracion ? 'aclaracion' : 'orientacion',
            tema: fotos ? 'fotos_aprobadas' : 'ayuda',
            mensajeId: id,
            entrega: 'pendiente',
            en: new Date().toISOString(),
          }),
          id,
          ...args,
        ),
      db
        .prepare(
          "INSERT INTO ticket_mensajes(id,ticket_id,autor,texto) SELECT ?,?,'equipo',? WHERE EXISTS(SELECT 1 FROM tickets WHERE id=? AND json_extract(datos_json,'$.camila.mensajeId')=?)",
        )
        .bind(id, t.id, respuesta, t.id, id),
    ]);
    if (!lote[1]?.meta.changes) continue;
    let ok = false;
    try {
      ok = await avisar(t, respuesta, idioma);
    } catch {
      console.error('Camila: entrega de ticket interrumpida', t.id);
    }
    if (!ok) console.error('Camila: revisar entrega del ticket', t.id);
    await db
      .prepare(
        `UPDATE tickets SET estado=?,asignado_a=CASE WHEN ?=1 THEN NULL ELSE asignado_a END,datos_json=json_set(datos_json,'$.camila.entrega',?) WHERE id=? AND estado='abierto' AND asignado_a IS ? AND json_extract(datos_json,'$.camila.mensajeId')=? AND ${ultimo}=? ${fotos && ok ? ' AND ' + fotosAprobadas : ''}`,
      )
      .bind(
        ok ? (fotos ? 'cerrado' : 'respondido') : 'abierto',
        ok ? 1 : 0,
        ok ? 'aceptada' : 'fallida',
        t.id,
        t.asignado_a,
        id,
        id,
      )
      .run();
  }
}
