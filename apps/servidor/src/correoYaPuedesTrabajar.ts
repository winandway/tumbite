import { DOMINIO_PUBLICO, envolverCorreo, escaparCorreo } from './correo';
import type { ClaveDoc, DocKyc } from './kycSimple';

/**
 * C-CORREO-YA-PUEDES-TRABAJAR (13 dic 2026, Richard: «ese correo está demasiado seco… debería decir
 * que los documentos principales ya fueron aceptados y que tienes 30 días para el resto») — todos los
 * países con plazo de papeles.
 *
 * Lo que pasaba: «Tienes 30 días para subir tus papeles. Mientras tanto ya puedes conectarte» salía al
 * REGISTRARSE, antes de aprobar nada (551 correos del 3 al 13 de diciembre; solo 19 de esas personas
 * tenían la identidad aprobada). Unos entendían que empezaban en 30 días; otros, que podían trabajar
 * sin subir nada.
 *
 * Ahora sale UNA vez, cuando la cuenta de verdad queda activa (`avisarSiQuedoActivo`): saludo con su
 * nombre, «¡Ya puedes trabajar!», en verde lo que ya está aprobado, en amarillo lo que falta con la
 * fecha exacta, el botón para subirlo y qué pasa si no llega a tiempo, sin amenazar. Pieza pura: el
 * texto plano y el HTML salen de los mismos datos.
 */

type Idioma = 'es' | 'en';

const NOMBRES = new Map<ClaveDoc, { es: string; en: string }>(
  Object.entries({
    cedula: { es: 'Documento de identidad', en: 'ID document' },
    cara: { es: 'Foto de tu cara', en: 'Face photo' },
    licencia: { es: 'Licencia de conducir', en: 'Driver’s license' },
    seguro: { es: 'Seguro del vehículo', en: 'Vehicle insurance' },
    vehiculo: { es: 'Tu vehículo', en: 'Your vehicle' },
    foto_frente: { es: 'Foto del frente del vehículo', en: 'Photo of the front of your vehicle' },
    foto_placa: { es: 'Foto de la placa', en: 'Photo of the license plate' },
    foto_interior: { es: 'Foto del interior del vehículo', en: 'Photo of the vehicle interior' },
    registro: { es: 'Título o registro del vehículo', en: 'Vehicle title or registration' },
  }) as [ClaveDoc, { es: string; en: string }][],
);
const nombreDoc = (c: ClaveDoc, i: Idioma) => {
  const n = NOMBRES.get(c);
  return n ? (i === 'en' ? n.en : n.es) : c;
};

const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const MESES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** «12 de enero» / «January 12»: la fecha límite exacta, en la hora de su ciudad. */
export function fechaLimite(venceEn: string, i: Idioma, zonaHoraria = 'America/Caracas'): string {
  const d = new Date(`${venceEn.replace(' ', 'T')}Z`);
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(d);
  const dia = Number(partes.find((p) => p.type === 'day')?.value);
  const mes = Number(partes.find((p) => p.type === 'month')?.value) - 1;
  return i === 'en' ? `${MESES_EN.at(mes)} ${dia}` : `${dia} de ${MESES_ES.at(mes)}`;
}

export type DatosCorreoActivo = {
  nombre: string;
  idioma: Idioma;
  documentos: Pick<DocKyc, 'clave' | 'estado' | 'opcional'>[];
  /** El fin de su plazo (`plazo_papeles.vence_en`), o null si no tiene plazo vigente. */
  venceEn: string | null;
  zonaHoraria?: string;
};

/** Lo que ya está aprobado y lo que falta (lo opcional no se nombra). */
export function listasDelCorreo(d: DatosCorreoActivo) {
  const vistos = d.documentos.filter((x) => !x.opcional);
  return {
    aprobados: vistos.filter((x) => x.estado === 'aprobado').map((x) => x.clave),
    pendientes: vistos
      .filter((x) => x.estado !== 'aprobado')
      .map((x) => ({ clave: x.clave, enRevision: x.estado === 'revision' })),
  };
}

const primerNombre = (n: string) => (n.trim().split(/\s+/)[0] || n.trim()).slice(0, 30);

