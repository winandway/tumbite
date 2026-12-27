import { soloPersonasSql } from './atencionPersonas';
import { normalizar } from './conocimiento';
import { conPermisoDeLaAppSql, enviadoConLineaSql } from './memoria';
import { enlaceDeGuia, guiaPorRuta, respuestaDeGuia, buscarGuias } from './buscadorDocs';
import { esCasoDeDinero } from './dinero';
import { estaMolesta, pideHumano } from './identidad';
import { sinMarcas, soloMarcas } from './marcasArchivo';

// Las únicas respuestas automatizables proceden de Docs. Nunca se publica la prosa de un hilo.
const inicio = 'drivers/get-started';
const temas = [
  [
    'inicio_conductor',
    /^(?:(?:hola|bueno dias|buenos dias|buen dia|buenas tardes|buenas noches) )?(?:(?:quiero|quisiera|deseo|como puedo|como hago para|como ago para) )?(?:ser conductor|(?:registrarme|afiliarme|trabajar) como conductor|activar y empezar a trabajar|empezar a trabajar|trabajar en divoox)(?: de divoox)?$/,
    [inicio],
  ],
  [
    'sonido',
    /\b(suena|suene|escucho|timbre|sonido|ring|sound|hear)\b/,
    ['drivers/test-your-ring', 'drivers/driver-notifications'],
  ],
  [
    'avisos',
    /\b(alertas?|notificaciones|notification[s]?|avisos)\b/,
    ['drivers/driver-notifications', 'drivers/test-your-ring'],
  ],
  ['ubicacion', /\b(gps|ubicacion|location)\b/, ['drivers/background-location']],
  [
    'conectar',
    /\b(conectarme|conectarse|conecto|go online)\b/,
    ['drivers/get-started', 'drivers/online-for-several-services'],
  ],
  [
    'invitacion',
    /\b(referidos?|invitar|invite|referral)\b/,
    ['drivers/invite-drivers-and-teams', 'drivers/invite-your-riders'],
  ],
  ['paquete', /\b(paquete|encomienda|package|parcel)\b/, ['ordering/send-package']],
  [
    'direccion',
    /\b(direccion|address|direcciones|addresses)\b/,
    ['ordering/saved-addresses', 'ordering/edit-address'],
  ],
  [
    'instalar',
    /\b(instalar|instalo|install|descargo|descargar|download)\b/,
    ['account/install-from-browser'],
  ],
  ['captura', /\b(captura|screenshot)\b/, ['account/send-screenshot-to-support']],
] as const;
const sensible =
  /\b(codigo|clave|contrasena|correo|cuenta|cedula|identidad|verificar|accidente|peligro|amenaza|fraude|robo|asalt\w*|emergencia|pago|cobr\w*|saldo|plata|dinero|descont\w*|bono|regalo|comision|cancel\w*|denuncia|acoso|reclamo|bloque\w*|password|email|account|identity|code|safety|police|danger|attack|emergency|accident|fraud|money|refund|payment|charge\w*|stolen|report|harassment|order|pedido)\b/;
const conexionSimple =
  /^(?:(?:todavia )?no (?:me )?(?:puedo|deja|sale(?: para)?) (?:conectar|conectarme)(?: como repartidor)?|como (?:me conecto|puedo conectarme|hago para conectarme)(?: en divoox driver)?|how (?:do|can) i go online|i can t go online)$/;
function temaDe(texto: string) {
  const t = normalizar(texto);
  if (
    t.length < 8 ||
    t.length > 220 ||
    sensible.test(t) ||
    esCasoDeDinero(texto) ||
    pideHumano(texto) ||
    estaMolesta(texto) ||
    /[@$]|https?:|\d{4}/i.test(texto)
  )
    return;
  // Aceptar variantes completas de registro sin extender una coincidencia a reclamos mixtos.
  const registro = t.replace(/^(hola|buenas|buenos dias|buenas tardes|buenas noches) /, '');
  if (
    /^(?:(?:como me (?:registro|inscribo|afilio)|como (?:puedo )?(?:registrarme|inscribirme|afiliarme)) como|que necesito para ser) (?:conductora?|repartidora?)(?: (?:en|de) divoox)?$/.test(
      registro,
    ) ||
    /^como empiezo a repartir con divoox$/.test(registro)
  )
    return temas[0];
  if (
    /^(?:trabajar (?:de|comp) conductor|trabajar como conductor (?:moto|carro)|como (?:hago|ago) para (?:yo )?trabajar con mi (?:moto|carro)|how (?:do i|can i) (?:register|sign up) as a driver)$/.test(
      registro,
    )
  )
    return temas[0];
  if (conexionSimple.test(registro)) return temas[4];
  const candidatos = temas.filter(([, p]) => p.test(t));
  if (candidatos.length === 1) return candidatos[0];
  if (candidatos.length === 2 && candidatos[0]?.[0] === 'sonido' && candidatos[1]?.[0] === 'avisos')
    return candidatos[0];
  return;
}
export function diagnostico(causa: string, texto: string) {
  const t = normalizar(texto);
  if (causa === 'viaje_trabado' || sensible.test(t) || esCasoDeDinero(texto)) return 'revision';
  if (
    /no (puedo|logro|me deja|se conecta|funciona|suena)|no abre|can t connect|doesn t work/.test(t)
  )
    return 'tecnico';
  if (
    /fuera de (la |mi )?(ciudad|pais)|de vacaciones|en reparacion|out of town|on vacation/.test(t)
  )
    return 'ausencia';
  if (/(sin|no (me )?(llegan|salen|recibo|hay)) (carreras|viajes|pedidos)|no rides/.test(t))
    return 'demanda';
  if (causa === 'sin_avisos' || causa === 'ofertas_sin_respuesta') return 'tecnico';
  if (causa === 'nunca_conectado') return 'inicio';
  return 'inactividad';
}
type Evidencia = {
  tema: string;
  ruta: string;
  exitos: number;
  fallos: number;
  personas: number[];
  canales: string[];
  avances?: number;
  cuentasTecnicas?: number;
};
function vacio() {
  return {
    mensajes: 0,
    preguntas: 0,
    humanas: 0,
    borradores: [] as { ruta: string; consultas: number; respuestas: number }[],
    usos: 0,
    confirmadas: 0,
    fallidas: 0,
    temas: [] as Evidencia[],
    canales: [] as { canal: string; n: number }[],
    incidentes: [] as { tema: string; n: number }[],
  };
}
type Datos = ReturnType<typeof vacio>;
type Modo = 'observacion' | 'piloto' | 'activo' | 'pausa';
const nuevo = () => ({
  modo: 'observacion' as Modo,
  manual: false,
  datos: vacio(),
  publicado: vacio(),
  fecha: '',
  chat: 0,
  ticket: 0,
  finChat: -1,
  finTicket: -1,
  vueltas: 0,
  recuento: undefined as { posicion: number; total: number; contada: boolean } | undefined,
});
type Motor = ReturnType<typeof nuevo>;
export function leerMotor(valor: string | null): Motor {
  return valor ? (JSON.parse(valor) as Motor) : nuevo();
}
function cubeta(id: string) {
  let h = 0;
  for (const c of id) h = (31 * h + c.charCodeAt(0)) % 4093;
  return h;
}
function validez(e: Evidencia) {
  return Math.max(e.personas.length, e.cuentasTecnicas ?? 0) >= 3 && e.fallos === 0;
}
export function corte(d: Datos) {
  const elegibles = d.temas.filter(
    (e) =>
      validez(e) &&
      !d.temas.some((o) => o.tema === e.tema && o.ruta !== e.ruta && (o.exitos > 0 || !!o.avances)),
  );
  return {
    ...d,
    activas: elegibles.length,
    temas: d.temas.map(({ personas, ...e }) => ({
      ...e,
      personas: Math.max(personas.length, e.cuentasTecnicas ?? 0),
      apta: elegibles.some((x) => x.ruta === e.ruta && x.tema === e.tema),
    })),
  };
}
// Una respuesta libre debe contener una acción y su objeto. Nunca copiar la frase.
const acciones: [RegExp, string][] = [
  [/\b(probar|prueba|test|check)\b.{0,45}\b(timbre|sonido|ring|sound)\b/, 'drivers/test-your-ring'],
  [
    /\b(activa|habilita|permite|enable|allow)\b.{0,42}\b(notificaciones|avisos|notifications)\b/,
    'drivers/driver-notifications',
  ],
  [
    /\b(ubicacion|location)\b.{0,45}\b(segundo plano|siempre|always|background)\b/,
    'drivers/background-location',
  ],
  [
    /\b(toca|pulsa|presiona|tap)\b.{0,34}\b(conectarse|conectarme|go online)\b/,
    'drivers/get-started',
  ],
  [
    /\b(agrega|agregar|add|install)\b.{0,50}\b(pantalla de inicio|home screen)\b/,
    'account/install-from-browser',
  ],
  [
    /\b(adjuntar|adjunta|attach)\b.{0,32}\b(captura|screenshot)\b/,
    'account/send-screenshot-to-support',
  ],
  [/\b(guarda|guardar|save)\b.{0,32}\b(direccion|address)\b/, 'ordering/saved-addresses'],
  [
    /\b(toca|pulsa|elige|tap|select)\b.{0,36}\b(envios|enviar paquete|send package)\b/,
    'ordering/send-package',
  ],
];
function extraer(solucion: string) {
  const enlaces = new Set(
    [...solucion.matchAll(/https:\/\/divoox\.com(?:\/es)?\/docs\/([a-z0-9/-]+)/gi)].map(
      (x) => x[1],
    ),
  );
  if (enlaces.size) return enlaces.size === 1 ? [...enlaces][0] : null;
  const t = normalizar(solucion);
  if (/\b(no|nunca|never|don t|not)\b/.test(t)) return null;
  const opciones = acciones.filter(([re]) => re.test(t));
  return opciones.length === 1 ? opciones[0]?.[1] : null;
}
function proponer(d: Datos, q: string, a: string) {
  if (
    q.length < 10 ||
    sensible.test(normalizar(q)) ||
    esCasoDeDinero(q) ||
    pideHumano(q) ||
    estaMolesta(q)
  )
    return;
  const idioma = /\b(how|where|can|what|my|the)\b/i.test(q) ? 'en' : 'es';
  const guia = buscarGuias(q, idioma, 1)[0]?.guia;
  if (!guia) return;
  const ruta = guia.ruta;
  const coincide =
    extraer(a) === ruta || buscarGuias(a.slice(0, 220), idioma, 1)[0]?.guia.ruta === ruta;
  const f = d.borradores.find((x) => x.ruta === ruta);
  if (f) {
    f.consultas++;
    if (coincide) f.respuestas++;
  } else if (d.borradores.length < 80)
    d.borradores.push({ ruta, consultas: 1, respuestas: coincide ? 1 : 0 });
}
// Evaluar la frase original. Quitar signos primero convertiría preguntas y rechazos en votos.
export function confirmaResultado(texto: string) {
  if (!/^[a-záéíóúüñ\s¡!.,]+$/i.test(texto) || texto.includes('...')) return false;
  return /^(gracias |thanks )?(ya funciona|ya me funciona|ya me funciono|ya lo resolvi|ya se resolvio|ahora si funciona|ya funciono|ya pude|ya resolvi|ya se soluciono|se soluciono|problema resuelto|me funciono|it worked|it works now|resolved|fixed)( gracias| thanks)?$/.test(
    normalizar(texto),
  );
}
// Solo durante este análisis. No persiste usuarios, ni siquiera en la configuración del motor.
const cargasPorGuia = new WeakMap<Evidencia, Set<string>>();
const negativas = [
  'sigue igual',
  'sigue sin funcionar',
  'no me funciona',
  'no funciona',
  'no funciono',
  'no me funciono',
  'no sirvio',
  'no pude',
  'no se resolvio',
  'still not working',
  'did not work',
  'didn t work',
  'it didn t work',
  'it did not work',
];
export const falloBreve = (texto: string) => negativas.includes(normalizar(texto));
export function observar(
  m: Motor,
  canal: string,
  pregunta: string,
  solucion: string,
  resultado: string,
  id: string,
  humana: boolean,
  usada = false,
  reportada = false,
  primeraLicencia = false,
  rutaUsada?: string,
) {
  const d = m.datos;
  const r = normalizar(resultado);
  const fallo = reportada || negativas.some((f) => (' ' + r + ' ').includes(' ' + f + ' '));
  const exito = !fallo && confirmaResultado(resultado);
  if (usada) {
    d.usos++;
    if (fallo) d.fallidas++;
    if (exito) d.confirmadas++;
  }
  const clasificado = temaDe(pregunta);
  const tema =
    usada && rutaUsada && !clasificado?.[2].some((x) => x === rutaUsada)
      ? temas.find(
          (t) =>
            t[2].some((x) => x === rutaUsada) &&
            (rutaUsada !== 'drivers/driver-notifications' || t[0] === 'avisos'),
        )
      : clasificado;
  if (!tema) return;
  // La subida prueba un paso del registro, nunca aprobación ni resolución del ticket.
  const avance = primeraLicencia && tema[0] === 'inicio_conductor' && !usada && !!id;
  if (!fallo && !avance && !(humana && exito)) return;
  const ruta = usada && rutaUsada ? rutaUsada : extraer(solucion);
  if (!ruta || !tema[2].some((x) => x === ruta)) return;
  let e = d.temas.find((x) => x.tema === tema[0] && x.ruta === ruta);
  if (!e) {
    e = { tema: tema[0], ruta, exitos: 0, fallos: 0, personas: [], canales: [] };
    d.temas.push(e);
  }
  if (!e.canales.includes(canal)) e.canales.push(canal);
  if (fallo) {
    e.fallos++;
    return;
  }
  if (avance) {
    const cuentas = cargasPorGuia.get(e) ?? new Set<string>();
    cargasPorGuia.set(e, cuentas);
    cuentas.add(id);
    e.avances = cuentas.size;
  } else e.exitos++;
  if (id && e.personas.length < 3 && !e.personas.includes(cubeta(id))) e.personas.push(cubeta(id));
}
async function estado(db: D1Database) {
  return (
    (await db.prepare("SELECT valor FROM config WHERE clave='camila2'").first<{ valor: string }>())
      ?.valor ?? null
  );
}
export async function resolver(
  db: D1Database,
  pregunta: string,
  idioma: 'es' | 'en',
  rol?: string | null,
  id = '',
) {
  const tema = temaDe(pregunta);
  if (!tema) return null;
  const simple = normalizar(pregunta).replace(
    /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hi) /,
    '',
  );
  if (tema[0] === 'conectar' && !conexionSimple.test(simple)) return null;
  if (
    tema[0] === 'avisos' &&
    !/^(?:(?:como (?:activo|habilito|permito|activar|puedo activar)|no (?:me llegan|recibo|me salen)) (?:las |los )?(?:notificaciones|avisos)(?: de divoox driver)?|how do i enable notifications|i (?:do not|don t) get notifications)$/.test(
      simple,
    )
  )
    return null;
  const m = leerMotor(await estado(db));
  if (
    !['activo', 'piloto'].includes(m.modo) ||
    !m.fecha ||
    Date.now() - Date.parse(m.fecha) > 48 * 3600000
  )
    return null;
  if (m.modo === 'piloto' && (!id || cubeta(id) % 10 !== 0)) return null;
  const e = corte(m.publicado).temas.find((x) => x.tema === tema[0] && x.apta);
  if (
    !e ||
    !tema[2].some((x) => x === e.ruta) ||
    m.datos.temas.some((x) => x.tema === e.tema && x.fallos)
  )
    return null;
  if (e.ruta.startsWith('drivers/') && rol !== 'repartidor') return null;
  if (e.ruta.startsWith('ordering/') && rol !== 'cliente') return null;
  const rechazo = await db
    .prepare("SELECT 1 FROM camila_conocimiento WHERE id=? AND estado='rechazada'")
    .bind('docs2-' + e.ruta.replaceAll('/', '-'))
    .first();
  if (rechazo) return null;
  const guia = guiaPorRuta(e.ruta, idioma);
  if (!guia) return null;
  const en = idioma === 'en';
  const paso = guia.pasos[0];
  if (
    paso &&
    (e.ruta === 'drivers/online-for-several-services' || e.ruta === 'drivers/driver-notifications')
  ) {
    const ayuda =
      e.ruta === 'drivers/driver-notifications'
        ? en
          ? 'If the app does not ask, open your phone settings and enable notifications for Divoox Driver.'
          : 'Si la app no te lo pide, abre los ajustes de tu celular y activa las notificaciones de Divoox Driver.'
        : en
          ? 'If the slider is missing or an error appears, tell me what the screen says.'
          : 'Si no ves la barra o aparece un error, dime qué dice la pantalla.';
    return {
      texto: pedirResultado([paso, ayuda, enlaceDeGuia(e.ruta, idioma)].join('\n\n'), en),
      ruta: e.ruta,
    };
  }
  return {
    texto: pedirResultado(respuestaDeGuia(guia, idioma, e.tema === 'inicio_conductor' ? 2 : 4), en),
    ruta: e.ruta,
  };
}
const espera =
  'COALESCE((SELECT MAX(creado_en) FROM ticket_mensajes WHERE ticket_id=tickets.id),creado_en)';