export function correoYaPuedesTrabajar(d: DatosCorreoActivo): {
  asunto: string;
  texto: string;
  html: string;
} {
  const i = d.idioma;
  const en = i === 'en';
  const { aprobados, pendientes } = listasDelCorreo(d);
  const fecha = d.venceEn && pendientes.length ? fechaLimite(d.venceEn, i, d.zonaHoraria) : null;
  const url = `https://${DOMINIO_PUBLICO}/driver`;
  const hola = en ? `Hi ${primerNombre(d.nombre)},` : `Hola, ${primerNombre(d.nombre)}:`;
  const titular = en ? 'You can start working!' : '¡Ya puedes trabajar!';
  const intro = en
    ? 'Your main documents were reviewed and approved. From now on you can go online in Divoox Driver and receive new offers.'
    : 'Tus documentos principales ya fueron revisados y aprobados. Desde ahora puedes conectarte en Divoox Driver y recibir nuevas ofertas.';
  const tituloAprobados = en ? 'Already approved' : 'Ya aprobados';
  const tituloPendientes = fecha
    ? en
      ? `Still to upload, before ${fecha}`
      : `Pendientes, antes del ${fecha}`
    : en
      ? 'Still to upload'
      : 'Pendientes';
  const enRevision = en ? 'in review' : 'en revisión';
  const boton = en ? 'Upload my documents' : 'Subir mis documentos';
  const cierre = fecha
    ? en
      ? `If they aren’t approved by ${fecha}, your account pauses until they are. Nothing is deleted, and it turns back on by itself as soon as they’re approved.`
      : `Si para el ${fecha} no están aprobados, tu cuenta se pausa hasta que lo estén. No se borra nada y vuelve sola en cuanto queden aprobados.`
    : '';
  const gracias = en
    ? 'Welcome to Divoox. We’re glad to have you on the team.'
    : 'Bienvenido a Divoox. Nos alegra tenerte en el equipo.';
  const asunto = en ? 'You can start working with Divoox' : 'Ya puedes trabajar con Divoox';

  const lineas = (xs: string[]) => xs.map((x) => `· ${x}`).join('\n');
  const texto = [
    hola,
    titular,
    intro,
    aprobados.length ? `${tituloAprobados}:\n${lineas(aprobados.map((c) => nombreDoc(c, i)))}` : '',
    pendientes.length
      ? `${tituloPendientes}:\n${lineas(
          pendientes.map(
            (p) => `${nombreDoc(p.clave, i)}${p.enRevision ? ` (${enRevision})` : ''}`,
          ),
        )}`
      : '',
    pendientes.length
      ? `${boton}: ${url}`
      : `${en ? 'Open Divoox Driver' : 'Abrir Divoox Driver'}: ${url}`,
    cierre,
    gracias,
  ]
    .filter(Boolean)
    .join('\n\n');

  const e = escaparCorreo;
  const p = (s: string, estilo = '') =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#101010${estilo}">${e(s)}</p>`;
  const lista = (
    titulo: string,
    items: string[],
    color: { fondo: string; borde: string; texto: string; marca: string },
  ) =>
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px;border-collapse:separate;background:${color.fondo};border:1px solid ${color.borde};border-radius:10px"><tr><td style="padding:14px 16px"><p style="margin:0 0 8px;font-size:14px;font-weight:700;color:${color.texto}">${e(titulo)}</p>${items
      .map(
        (x) =>
          `<p style="margin:0 0 4px;font-size:15px;line-height:1.5;color:#101010"><span style="color:${color.marca};font-weight:700">${color.marca === '#1E7B34' ? '✓' : '•'}</span>&nbsp; ${e(x)}</p>`,
      )
      .join('')}</td></tr></table>`;
  const verde = { fondo: '#EEF8F0', borde: '#CDEBD4', texto: '#1E7B34', marca: '#1E7B34' };
  const amarillo = { fondo: '#FFF8E6', borde: '#F5DFA0', texto: '#8A5A00', marca: '#B07800' };
  const botonHtml = `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 20px"><tr><td style="background:#F20D20;border-radius:10px"><a href="${e(url)}" style="display:inline-block;padding:14px 28px;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;font-family:Arial,Helvetica,sans-serif">${e(pendientes.length ? boton : en ? 'Open Divoox Driver' : 'Abrir Divoox Driver')}</a></td></tr></table>`;
  const cuerpo = [
    p(hola),
    `<h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;color:#101010;font-weight:700">${e(titular)}</h1>`,
    p(intro),
    aprobados.length
      ? lista(
          tituloAprobados,
          aprobados.map((c) => nombreDoc(c, i)),
          verde,
        )
      : '',
    pendientes.length
      ? lista(
          tituloPendientes,
          pendientes.map(
            (x) => `${nombreDoc(x.clave, i)}${x.enRevision ? ` (${enRevision})` : ''}`,
          ),
          amarillo,
        )
      : '',
    botonHtml,
    cierre ? p(cierre, ';font-size:14px;color:#666B73') : '',
    p(gracias),
  ].join('');
  return { asunto, texto, html: envolverCorreo(cuerpo, en) };
}