export async function priorizar(db: D1Database) {
  const r = await db
    .prepare(
      `UPDATE tickets SET prioridad='urgente' WHERE id IN (
 SELECT id FROM tickets WHERE estado='abierto' AND COALESCE(prioridad,'')<>'urgente'
 AND ${espera}<=datetime('now','-4 hours') AND COALESCE((SELECT autor FROM ticket_mensajes WHERE ticket_id=tickets.id ORDER BY creado_en DESC,rowid DESC LIMIT 1),'persona')='persona'
 ORDER BY creado_en LIMIT 20) AND estado='abierto'`,
    )
    .run();
  return r.meta.changes;
}

type Fila = {
  numero: number;
  canal: string;
  autor: string;
  texto: string;
  marca: string | null;
  usuario: string | null;
  reportada: number;
  previa: string | null;
  siguiente: string | null;
  segundo: string | null;
  reciente: number;
  primera: number;
};
// Índices por hilo y fecha. Solo se inspeccionan vecinos dentro del mismo canal y de 48 horas.
const candidataLicencia = `m.autor IN ('camila','equipo') AND p.usuario_id IS NOT NULL
 AND m.texto LIKE '%divoox.com%/docs/drivers/get-started%'`;
// C-CAMILA-SOPORTE-SIN-PERMISO: ningún «no» guardado saca a nadie de la cuenta. Quedan fuera quien pidió que la
// atiendan personas y lo escrito DENTRO de una app sin el permiso de la app.
const queEntra = (ticket: boolean) =>
  ticket
    ? `NOT EXISTS (SELECT 1 FROM camila_personas cp WHERE cp.usuario_id=p.usuario_id AND ${soloPersonasSql('cp')})
 AND (NOT (json_valid(p.datos_json) AND json_extract(p.datos_json,'$.desde') IS 'app')
 OR EXISTS (SELECT 1 FROM camila_personas cp WHERE cp.usuario_id=p.usuario_id AND ${conPermisoDeLaAppSql('cp')}))`
    : `NOT (${soloPersonasSql('p')}) AND (m.canal<>'app' OR ${conPermisoDeLaAppSql('p')} OR ${enviadoConLineaSql('m')})`;
function consulta(ticket: boolean, modo: 'analisis' | 'indice' | 'detalle' = 'analisis') {
  const tabla = ticket ? 'ticket_mensajes' : 'camila_mensajes';
  const llave = ticket ? 'ticket_id' : 'persona_id';
  const origen = ` FROM ${tabla} m JOIN ${ticket ? 'tickets' : 'camila_personas'} p ON p.id=m.${llave}
 WHERE m.rowid>? AND m.rowid<=? AND ${queEntra(ticket)}`;
  if (modo === 'indice')
    return `SELECT ${ticket ? 1 : 0} fuente,m.rowid numero,p.usuario_id usuario ${origen} AND ${candidataLicencia}`;
  const vecino = (antes: boolean, segundo = false) => {
    const op = antes ? '<' : '>',
      orden = antes ? 'DESC' : 'ASC';
    return `(SELECT CASE WHEN v.autor='persona' THEN substr(v.texto,1,400) END FROM ${tabla} v WHERE v.${llave}=m.${llave}
 ${ticket ? '' : 'AND v.canal=m.canal'} AND v.creado_en BETWEEN datetime(m.creado_en,'-48 hours') AND datetime(m.creado_en,'+48 hours')
 AND (v.creado_en,v.rowid) ${op} (m.creado_en,m.rowid) ORDER BY v.creado_en ${orden},v.rowid ${orden} LIMIT 1${segundo ? ' OFFSET 1' : ''})`;
  };
  return `SELECT ${ticket ? 1 : 0} fuente,m.rowid numero,m.autor,substr(m.texto,1,2500) texto,p.usuario_id usuario,
 m.creado_en>=datetime('now','-24 hours') reciente,
 CASE WHEN ${candidataLicencia}
 THEN (SELECT MIN(d.creado_en) FROM conductor_documentos d
 WHERE d.conductor_id=p.usuario_id AND d.tipo IN ('licencia_moto','licencia_conducir'))
 BETWEEN datetime(m.creado_en,'+1 second') AND MIN(datetime(m.creado_en,'+48 hours'),datetime('now')) END primera,
 ${
   ticket
     ? `'ticket' canal,0 reportada, CASE WHEN json_valid(p.datos_json) AND (json_extract(p.datos_json,'$.camila.mensajeId')=m.id OR json_extract(p.datos_json,'$.camila.anterior')=m.id)
 THEN COALESCE(json_extract(p.datos_json,'$.camila.aprendida'),'automatica') END marca`
     : 'm.canal,m.reportado_en IS NOT NULL reportada,m.herramienta marca'
 },
 CASE WHEN m.autor<>'persona' THEN ${vecino(true)} END previa,
 CASE WHEN m.autor<>'persona' THEN ${vecino(false)} END siguiente,
 CASE WHEN m.autor<>'persona' AND lower(trim(${vecino(false)})) IN ('gracias','ok','thanks','thank you') THEN ${vecino(false, true)} END segundo
 ${
   modo === 'detalle'
     ? `FROM ${tabla} m JOIN ${ticket ? 'tickets' : 'camila_personas'} p ON p.id=m.${llave}
 WHERE m.rowid IN (SELECT numero FROM pagina WHERE fuente=${ticket ? 1 : 0})`
     : origen + ' ORDER BY m.rowid LIMIT 350'
 }`;
}
function contar(m: Motor, r: Fila) {
  const d = m.datos;
  d.mensajes++;
  const fila = d.canales.find((x) => x.canal === r.canal);
  if (fila) fila.n++;
  else d.canales.push({ canal: r.canal, n: 1 });
  if (r.autor === 'persona') {
    if (r.marca === 'sin_respuesta') return;
    // La nota de un archivo la escribe el sistema: no es una pregunta suya.
    if (soloMarcas(r.texto)) return;
    d.preguntas++;
    const tema = temaDe(sinMarcas(r.texto));
    if (r.reciente && tema) {
      const i = d.incidentes.find((x) => x.tema === tema[0]);
      if (i) i.n++;
      else d.incidentes.push({ tema: tema[0], n: 1 });
    }
    return;
  }
  const humana = r.autor === 'equipo' && (!r.marca || r.marca.startsWith('gerencia:'));
  if ((humana || r.marca === 'no_supo' || r.marca === 'traspaso') && r.previa)
    proponer(d, r.previa, humana ? r.texto : '');
  if (humana) d.humanas++;
  const usada = Boolean(r.marca?.startsWith('aprendida:'));
  if (humana || usada || r.reportada || r.primera || r.texto.includes('/docs/' + inicio))
    observar(
      m,
      r.canal,
      r.previa ?? '',
      r.texto,
      r.segundo ?? r.siguiente ?? '',
      r.usuario ?? '',
      humana,
      usada,
      !!r.reportada,
      !!r.primera,
      usada ? r.marca?.slice('aprendida:'.length) : undefined,
    );
}
// Solo la guía de inicio acredita primeras licencias. Las recomendaciones de los dos canales
// se agrupan por cuenta. La última fila se vuelve a leer como ancla en la siguiente página,
// de modo que basta un indicador de si ya contó esa cuenta. No se guarda su identidad.
async function completarAvances(db: D1Database, m: Motor) {
  const avance = m.recuento!;
  const { results } = await db
    .prepare(
      `
    WITH pagina AS MATERIALIZED (
      ${consulta(false, 'indice')}
      UNION ALL
      ${consulta(true, 'indice')}
      ORDER BY usuario, fuente, numero LIMIT 350 OFFSET ?
    )
    ${consulta(false, 'detalle')}
    UNION ALL
    ${consulta(true, 'detalle')}
    ORDER BY usuario, fuente, numero`,
    )
    .bind(0, m.finChat, 0, m.finTicket, avance.posicion)
    .all<Fila>();
  let actual: string | null = null;
  for (const fila of results) {
    if (actual !== null && fila.usuario !== actual) avance.contada = false;
    actual = fila.usuario;
    if (!fila.primera || avance.contada) continue;
    const comprobacion = nuevo();
    contar(comprobacion, fila);
    if (comprobacion.datos.temas.some((e) => e.avances)) {
      avance.total++;
      avance.contada = true;
    }
  }
  if (results.length === 350) {
    avance.posicion += 349;
    return false;
  }
  const guia = m.datos.temas.find((e) => e.tema === 'inicio_conductor' && e.ruta === inicio);
  if (guia) guia.avances = avance.total;
  m.recuento = undefined;
  return true;
}
// Solo acciones observables posteriores a una indicación del sistema. No se atribuye causalidad.
// COUNT DISTINCT deduplica varios avisos y no saca identificadores de la base.
async function avancesDriver(db: D1Database, m: Motor) {
  // Sin historial no hay indicaciones. CROSS JOIN mantiene el corte de mensajes primero.
  if (m.finChat === 0) return;
  const fila = await db
    .prepare(
      `select  count(distinct case when permiso and primer_dispositivo between datetime(aviso,'+1 second') and datetime(aviso,'+48 hours') then cuenta end) avisos,
 count(distinct case when conectar and primera_oferta between datetime(aviso,'+1 second') and datetime(aviso,'+48 hours') then cuenta end) conectar
FROM (
 SELECT p.usuario_id cuenta,m.creado_en aviso,
 ((instr(m.texto,'permite la ubicación y las notificaciones')>0) OR (instr(m.texto,'notificaciones de Divoox Driver')>0 AND instr(m.texto,'Permitir')>0) OR (instr(m.texto,'celular registrado para recibir avisos de Divoox Driver')>0 AND instr(m.texto,'Permitir')>0) OR (instr(m.texto,'phone registered for Divoox Driver alerts')>0 AND instr(m.texto,'Allow')>0)) permiso,
 (instr(m.texto,'ya está aprobada')>0 AND instr(m.texto,'Conectarse')>0) conectar,
 (SELECT min(d.creado_en) FROM dispositivos d WHERE d.usuario_id=p.usuario_id AND d.app='repartidor' AND d.creado_en<=datetime('now')) primer_dispositivo,
 (SELECT min(o.creada_en) FROM ofertas_operacion o WHERE o.conductor_id=p.usuario_id AND o.creada_en<=datetime('now')) primera_oferta
 FROM camila_mensajes m CROSS JOIN camila_personas p ON p.id=m.persona_id CROSS JOIN usuarios u ON u.id=p.usuario_id
 WHERE m.herramienta='aviso_trabada' AND m.canal='whatsapp' AND m.autor='camila' AND m.reportado_en IS NULL AND m.rowid<=?
 AND NOT (${soloPersonasSql('p')}) AND u.rol='repartidor' AND u.es_prueba=0
 AND NOT EXISTS(SELECT 1 FROM camila_mensajes x WHERE x.persona_id=p.id AND x.autor='persona' AND x.creado_en BETWEEN m.creado_en AND datetime(m.creado_en,'+48 hours') AND EXISTS(SELECT 1 FROM json_each(?) f WHERE instr(replace(replace(replace(replace(replace(replace(lower(x.texto),'ó','o'),'Ó','o'),'''',' '),'’',' '),char(10),' '),'  ',' '),f.value)>0))
)`,
    )
    .bind(m.finChat, JSON.stringify(negativas))
    .first<{ avisos: number; conectar: number }>();
  if (!fila) throw new Error('Camila: faltan los avances de Driver');
  for (const [tema, ruta, n] of [
    ['avisos', 'drivers/driver-notifications', fila.avisos],
    ['conectar', 'drivers/online-for-several-services', fila.conectar],
  ] as const) {
    if (!n) continue;
    let e = m.datos.temas.find((x) => x.tema === tema && x.ruta === ruta);
    if (!e) {
      e = { tema, ruta, personas: [], exitos: 0, fallos: 0, canales: [] };
      m.datos.temas.push(e);
    }
    if (!e.canales.includes('whatsapp')) e.canales.push('whatsapp');
    e.avances = n;
    e.cuentasTecnicas = n;
  }
}

async function guardar(db: D1Database, anterior: string | null, m: Motor) {
  const r = await db
    .prepare(
      `INSERT INTO config(clave,valor) VALUES('camila2',?)
 ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor,actualizado_en=datetime('now') WHERE config.valor=?`,
    )
    .bind(JSON.stringify(m), anterior)
    .run();
  return r.meta.changes > 0;
}
export async function modoMotor(db: D1Database, modo: Modo) {
  const anterior = await estado(db);
  const m = leerMotor(anterior);
  if (modo === 'activo' && m.modo !== 'piloto') return false;
  if ((modo === 'activo' || modo === 'piloto') && !m.vueltas) return false;
  return guardar(db, anterior, { ...m, modo, manual: true });
}
// Dos páginas por minuto propio. Un ciclo nuevo vuelve a evaluar las correcciones y bajas.
// La marca de avance y los contadores se guardan juntos con control de concurrencia.
export async function procesar(db: D1Database, atender?: () => Promise<void>) {
  const anterior = await estado(db);
  const m = leerMotor(anterior);
  if (m.modo === 'pausa') return;
  if (
    m.modo !== 'observacion' &&
    Date.now() - Date.parse(m.fecha) < 48 * 3600000 &&
    new Date().getUTCMinutes() % 5 === 0
  ) {
    await atender?.();
    await priorizar(db);
  }
  if (m.finChat === -1) {
    if (m.fecha && Date.now() - Date.parse(m.fecha) < 3600000) return;
    const fin = await db
      .prepare(
        'SELECT COALESCE((SELECT MAX(rowid) FROM camila_mensajes),0) chat,COALESCE((SELECT MAX(rowid) FROM ticket_mensajes),0) ticket',
      )
      .first<{ chat: number; ticket: number }>();
    if (!fin) throw new Error('Camila no pudo fijar el corte del historial');
    m.finChat = fin.chat;
    m.finTicket = fin.ticket;
  }
  const reanudado = m.chat > 0 || m.ticket > 0;
  for (const ticket of [false, true]) {
    const cursor = ticket ? m.ticket : m.chat,
      fin = ticket ? m.finTicket : m.finChat;
    if (cursor >= fin) continue;
    const { results } = await db.prepare(consulta(ticket)).bind(cursor, fin).all<Fila>();
    for (const r of results) contar(m, r);
    const hasta = results.length < 350 ? fin : (results.at(-1)?.numero ?? fin);
    if (ticket) m.ticket = hasta;
    else m.chat = hasta;
  }
  if (m.chat >= m.finChat && m.ticket >= m.finTicket) {
    if (m.recuento) {
      if (!(await completarAvances(db, m))) return guardar(db, anterior, m);
    } else if (reanudado && m.datos.temas.some((e) => e.avances)) {
      // La vuelta de hoy ya consumió su página. El recuento comienza en la siguiente.
      m.recuento = { posicion: 0, total: 0, contada: false };
      return guardar(db, anterior, m);
    }
    await avancesDriver(db, m);
    await prepararGuias(db, m.datos);
    m.publicado = m.datos;
    if (!m.manual && m.vueltas === 0 && m.modo === 'observacion') m.modo = 'piloto';
    m.fecha = new Date().toISOString();
    m.vueltas++;
    m.datos = vacio();
    m.chat = m.ticket = 0;
    m.finChat = m.finTicket = -1;
  }
  return guardar(db, anterior, m);
}
export async function tablero(db: D1Database) {
  const m = leerMotor(await estado(db));
  const tickets = await db
    .prepare(
      `SELECT COUNT(*) abiertos,COUNT(*) FILTER(WHERE asignado_a IS NULL) libres,
 COUNT(*) FILTER(WHERE ${espera}<=datetime('now','-24 hours')) vencidos FROM tickets WHERE estado='abierto'`,
    )
    .first();
  const casos = await db
    .prepare(
      "SELECT COUNT(*) abiertos, COUNT(*) FILTER(WHERE creado_en<=datetime('now','-24 hours')) vencidos FROM camila_casos WHERE estado='abierto'",
    )
    .first();
  const { results } = await db
    .prepare(
      `SELECT s.causa,
 (SELECT group_concat(texto,' ') FROM (SELECT substr(m.texto,1,250) texto FROM camila_mensajes m
 WHERE m.persona_id=p.id AND m.creado_en>=s.abierto_en AND m.autor='persona' AND COALESCE(m.herramienta,'')<>'sin_respuesta' ORDER BY creado_en DESC LIMIT 4)) texto
 FROM trabadas_seguimiento s LEFT JOIN camila_personas p ON p.usuario_id=s.conductor_id
 WHERE s.estado='necesita_persona' AND s.cerrado_en IS NULL`,
    )
    .all<{ causa: string; texto: string | null }>();
  const grupos = new Map<string, number>();
  for (const r of results) {
    const k = diagnostico(r.causa, r.texto ?? '');
    grupos.set(k, (grupos.get(k) ?? 0) + 1);
  }
  return {
    modo: m.modo,
    fecha: m.fecha,
    vueltas: m.vueltas,
    procesando: m.datos.mensajes,
    datos: corte(m.publicado),
    conteos: { tickets, casos, grupos: Object.fromEntries(grupos) },
  };
}
export async function expediente(db: D1Database, usuario: string) {
  const r = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE usuario_id=?1 AND estado='abierto') tickets,
 (SELECT COUNT(*) FROM conductor_documentos WHERE conductor_id=?1 AND estado='pendiente') documentos,
 EXISTS(SELECT 1 FROM confirmaciones WHERE usuario_id=?1 AND usada_en IS NULL AND expira_en>datetime('now')) enlace,
 s.causa,s.avisos,s.via,s.abierto_en,
 (SELECT group_concat(texto,' ') FROM (SELECT substr(m.texto,1,250) texto FROM camila_mensajes m
 WHERE m.persona_id=p.id AND m.creado_en>=s.abierto_en AND m.autor='persona' AND COALESCE(m.herramienta,'')<>'sin_respuesta' ORDER BY creado_en DESC LIMIT 4)) texto
 FROM camila_personas p LEFT JOIN trabadas_seguimiento s ON s.conductor_id=p.usuario_id AND s.cerrado_en IS NULL WHERE p.usuario_id=?1`,
    )
    .bind(usuario)
    .first<{
      tickets: number;
      documentos: number;
      enlace: number;
      causa: string | null;
      texto: string | null;
      avisos: number | null;
      via: string | null;
    }>();
  return r
    ? {
        tickets: r.tickets,
        documentos: r.documentos,
        enlace: !!r.enlace,
        avisos: r.avisos,
        via: r.via,
        grupo: r.causa ? diagnostico(r.causa, r.texto ?? '') : null,
      }
    : null;
}

// Solo responsables globales designados, sin cambiar permisos ni reemplazar al asignado.
export async function repartir(db: D1Database, responsables: string) {
  const correos = responsables
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (!correos.length) return 0;
  const r = await db
    .prepare(
      `WITH responsables AS (
 SELECT u.id,row_number() OVER(ORDER BY u.id)-1 pos,COUNT(*) OVER() n FROM usuarios u
 WHERE u.rol='admin' AND u.activo=1 AND u.es_prueba=0 AND u.correo IN(SELECT value FROM json_each(?))
 AND NOT EXISTS(SELECT 1 FROM equipo_cuentas e WHERE e.usuario_id=u.id AND e.estado<>'activo')),
 cola AS MATERIALIZED (SELECT id,row_number() OVER(ORDER BY creado_en,id)-1 pos FROM tickets WHERE estado='abierto'
 AND asignado_a IS NULL AND creado_en<=datetime('now','-1 hour') AND
 (prioridad='urgente' OR json_extract(CASE WHEN json_valid(datos_json) THEN datos_json ELSE '{}' END,'$.camila.accion')='equipo')
 ORDER BY creado_en,id LIMIT 20)
 UPDATE tickets SET asignado_a=(SELECT r.id FROM responsables r JOIN cola c ON c.pos%r.n=r.pos WHERE c.id=tickets.id)
 WHERE id IN(SELECT id FROM cola) AND EXISTS(SELECT 1 FROM responsables) AND asignado_a IS NULL AND estado='abierto'`,
    )
    .bind(JSON.stringify(correos))
    .run();
  return r.meta.changes;
}

// Hasta seis propuestas por ciclo. Una guía rechazada o editada nunca se sobrescribe.
async function prepararGuias(db: D1Database, d: Datos) {
  const lista = d.borradores
    .filter((f) => f.respuestas > 0 || f.consultas >= 2)
    .sort((a, b) => b.respuestas - a.respuestas || b.consultas - a.consultas);
  if (!lista.length) return;
  const { results } = await db
    .prepare('SELECT id FROM camila_conocimiento WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(lista.map((f) => 'docs2-' + f.ruta.replaceAll('/', '-'))))
    .all<{ id: string }>();
  const conocidas = new Set(results.map((x) => x.id));
  const lote = [];
  for (const f of lista) {
    const id = 'docs2-' + f.ruta.replaceAll('/', '-');
    if (conocidas.has(id)) continue;
    const es = guiaPorRuta(f.ruta, 'es'),
      en = guiaPorRuta(f.ruta, 'en');
    if (!es || !en) continue;
    lote.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO camila_conocimiento (id,pregunta_es,pregunta_en,respuesta_es,respuesta_en,veces,estado)
 VALUES(?,?,?,?,?,?,'propuesta')`,
        )
        .bind(
          id,
          (es.preguntas[0] ?? es.titulo).slice(0, 300),
          (en.preguntas[0] ?? en.titulo).slice(0, 300),
          respuestaDeGuia(es, 'es', 2).slice(0, 2000),
          respuestaDeGuia(en, 'en', 2).slice(0, 2000),
          f.consultas,
        ),
    );
    if (lote.length === 6) break;
  }
  if (lote.length) await db.batch(lote);
}
export async function habilitada(db: D1Database) {
  const m = leerMotor(await estado(db));
  return (
    (m.modo === 'activo' || m.modo === 'piloto') && Date.now() - Date.parse(m.fecha) < 48 * 3600000
  );
}
export async function ausencias(db: D1Database, ids: string[]) {
  const pausa = new Set<string>();
  if (!ids.length || !(await habilitada(db))) return pausa;
  const { results } = await db
    .prepare(
      `SELECT p.usuario_id id,(SELECT m.texto FROM camila_mensajes m WHERE m.persona_id=p.id AND m.autor='persona' AND m.creado_en>=s.abierto_en AND m.creado_en>datetime('now','-7 days') AND COALESCE(m.herramienta,'')<>'sin_respuesta' AND (m.canal<>'app' OR ${conPermisoDeLaAppSql('p')}) ORDER BY m.creado_en DESC,m.rowid DESC LIMIT 1) texto FROM camila_personas p JOIN trabadas_seguimiento s ON s.conductor_id=p.usuario_id AND s.cerrado_en IS NULL WHERE NOT (${soloPersonasSql('p')}) AND p.usuario_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(ids))
    .all<{ id: string; texto: string | null }>();
  for (const r of results)
    if (r.texto && diagnostico('sin_conectarse', r.texto) === 'ausencia') pausa.add(r.id);
  return pausa;
}

export async function confirmarDesdeChat(
  env: import('../env').Env,
  db: D1Database,
  id: string,
  idioma: 'es' | 'en',
) {
  const en = idioma === 'en';
  const u = await db
    .prepare(`SELECT id,correo,nombre,correo_confirmado_en FROM usuarios WHERE id=? AND activo=1`)
    .bind(id)
    .first<{ id: string; correo: string; nombre: string; correo_confirmado_en: string | null }>();
  if (!u) return null;
  if (u.correo_confirmado_en)
    return en ? 'Your email is already confirmed.' : 'Tu correo ya está confirmado.';
  // Reserva atómica usando la propia confirmación. Nunca se permite indicar otro destinatario.
  const { nuevoToken, sha256 } = await import('../cripto');
  const token = nuevoToken();
  const r = await db
    .prepare(
      // C-ENLACE-CORREO-LIGADO: el enlace nace ligado al correo al que sale.
      `INSERT INTO confirmaciones(id,usuario_id,expira_en,correo)
 SELECT ?1,?2,datetime('now','+2 days'),lower(?3) WHERE EXISTS(SELECT 1 FROM usuarios WHERE id=?2 AND activo=1 AND correo=?3 AND correo_confirmado_en IS NULL)
 AND NOT EXISTS(SELECT 1 FROM confirmaciones WHERE usuario_id=?2 AND creada_en>datetime('now','-10 minutes'))
 AND (SELECT COUNT(*) FROM confirmaciones WHERE usuario_id=?2 AND creada_en>datetime('now','-24 hours'))<4`,
    )
    .bind(await sha256(token), id, u.correo)
    .run();
  if (!r.meta.changes)
    return en
      ? 'Check your inbox and spam folder. Please wait before requesting another link.'
      : 'Revisa tu bandeja de entrada y el correo no deseado. Espera antes de pedir otro enlace.';
  const { correoDeConfirmacion } = await import('../avisos');
  const salida = await correoDeConfirmacion(env, {
    correo: u.correo,
    nombre: u.nombre,
    idioma,
    token,
  });
  if (!salida.ok) {
    console.error('Camila: falló el envío de confirmación');
    return null;
  }
  return en
    ? 'I sent a confirmation link to your account email. Open it to confirm your email.'
    : 'Envié el enlace al correo de tu cuenta. Ábrelo para confirmar tu correo.';
}

// Se pregunta en el mismo envío de una guía, nunca en un mensaje proactivo aparte.
export function pedirResultado(texto: string, en: boolean) {
  return (
    texto +
    (en
      ? '\n\nDid this help? Reply “It worked” or “Still not working”.'
      : '\n\n¿Te sirvió? Responde «Ya funciona» o «Sigue igual».')
  );
}
export async function conSeguimiento(db: D1Database, texto: string, en: boolean) {
  const ruta = extraer(texto);
  if (
    !ruta ||
    !temas.some((t) => t[2].some((r) => r === ruta)) ||
    texto.length > 850 ||
    sensible.test(normalizar(texto)) ||
    texto.includes('?') ||
    !(await habilitada(db))
  )
    return texto;
  return pedirResultado(texto, en);
}

// Desambiguar solo una pregunta corta sobre la alerta inmediatamente anterior.
export function consultaAviso(pregunta: string, aviso: string | null, idioma: 'es' | 'en') {
  if (
    !aviso ||
    !/^(como lo hago|como las activo|como hago eso|how do i do that|how do i enable them)$/.test(
      normalizar(pregunta),
    )
  )
    return pregunta;
  if (
    !/celular registrado para recibir avisos de Divoox Driver|phone registered for Divoox Driver alerts/.test(
      aviso,
    )
  )
    return pregunta;
  return idioma === 'en' ? 'How do I enable notifications?' : '¿Cómo activo las notificaciones?';
}
