import { PalancaKyc } from './PalancaKyc';
import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma, formatearMonto, textoPuntos } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { ChuloGerente } from './ChuloGerente';
import { MarcaVerificado } from './MarcaVerificado';
import { Insignia } from './diseno/Insignia';
import { SelectorZona, errorGerente, gerentesPorZona } from './HacerGerente';
import { useZonas } from './equipo/Piezas';
import { usePermisos } from './permisosPanel';
import { pedir } from './api';
import { fechaSuper } from './horario';
import './gerentesZona.css';

/**
 * C-GERENTE-ZONA (30 nov 2026, modelo de Richard: UN Gerente de Zona por zona) — todos los países.
 * La sección «Gerentes de Zona» del superadmin, en lugar de «Equipos de zona». Cada Gerente en su
 * tarjeta: zona, cargo, desde y hasta cuándo gana, su equipo (registrados, aprobados, activos), su
 * código con enlace y QR para descargar, su caja (Punto Divoox), lo que lleva ganado esta semana, lo
 * que se le debe y lo pagado, y sus liquidaciones semanales con «Marcar pagada». Arriba, los
 * porcentajes. Ascender a Director, cambiar de zona y quitar el cargo piden confirmación. Ningún dinero
 * se mueve solo: «Marcar pagada» solo deja constancia de un pago ya hecho, y sin acuerdo aceptado no se
 * puede (el servidor responde 409 `falta_acuerdo`).
 */
export type Liquidacion = {
  moneda: string;
  saldoVendido: number;
  comisionEquipo: number;
  pctSaldo: number;
  pctEquipo: number;
  montoSaldo: number;
  montoEquipo: number;
  /** C-PORCENTAJE-POR-GERENTE: lo de los comercios de su equipo (solo si gana por ellos). */
  comisionComercios?: number;
  pctComercios?: number;
  montoComercios?: number;
  total: number;
  /** C-REPARTO-ZONA: si su parte del equipo fue en puntos de cada viaje. */
  puntosViaje?: number | null;
  tasaViaje?: number | null;
  alcance?: 'equipo' | 'zona';
};
type LiquidacionSemana = Liquidacion & {
  id: string;
  semana: string;
  estado: 'por_pagar' | 'pagada';
  pagadaEn: string | null;
  referenciaPago: string | null;
};
type Total = { moneda: string; total: number };
export type Gerente = {
  id: string;
  usuarioId: string;
  nombre: string;
  telefono: string | null;
  /** C-CELULAR-VERIFICADO: si la cuenta verificó su celular y su correo. */
  telefonoVerificado?: boolean;
  correoConfirmado?: boolean;
  zona: { id: string; nombre: string };
  cargo: 'gerente' | 'director';
  inicioEn: string;
  finEn: string | null;
  venceEn: string | null;
  /** C-GERENTE-OFICIAL: su ciudad tiene varios Gerentes; y si él es el oficial (lo nuevo sin código va a él). */
  variosEnZona?: boolean;
  oficial?: boolean;
  acuerdoAceptadoEn: string | null;
  /** C-PORCENTAJE-POR-GERENTE: los que rigen para él y si son los de su contrato. */
  porcentajes?: {
    equipo: number;
    saldo: number;
    restaurantes: number;
    propios: boolean;
    /** C-REPARTO-ZONA: de su equipo o de toda la zona; y su parte en puntos de cada viaje (centésimas). */
    alcance?: 'equipo' | 'zona';
    puntosViaje?: number | null;
    tasaViaje?: number | null;
  };
  equipo: {
    id: string;
    codigo: string;
    enlace: string;
    registrados: number;
    aprobados: number;
    activos: number;
  } | null;
  caja: {
    agenteId: string;
    nombre: string;
    fondo: number;
    moneda: string;
    /** C-PALANCA-KYC: «Puede verificar conductores (KYC)». */
    puedeKyc?: boolean;
  } | null;
  /** C-GERENTE-CON-PANEL: si puede entrar a su panel del Gerente con su celular. */
  panel?: { estado: EstadoPanel };
  ganancias: { semanaEnCurso: Liquidacion[]; porPagar: Total[]; pagado: Total[] };
  /** C-BILLETERA-GANANCIAS: todo lo ganado y no pagado, sin cortes de semana (solo los activos). */
  porCobrar?: Total[];
};
export type EstadoPanel = 'listo' | 'sin_celular' | 'sin_panel' | 'celular_de_otro' | 'suspendido';
type Porcentajes = { saldo: number; equipo: number; extraDirector: number; meses: number };
type Vista = {
  porcentajes: Porcentajes;
  gerentes: Gerente[];
  anteriores: Gerente[];
  /** C-GERENTE-DEL-ESTADO: de qué estado entero es Gerente cada persona (por su cuenta). */
  estados?: Record<string, string>;
};

const T = {
  es: {
    titulo: 'Gerentes de Zona',
    ayuda:
      'Cada Gerente de Zona tiene su propio código para sumar gente a su equipo, y una zona puede tener varios. Para nombrar a alguien, abre su ficha en Verificaciones, en Repartidores o en Clientes y toca «Hacer Gerente de Zona».',
    cargando: 'Cargando…',
    vacio: 'Todavía no hay Gerentes de Zona. Nómbralos desde la ficha de la persona.',
    porcentajes: 'Porcentajes',
    // C-ACUERDO-FUNDADOR (1 dic 2026, Richard): el acuerdo de fundador no vence.
    porcentajesAyuda: (m: number) =>
      m > 0
        ? `Lo que gana cada Gerente durante ${m} meses desde su nombramiento. Cada liquidación guarda el porcentaje con el que se calculó.`
        : 'Acuerdo de fundador: cada Gerente gana mientras tenga el cargo, sin fecha de vencimiento. Si un día deja el cargo, el traspaso de su equipo se acuerda con él. Cada liquidación guarda el porcentaje con el que se calculó.',
    pctSaldo: 'Del saldo que vende (%)',
    pctEquipo: 'De lo que Divoox gana con su equipo (%)',
    pctExtra: 'Extra del Director de Zona (%)',
    guardarPct: 'Guardar los porcentajes',
    pctGuardados: 'Listo: guardamos los porcentajes.',
    pctFuera: 'Cada porcentaje va de 0 a 50, sin decimales.',
    cargos: { gerente: 'Gerente de Zona', director: 'Director de Zona' } as Record<string, string>,
    zona: 'Zona',
    desde: 'Desde',
    vence: 'Gana hasta',
    sinVencimiento: 'Sin vencimiento (fundador)',
    hasta: 'Hasta',
    celular: 'Celular',
    acuerdoSi: (f: string) => `Aceptó su acuerdo el ${f}`,
    acuerdoNo: 'Falta que acepte su acuerdo en Divoox Driver: sin él no se le puede pagar.',
    sinPanel: 'Sin acceso al panel',
    sinPanelPor: {
      sin_celular:
        'Su cuenta no tiene celular. Agrégale el celular en su ficha: apenas lo tenga, entra con él a su panel del Gerente.',
      sin_panel:
        'Todavía no tiene su cuenta del panel. Se le crea sola la primera vez que escriba su celular en el panel del Gerente.',
      celular_de_otro:
        'Su celular ya es el de la cuenta del panel de otra persona. Revisa el celular de su cuenta.',
      suspendido:
        'Su cuenta del panel está suspendida. Reactívala en «Saldo de Gerentes de Zona» con «Reactivar la venta de saldo».',
    } as Record<string, string>,
    equipo: 'Su equipo',
    registrados: 'Registrados',
    aprobados: 'Aprobados',
    activos: 'Activos',
    codigo: 'Código',
    enlace: 'Enlace',
    copiar: 'Copiar el enlace',
    copiado: 'Enlace copiado.',
    qr: (c: string) => `QR del equipo ${c}`,
    descargarQr: 'Descargar el QR',
    caja: 'Su caja (Punto Divoox)',
    sinCaja: 'Todavía no tiene caja.',
    fondo: 'Fondo',
    semana: 'Esta semana',
    sinMovimiento: 'Sin movimiento esta semana.',
    deSaldo: (p: number) => `${p} % del saldo vendido`,
    deEquipo: (p: number) => `${p} % de lo ganado con su equipo`,
    deComercios: (p: number) => `${p} % de lo cobrado a sus comercios`,
    // C-PORCENTAJE-POR-GERENTE: los porcentajes de SU contrato.
    susPct: 'Sus porcentajes',
    pctDeContrato: 'De su contrato',
    pctGenerales: 'Los generales',
    pctSusEquipo: 'De lo que Divoox gana con su equipo',
    pctSusSaldo: 'Del saldo que vende, aparte',
    pctSusComercios: 'De lo que Divoox cobra a sus comercios',
    pctN: (n: number) => `${n} %`,
    editarPct: 'Cambiar sus porcentajes',
    editarPctAyuda:
      'Ponle los porcentajes que dice su contrato firmado. Deja vacío lo que no cambie: rige el general. Vale desde la próxima liquidación y, en su caja, desde ya. Lo ya liquidado no cambia.',
    pctVacio: 'Vacío = el general',
    pctFuera100: 'Cada porcentaje va de 0 a 100, sin decimales.',
    guardarSusPct: 'Guardar sus porcentajes',
    volverGenerales: 'Volver a los generales',
    confirmarSusPct: (n: string) =>
      `¿Cambiar los porcentajes de ${n}? Queda anotado quién lo cambió y cuándo.`,
    confirmarGenerales: (n: string) =>
      `¿Quitarle a ${n} sus porcentajes propios? Vuelve a ganar con los generales.`,
    susPctGuardados: 'Listo: guardamos sus porcentajes.',
    // C-REPARTO-ZONA: de quién cobra y su parte en puntos de cada viaje.
    pctAlcance: 'De quién cobra',
    alcances: { equipo: 'Su equipo', zona: 'Toda la zona' } as Record<string, string>,
    pctPuntos: 'Puntos de cada viaje',
    pctTasa: 'Comisión del viaje (%)',
    puntosDe: (p: string, t: string) => `${p} puntos de cada viaje (comisión del ${t} %)`,
    deEquipoPuntos: (p: string) => `${p} puntos de cada viaje`,
    pctPuntosAyuda:
      'Si su contrato dice puntos de cada viaje (por ejemplo, 5 puntos de una comisión del 15 %), escribe los dos y deja vacío «De lo que Divoox gana con su equipo». Con «Toda la zona» cobra de cada viaje de su ciudad, no solo de su equipo. Entre todos los Gerentes de la zona nunca pasan el 100 % de la comisión.',
    pctPuntosMal:
      'Escribe los puntos y la comisión del viaje, los dos, con hasta dos decimales; los puntos no pasan la comisión.',
    total: 'Total',
    porPagar: 'Por pagar',
    porCobrar: 'Total por cobrar',
    pagado: 'Pagado',
    nada: '—',
    verLiq: 'Ver liquidaciones',
    ocultarLiq: 'Ocultar liquidaciones',
    sinLiq: 'Todavía no tiene liquidaciones.',
    semanaDel: (f: string) => `Semana del ${f}`,
    estados: { por_pagar: 'Por pagar', pagada: 'Pagada' } as Record<string, string>,
    referencia: 'Referencia del pago',
    marcarPagada: 'Marcar pagada',
    pagadaEl: (f: string, r: string) => `Pagada el ${f}${r ? ` · ${r}` : ''}`,
    marcada: 'Listo: quedó marcada como pagada.',
    ascender: 'Ascender a Director de Zona',
    oficial: 'Oficial de la zona',
    hacerOficial: 'Hacer oficial de la zona',
    confirmarOficial: (n: string) =>
      `¿Hacer a ${n} el Gerente oficial de su ciudad? Quien entre sin código va a su equipo, y los conductores de la ciudad que están sin equipo pasan a él ahora. A quien entró con el código de otro Gerente no se le mueve.`,
    oficialListo: (n: number) =>
      `Listo: es el oficial de la zona. ${n} conductores pasaron a su equipo.`,
    confirmarAscender: (n: string, p: number) =>
      `¿Ascender a ${n} a Director de Zona? Desde ahora gana ${p} % extra de lo que Divoox gana con su equipo.`,
    ascendido: 'Listo: ahora es Director de Zona.',
    cambiarZona: 'Cambiar de zona',
    guardarZona: 'Guardar la zona',
    zonaCambiada: 'Listo: cambiamos su zona y la de su equipo.',
    agregarZona: 'Agregar otra zona',
    agregarZonaAyuda:
      'Dirige también esa zona: tiene allí su propio equipo y su propio código, y la ve en el mismo panel con el selector de zona.',
    todoElEstado: 'Darle todo su estado',
    deTodoElEstado: (e: string) => `Gerente de todo ${e}`,
    confirmarEstado: (n: string) =>
      `¿Hacer a ${n} Gerente de todo su estado? Las ciudades de su estado que no tienen Gerente pasan a él ahora, y cada ciudad que se abra después en ese estado nace con él. Las que ya tienen su propio Gerente no se tocan.`,
    estadoListo: (e: string, c: string[]) =>
      c.length
        ? `Listo: ahora dirige todo ${e}. Le sumamos ${c.join(', ')}.`
        : `Listo: ahora dirige todo ${e}. No había ciudades libres; las nuevas nacen con él.`,
    guardarAgregar: 'Agregar la zona',
    zonaAgregada: 'Listo: ya dirige también esa zona. Su código de allí está en su panel.',
    quitar: 'Quitar el cargo',
    quitarAyuda:
      'Desde hoy deja de ganar; lo ya ganado se le paga. Su equipo queda en la zona para el próximo Gerente.',
    motivo: 'Motivo',
    confirmarQuitar: 'Confirmar: quitar el cargo',
    confirmarQuitarPregunta: (n: string) => `¿Quitarle el cargo de Gerente de Zona a ${n}?`,
    quitado: 'Listo: le quitamos el cargo.',
    cancelar: 'Cancelar',
    anteriores: 'Gerentes anteriores',
  },
  en: {
    titulo: 'Zone Managers',
    ayuda:
      'Each Zone Manager has their own code to add people to their team, and a zone can have several. To appoint someone, open their file in Verifications, Drivers or Customers and tap “Make Zone Manager.”',
    cargando: 'Loading…',
    vacio: 'There are no Zone Managers yet. Appoint them from the person’s file.',
    porcentajes: 'Percentages',
    porcentajesAyuda: (m: number) =>
      m > 0
        ? `What each Manager earns for ${m} months from their appointment. Every settlement keeps the percentage it was calculated with.`
        : 'Founder agreement: each Manager earns for as long as they hold the role, with no end date. If they ever step down, the handover of their team is agreed with them. Every settlement keeps the percentage it was calculated with.',
    pctSaldo: 'Of the balance they sell (%)',
    pctEquipo: 'Of what Divoox earns with their team (%)',
    pctExtra: 'Zone Director extra (%)',
    guardarPct: 'Save percentages',
    pctGuardados: 'Done: we saved the percentages.',
    pctFuera: 'Each percentage goes from 0 to 50, with no decimals.',
    cargos: { gerente: 'Zone Manager', director: 'Zone Director' } as Record<string, string>,
    zona: 'Zone',
    desde: 'Since',
    vence: 'Earns until',
    sinVencimiento: 'No end date (founder)',
    hasta: 'Until',
    celular: 'Mobile',
    acuerdoSi: (f: string) => `Accepted their agreement on ${f}`,
    acuerdoNo:
      'They still need to accept their agreement in Divoox Driver: without it they can’t be paid.',
    sinPanel: 'No panel access',
    sinPanelPor: {
      sin_celular:
        'Their account has no mobile number. Add it on their profile: as soon as it’s there, they sign in to their Manager panel with it.',
      sin_panel:
        'They don’t have their panel account yet. It’s created automatically the first time they enter their mobile number in the Manager panel.',
      celular_de_otro:
        'Their mobile number already belongs to someone else’s panel account. Check the number on their account.',
      suspendido:
        'Their panel account is suspended. Reactivate it in “Zone Manager balance” with “Reactivate balance sales.”',
    } as Record<string, string>,
    equipo: 'Their team',
    registrados: 'Signed up',
    aprobados: 'Approved',
    activos: 'Active',
    codigo: 'Code',
    enlace: 'Link',
    copiar: 'Copy the link',
    copiado: 'Link copied.',
    qr: (c: string) => `Team QR ${c}`,
    descargarQr: 'Download the QR',
    caja: 'Their cash point (Divoox Point)',
    sinCaja: 'No cash point yet.',
    fondo: 'Float',
    semana: 'This week',
    sinMovimiento: 'No activity this week.',
    deSaldo: (p: number) => `${p}% of balance sold`,
    deEquipo: (p: number) => `${p}% of what Divoox earned with their team`,
    deComercios: (p: number) => `${p}% of what was charged to their businesses`,
    susPct: 'Their percentages',
    pctDeContrato: 'From their contract',
    pctGenerales: 'The general ones',
    pctSusEquipo: 'Of what Divoox earns with their team',
    pctSusSaldo: 'Of the balance they sell, on top',
    pctSusComercios: 'Of what Divoox charges their businesses',
    pctN: (n: number) => `${n}%`,
    editarPct: 'Change their percentages',
    editarPctAyuda:
      'Enter the percentages in their signed contract. Leave blank what does not change: the general one applies. It counts from the next settlement and, in their cash box, right away. What was already settled does not change.',
    pctVacio: 'Blank = the general one',
    pctFuera100: 'Each percentage goes from 0 to 100, with no decimals.',
    guardarSusPct: 'Save their percentages',
    volverGenerales: 'Back to the general ones',
    confirmarSusPct: (n: string) =>
      `Change the percentages for ${n}? Who changed it and when is recorded.`,
    confirmarGenerales: (n: string) =>
      `Remove ${n}'s own percentages? They go back to earning with the general ones.`,
    susPctGuardados: 'Done: we saved their percentages.',
    pctAlcance: 'What they earn from',
    alcances: { equipo: 'Their team', zona: 'The whole zone' } as Record<string, string>,
    pctPuntos: 'Points of every trip',
    pctTasa: 'Trip commission (%)',
    puntosDe: (p: string, t: string) => `${p} points of every trip (${t}% commission)`,
    deEquipoPuntos: (p: string) => `${p} points of every trip`,
    pctPuntosAyuda:
      'If their contract says points of every trip (for example, 5 points of a 15% commission), enter both and leave “Of what Divoox earns with their team” blank. With “The whole zone” they earn from every trip in their city, not only their team. Together, the zone’s Managers never go over 100% of the commission.',
    pctPuntosMal:
      'Enter both the points and the trip commission, with up to two decimals; the points cannot exceed the commission.',
    total: 'Total',
    porPagar: 'To pay',
    porCobrar: 'Total to collect',
    pagado: 'Paid',
    nada: '—',
    verLiq: 'View settlements',
    ocultarLiq: 'Hide settlements',
    sinLiq: 'No settlements yet.',
    semanaDel: (f: string) => `Week of ${f}`,
    estados: { por_pagar: 'To pay', pagada: 'Paid' } as Record<string, string>,
    referencia: 'Payment reference',
    marcarPagada: 'Mark as paid',
    pagadaEl: (f: string, r: string) => `Paid on ${f}${r ? ` · ${r}` : ''}`,
    marcada: 'Done: it’s marked as paid.',
    ascender: 'Promote to Zone Director',
    oficial: 'Official for the zone',
    hacerOficial: 'Make official for the zone',
    confirmarOficial: (n: string) =>
      `Make ${n} the official Zone Manager of their city? Anyone who joins without a code goes to their team, and the city’s drivers without a team move to it now. Anyone who joined with another Manager’s code stays put.`,
    oficialListo: (n: number) =>
      `Done: they are the official for the zone. ${n} drivers moved to their team.`,
    confirmarAscender: (n: string, p: number) =>
      `Promote ${n} to Zone Director? From now on they earn an extra ${p}% of what Divoox earns with their team.`,
    ascendido: 'Done: they are now a Zone Director.',
    cambiarZona: 'Change zone',
    guardarZona: 'Save zone',
    zonaCambiada: 'Done: we changed their zone and their team’s.',
    agregarZona: 'Add another zone',
    agregarZonaAyuda:
      'They also run that zone: their own team and code there, and they see it in the same panel with the zone picker.',
    todoElEstado: 'Give them their whole state',
    deTodoElEstado: (e: string) => `Manager of all of ${e}`,
    confirmarEstado: (n: string) =>
      `Make ${n} the Manager of their whole state? The cities in their state with no Manager move to them now, and every city that opens later in that state starts with them. Cities that already have their own Manager are not touched.`,
    estadoListo: (e: string, c: string[]) =>
      c.length
        ? `Done: they now run all of ${e}. We added ${c.join(', ')}.`
        : `Done: they now run all of ${e}. There were no free cities; new ones start with them.`,
    guardarAgregar: 'Add the zone',
    zonaAgregada: 'Done: they now also run that zone. Their code there is in their panel.',
    quitar: 'Remove the role',
    quitarAyuda:
      'From today they stop earning; what they already earned is paid. Their team stays in the zone for the next Manager.',
    motivo: 'Reason',
    confirmarQuitar: 'Confirm: remove the role',
    confirmarQuitarPregunta: (n: string) => `Remove ${n}’s Zone Manager role?`,
    quitado: 'Done: we removed the role.',
    cancelar: 'Cancel',
    anteriores: 'Former Managers',
  },
};
type Textos = (typeof T)['es'];

/**
 * Una fecha del Gerente con el reloj del superadmin (`fechaSuper`). Un día suelto («2026-11-23», el
 * lunes de una liquidación) se lee a mediodía UTC para que ninguna zona horaria lo corra de día.
 */
export function fechaGerente(f: string | null | undefined, idioma: Idioma): string {
  if (!f) return '—';
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(f) ? `${f} 12:00:00` : f;
  return fechaSuper(dia, idioma, { estilo: 'fecha' });
}

/** Un monto en su moneda (centavos enteros); si el servidor manda algo raro, una raya, nunca un error. */
function monto(m: number, moneda: string, idioma: Idioma): string {
  try {
    return formatearMonto(m, moneda, idioma);
  } catch (e) {
    console.warn('gerentes: monto inválido', m, moneda, e);
    return '—';
  }
}
const totales = (lista: Total[] | undefined, idioma: Idioma, nada: string) =>
  lista?.length ? lista.map((x) => monto(x.total, x.moneda, idioma)).join(' · ') : nada;

export function SuperGerentesZona({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [v, setV] = useState<Vista | null>(null);
  const [error, setError] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  const zonas = useZonas();
  useEffect(() => {
    let vivo = true;
    pedir<Vista>('GET', '/datos/admin/gerentes-zona')
      .then((r) => {
        if (vivo) setV(r);
      })
      .catch((e: unknown) => {
        if (vivo) setError(errorGerente(e, idioma));
      });
    return () => {
      vivo = false;
    };
  }, [vuelta, idioma]);
  const gerentes = v?.gerentes ?? [];
  const ocupadas = gerentesPorZona(gerentes);
  return (
    <section className="super gz" data-testid="super-gerentes-zona" data-base={base}>
      <h1>
        {t.titulo}
        <AyudaAqui guia="driver-lines" idioma={idioma} />
      </h1>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {!v ? (
        error ? null : (
          <p role="status">{t.cargando}</p>
        )
      ) : (
        <>
          <EditarPorcentajes t={t} actual={v.porcentajes} alGuardar={recargar} idioma={idioma} />
          {gerentes.length === 0 ? <p>{t.vacio}</p> : null}
          <ul className="gz-lista">
            {gerentes.map((g) => (
              <TarjetaGerente
                key={g.id}
                g={g}
                t={t}
                idioma={idioma}
                extraDirector={v.porcentajes.extraDirector}
                estadoEntero={v.estados?.[g.usuarioId] ?? null}
                zonas={zonas}
                ocupadas={ocupadas}
                alCambiar={recargar}
              />
            ))}
          </ul>
          {v.anteriores?.length ? (
            <>
              <h2>{t.anteriores}</h2>
              <ul className="gz-lista">
                {v.anteriores.map((g) => (
                  <li key={g.id} className="gz-tarjeta gz-anterior" data-testid={`gerente-${g.id}`}>
                    <h3 className="gz-nombre">{g.nombre}</h3>
                    <p className="pista">
                      {g.zona.nombre} · {new Map(Object.entries(t.cargos)).get(g.cargo)} ·{' '}
                      {fechaGerente(g.inicioEn, idioma)} – {fechaGerente(g.finEn, idioma)}
                    </p>
                    <p>
                      {t.porPagar}: {totales(g.ganancias?.porPagar, idioma, t.nada)} · {t.pagado}:{' '}
                      {totales(g.ganancias?.pagado, idioma, t.nada)}
                    </p>
                    <Liquidaciones g={g} t={t} idioma={idioma} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}

function EditarPorcentajes({
  t,
  actual,
  alGuardar,
  idioma,
}: {
  t: Textos;
  actual: Porcentajes;
  alGuardar: () => void;
  idioma: Idioma;
}) {
  const puede = usePermisos().puedeVer('config.editar');
  const [saldo, setSaldo] = useState(String(actual.saldo));
  const [equipo, setEquipo] = useState(String(actual.equipo));
  const [extra, setExtra] = useState(String(actual.extraDirector));
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const valores = [saldo, equipo, extra].map((x) => Number(x));
  const validos = valores.every((n) => Number.isInteger(n) && n >= 0 && n <= 50);
  async function guardar() {
    if (!validos) {
      setAviso({ ok: false, texto: t.pctFuera });
      return;
    }
    setEnviando(true);
    setAviso(null);
    try {
      const [s, e, x] = valores;
      await pedir('PUT', '/datos/admin/gerentes-zona/porcentajes', {
        saldo: s,
        equipo: e,
        extraDirector: x,
      });
      setAviso({ ok: true, texto: t.pctGuardados });
      alGuardar();
    } catch (err) {
      setAviso({ ok: false, texto: errorGerente(err, idioma) });
    } finally {
      setEnviando(false);
    }
  }
  const campo = (etiqueta: string, valor: string, cambiar: (s: string) => void) => (
    <label className="gz-pct">
      <span>{etiqueta}</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={50}
        step={1}
        value={valor}
        disabled={!puede}
        onChange={(e) => cambiar(e.target.value)}
      />
    </label>
  );
  return (
    <div className="gz-tarjeta" data-testid="gerentes-porcentajes">
      <h2>{t.porcentajes}</h2>
      <p className="pista">{t.porcentajesAyuda(actual.meses)}</p>
      <div className="gz-pcts">
        {campo(t.pctSaldo, saldo, setSaldo)}
        {campo(t.pctEquipo, equipo, setEquipo)}
        {campo(t.pctExtra, extra, setExtra)}
      </div>
      {puede ? (
        <button type="button" className="boton" disabled={enviando} onClick={() => void guardar()}>
          {t.guardarPct}
        </button>
      ) : null}
      {aviso ? (
        <p
          role={aviso.ok ? 'status' : 'alert'}
          className={aviso.ok ? 'texto-exito' : 'error-general'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}

function Cifra({ etiqueta, n }: { etiqueta: string; n: number }) {
  return (
    <div className="gz-cifra">
      <span>{etiqueta}</span>
      <strong>{n}</strong>
    </div>
  );
}

type Abierto = 'zona' | 'agregar' | 'quitar' | 'pct' | null;

function TarjetaGerente({
  g,
  t,
  idioma,
  extraDirector,
  estadoEntero,
  zonas,
  ocupadas,
  alCambiar,
}: {
  g: Gerente;
  t: Textos;
  idioma: Idioma;
  extraDirector: number;
  estadoEntero: string | null;
  zonas: { id: string; nombre: string; pais: string }[];
  ocupadas: Map<string, string>;
  alCambiar: () => void;
}) {
  const puede = usePermisos().puedeVer('repartidores.editar');
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [zona, setZona] = useState('');
  const [motivo, setMotivo] = useState('');
  const puedePct = usePermisos().puedeVer('config.editar');
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const director = g.cargo === 'director';

  async function accion(ruta: string, cuerpo: unknown, ok: string) {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('POST', `/datos/admin/gerentes-zona/${encodeURIComponent(g.id)}/${ruta}`, cuerpo);
      setAviso({ ok: true, texto: ok });
      setAbierto(null);
      setMotivo('');
      setZona('');
      alCambiar();
    } catch (e) {
      setAviso({ ok: false, texto: errorGerente(e, idioma) });
    } finally {
      setEnviando(false);
    }
  }
  const hacerOficial = () => {
    if (!window.confirm(t.confirmarOficial(g.nombre))) return;
    void (async () => {
      setEnviando(true);
      try {
        const r = await pedir<{ movidos: number }>(
          'POST',
          `/datos/admin/gerentes-zona/${encodeURIComponent(g.id)}/oficial`,
          {},
        );
        setAviso({ ok: true, texto: t.oficialListo(r.movidos) });
        alCambiar();
      } catch (e) {
        setAviso({ ok: false, texto: errorGerente(e, idioma) });
      } finally {
        setEnviando(false);
      }
    })();
  };
  const darEstado = () => {
    if (!window.confirm(t.confirmarEstado(g.nombre))) return;
    void (async () => {
      setEnviando(true);
      setAviso(null);
      try {
        const r = await pedir<{ estado: string; sumadas: string[] }>(
          'POST',
          `/datos/admin/gerentes-zona/${encodeURIComponent(g.id)}/estado`,
          {},
        );
        setAviso({ ok: true, texto: t.estadoListo(r.estado, r.sumadas) });
        alCambiar();
      } catch (e) {
        setAviso({ ok: false, texto: errorGerente(e, idioma) });
      } finally {
        setEnviando(false);
      }
    })();
  };
  const ascender = () => {
    if (!window.confirm(t.confirmarAscender(g.nombre, extraDirector))) return;
    void accion('ascender', {}, t.ascendido);
  };
  const quitar = () => {
    if (!window.confirm(t.confirmarQuitarPregunta(g.nombre))) return;
    void accion('quitar', { motivo: motivo.trim() }, t.quitado);
  };
  const cargo = new Map(Object.entries(t.cargos)).get(g.cargo) ?? g.cargo;
  const sinPanel = !g.finEn && Boolean(g.panel) && g.panel?.estado !== 'listo';
  return (
    <li className="gz-tarjeta" data-testid={`gerente-${g.id}`}>
      <div className="gz-cabecera">
        <h3 className="gz-nombre">
          <span>{g.nombre}</span> <ChuloGerente si idioma={idioma} director={director} />
        </h3>
        <Insignia tono="hecho">{cargo}</Insignia>
        {g.variosEnZona && g.oficial ? <Insignia tono="hecho">{t.oficial}</Insignia> : null}
        {estadoEntero ? (
          <Insignia tono="hecho" testId={`gerente-estado-${g.id}`}>
            {t.deTodoElEstado(estadoEntero)}
          </Insignia>
        ) : null}
        {sinPanel ? (
          <Insignia tono="problema" testId="gerente-sin-panel">
            {t.sinPanel}
          </Insignia>
        ) : null}
      </div>
      {sinPanel ? (
        <p className="error-general" role="alert">
          <strong>{t.sinPanel}.</strong>{' '}
          {new Map(Object.entries(t.sinPanelPor)).get(g.panel?.estado ?? '') ?? ''}
        </p>
      ) : null}
      <dl className="gz-datos">
        <dt>{t.zona}</dt>
        <dd>{g.zona.nombre}</dd>
        <dt>{t.desde}</dt>
        <dd>{fechaGerente(g.inicioEn, idioma)}</dd>
        <dt>{t.vence}</dt>
        <dd>{g.venceEn ? fechaGerente(g.venceEn, idioma) : t.sinVencimiento}</dd>
        {g.telefono ? (
          <>
            <dt>{t.celular}</dt>
            <dd>
              {g.telefono}
              <MarcaVerificado tipo="celular" verificado={g.telefonoVerificado} idioma={idioma} />
            </dd>
          </>
        ) : null}
      </dl>
      {g.acuerdoAceptadoEn ? (
        <p className="texto-exito">{t.acuerdoSi(fechaGerente(g.acuerdoAceptadoEn, idioma))}</p>
      ) : (
        <p className="gz-falta" role="note">
          {t.acuerdoNo}
        </p>
      )}

      {g.porcentajes && !g.finEn ? (
        <section className="gz-bloque" data-testid={`gerente-pct-${g.id}`}>
          <div className="gz-cabecera">
            <h4>{t.susPct}</h4>
            <Insignia tono={g.porcentajes.propios ? 'hecho' : 'apagado'}>
              {g.porcentajes.propios ? t.pctDeContrato : t.pctGenerales}
            </Insignia>
          </div>
          <dl className="gz-datos">
            <dt>{t.pctSusEquipo}</dt>
            <dd data-testid={`pct-equipo-${g.id}`}>
              {g.porcentajes.puntosViaje != null && g.porcentajes.tasaViaje
                ? t.puntosDe(
                    puntosTexto(g.porcentajes.puntosViaje, idioma),
                    puntosTexto(g.porcentajes.tasaViaje, idioma),
                  )
                : t.pctN(g.porcentajes.equipo)}
            </dd>
            <dt>{t.pctAlcance}</dt>
            <dd data-testid={`pct-alcance-${g.id}`}>
              {t.alcances[g.porcentajes.alcance ?? 'equipo']}
            </dd>
            <dt>{t.pctSusSaldo}</dt>
            <dd>{t.pctN(g.porcentajes.saldo)}</dd>
            <dt>{t.pctSusComercios}</dt>
            <dd>{t.pctN(g.porcentajes.restaurantes)}</dd>
          </dl>
          {abierto === 'pct' ? (
            <EditarSusPorcentajes
              g={g}
              t={t}
              idioma={idioma}
              alCerrar={() => setAbierto(null)}
              alGuardar={(texto) => {
                setAviso({ ok: true, texto });
                setAbierto(null);
                alCambiar();
              }}
            />
          ) : puedePct && abierto === null ? (
            <button
              type="button"
              className="boton secundario chico"
              onClick={() => setAbierto('pct')}
              data-testid={`editar-pct-${g.id}`}
            >
              {t.editarPct}
            </button>
          ) : null}
        </section>
      ) : null}

      {g.equipo ? (
        <section className="gz-bloque">
          <h4>{t.equipo}</h4>
          <div className="gz-cifras">
            <Cifra etiqueta={t.registrados} n={g.equipo.registrados} />
            <Cifra etiqueta={t.aprobados} n={g.equipo.aprobados} />
            <Cifra etiqueta={t.activos} n={g.equipo.activos} />
          </div>
        </section>
      ) : null}

      <section className="gz-bloque">
        <h4>{t.caja}</h4>
        {g.caja ? (
          <p>
            {g.caja.nombre} · {t.fondo}: {monto(g.caja.fondo, g.caja.moneda, idioma)}
          </p>
        ) : (
          <p className="pista">{t.sinCaja}</p>
        )}
        {/* C-PALANCA-KYC: quién sí y quién no registra y verifica conductores. */}
        {g.caja && !g.finEn ? (
          <PalancaKyc
            idioma={idioma}
            agenteId={g.caja.agenteId}
            nombre={g.nombre}
            valor={g.caja.puedeKyc !== false}
          />
        ) : null}
      </section>

      <section className="gz-bloque">
        <h4>{t.semana}</h4>
        {g.ganancias?.semanaEnCurso?.length ? (
          g.ganancias.semanaEnCurso.map((l) => (
            <dl key={l.moneda} className="gz-datos">
              <dt>
                {l.puntosViaje != null
                  ? t.deEquipoPuntos(puntosTexto(l.puntosViaje, idioma))
                  : t.deEquipo(l.pctEquipo)}
              </dt>
              <dd>{monto(l.montoEquipo, l.moneda, idioma)}</dd>
              {l.montoComercios ? (
                <>
                  <dt>{t.deComercios(l.pctComercios ?? 0)}</dt>
                  <dd>{monto(l.montoComercios, l.moneda, idioma)}</dd>
                </>
              ) : null}
              <dt>{t.total}</dt>
              <dd>
                <strong>{monto(l.total, l.moneda, idioma)}</strong>
              </dd>
            </dl>
          ))
        ) : (
          <p className="pista">{t.sinMovimiento}</p>
        )}
        <div className="gz-cifras">
          {g.porCobrar ? (
            <div className="gz-cifra" data-testid={`gerente-por-cobrar-${g.id}`}>
              <span>{t.porCobrar}</span>
              <strong>{totales(g.porCobrar, idioma, t.nada)}</strong>
            </div>
          ) : null}
          <div className="gz-cifra">
            <span>{t.porPagar}</span>
            <strong>{totales(g.ganancias?.porPagar, idioma, t.nada)}</strong>
          </div>
          <div className="gz-cifra">
            <span>{t.pagado}</span>
            <strong className="gz-verde">{totales(g.ganancias?.pagado, idioma, t.nada)}</strong>
          </div>
        </div>
      </section>

      <Liquidaciones g={g} t={t} idioma={idioma} />

      {aviso ? (
        <p
          role={aviso.ok ? 'status' : 'alert'}
          className={aviso.ok ? 'texto-exito' : 'error-general'}
        >
          {aviso.texto}
        </p>
      ) : null}

      {puede ? (
        <>
          {abierto === 'zona' ? (
            <div className="gz-bloque">
              <h4>{t.cambiarZona}</h4>
              <SelectorZona
                zonas={zonas}
                ocupadas={ocupadas}
                valor={zona}
                cambiar={setZona}
                idioma={idioma}
              />
              <div className="gz-acciones">
                <button
                  type="button"
                  className="boton"
                  disabled={!zona || enviando}
                  onClick={() => void accion('zona', { zonaId: zona }, t.zonaCambiada)}
                >
                  {t.guardarZona}
                </button>
                <button type="button" className="boton secundario" onClick={() => setAbierto(null)}>
                  {t.cancelar}
                </button>
              </div>
            </div>
          ) : null}
          {abierto === 'agregar' ? (
            <div className="gz-bloque" data-testid={`agregar-zona-${g.id}`}>
              <h4>{t.agregarZona}</h4>
              <p className="pista">{t.agregarZonaAyuda}</p>
              <SelectorZona
                zonas={zonas.filter((z) => z.id !== g.zona.id)}
                ocupadas={ocupadas}
                valor={zona}
                cambiar={setZona}
                idioma={idioma}
              />
              <div className="gz-acciones">
                <button
                  type="button"
                  className="boton"
                  disabled={!zona || enviando}
                  onClick={() => void accion('zonas', { zonaId: zona }, t.zonaAgregada)}
                >
                  {t.guardarAgregar}
                </button>
                <button type="button" className="boton secundario" onClick={() => setAbierto(null)}>
                  {t.cancelar}
                </button>
              </div>
            </div>
          ) : null}
          {abierto === 'quitar' ? (
            <div className="gz-bloque">
              <h4>{t.quitar}</h4>
              <p className="pista">{t.quitarAyuda}</p>
              <label className="gz-motivo">
                <span>{t.motivo}</span>
                <textarea value={motivo} rows={2} onChange={(e) => setMotivo(e.target.value)} />
              </label>
              <div className="gz-acciones">
                <button
                  type="button"
                  className="boton gz-peligro"
                  disabled={motivo.trim().length < 3 || enviando}
                  onClick={quitar}
                >
                  {t.confirmarQuitar}
                </button>
                <button type="button" className="boton secundario" onClick={() => setAbierto(null)}>
                  {t.cancelar}
                </button>
              </div>
            </div>
          ) : null}
          {abierto === null ? (
            <div className="gz-acciones">
              {g.variosEnZona && !g.oficial ? (
                <button
                  type="button"
                  className="boton secundario chico"
                  disabled={enviando}
                  onClick={hacerOficial}
                  data-testid={`hacer-oficial-${g.id}`}
                >
                  {t.hacerOficial}
                </button>
              ) : null}
              {director ? null : (
                <button
                  type="button"
                  className="boton secundario chico"
                  disabled={enviando}
                  onClick={ascender}
                >
                  {t.ascender}
                </button>
              )}
              <button
                type="button"
                className="boton secundario chico"
                onClick={() => setAbierto('zona')}
              >
                {t.cambiarZona}
              </button>
              <button
                type="button"
                className="boton secundario chico"
                onClick={() => setAbierto('agregar')}
                data-testid={`boton-agregar-zona-${g.id}`}
              >
                {t.agregarZona}
              </button>
              {estadoEntero ? null : (
                <button
                  type="button"
                  className="boton secundario chico"
                  disabled={enviando}
                  onClick={darEstado}
                  data-testid={`boton-todo-el-estado-${g.id}`}
                >
                  {t.todoElEstado}
                </button>
              )}
              <button
                type="button"
                className="boton secundario chico gz-peligro"
                onClick={() => setAbierto('quitar')}
              >
                {t.quitar}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </li>
  );
}

/** C-REPARTO-ZONA: centésimas de punto como «5» o «2,25». */
const puntosTexto = (c: number, idioma: Idioma) => textoPuntos(c, idioma === 'en' ? 'en' : 'es');

/**
 * C-PORCENTAJE-POR-GERENTE: el equipo carga los porcentajes del contrato de UN Gerente. Vacío = rige el
 * general. Pide confirmación y queda en la auditoría (lo anota el servidor).
 */
function EditarSusPorcentajes({
  g,
  t,
  idioma,
  alCerrar,
  alGuardar,
}: {
  g: Gerente;
  t: Textos;
  idioma: Idioma;
  alCerrar: () => void;
  alGuardar: (texto: string) => void;
}) {
  const inicial = (n: number | undefined) => (g.porcentajes?.propios ? String(n ?? '') : '');
  const [equipo, setEquipo] = useState(inicial(g.porcentajes?.equipo));
  const [saldo, setSaldo] = useState(inicial(g.porcentajes?.saldo));
  const [comercios, setComercios] = useState(inicial(g.porcentajes?.restaurantes));
  const decimal = (n: number | null | undefined) => (n == null ? '' : String(n / 100));
  const [puntos, setPuntos] = useState(decimal(g.porcentajes?.puntosViaje));
  const [tasa, setTasa] = useState(decimal(g.porcentajes?.tasaViaje));
  const [alcance, setAlcance] = useState<'equipo' | 'zona'>(g.porcentajes?.alcance ?? 'equipo');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const valor = (x: string) => (x.trim() === '' ? null : Number(x));
  const valores = [equipo, saldo, comercios].map(valor);
  const validos = valores.every((n) => n === null || (Number.isInteger(n) && n >= 0 && n <= 100));
  async function enviar(
    cuerpo: Record<string, number | string | null>,
    pregunta: string,
    ok: string,
  ) {
    if (!window.confirm(pregunta)) return;
    setEnviando(true);
    setError('');
    try {
      await pedir(
        'PUT',
        `/datos/admin/gerentes-zona/${encodeURIComponent(g.id)}/porcentajes`,
        cuerpo,
      );
      alGuardar(ok);
    } catch (e) {
      setError(errorGerente(e, idioma));
    } finally {
      setEnviando(false);
    }
  }
  // C-REPARTO-ZONA: puntos y comisión en centésimas (5 → 500; 2,25 → 225).
  const centesimas = (x: string) => {
    const v = x.trim().replace(',', '.');
    if (v === '') return null;
    const n = Math.round(Number(v) * 100);
    return Number.isFinite(n) && Math.abs(Number(v) * 100 - n) < 1e-6 ? n : NaN;
  };
  const guardar = () => {
    if (!validos) {
      setError(t.pctFuera100);
      return;
    }
    const p = centesimas(puntos);
    const ta = centesimas(tasa);
    const malPuntos =
      (p === null) !== (ta === null) ||
      Number.isNaN(p) ||
      Number.isNaN(ta) ||
      (p !== null && ta !== null && (p < 0 || ta <= 0 || ta > 10_000 || p > ta));
    if (malPuntos) {
      setError(t.pctPuntosMal);
      return;
    }
    const [e, s, c] = valores;
    void enviar(
      {
        equipo: e ?? null,
        saldo: s ?? null,
        restaurantes: c ?? null,
        puntosViaje: p,
        tasaViaje: ta,
        alcance: alcance === 'zona' ? 'zona' : null,
      },
      t.confirmarSusPct(g.nombre),
      t.susPctGuardados,
    );
  };
  const campo = (etiqueta: string, v: string, cambiar: (x: string) => void, id: string) => (
    <label className="gz-pct">
      <span>{etiqueta}</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        step={1}
        value={v}
        placeholder={t.pctVacio}
        onChange={(e) => cambiar(e.target.value)}
        data-testid={id}
      />
    </label>
  );
  return (
    <div className="gz-bloque">
      <p className="pista">{t.editarPctAyuda}</p>
      <div className="gz-pcts">
        {campo(t.pctSusEquipo, equipo, setEquipo, 'pct-propio-equipo')}
        {campo(t.pctSusSaldo, saldo, setSaldo, 'pct-propio-saldo')}
        {campo(t.pctSusComercios, comercios, setComercios, 'pct-propio-comercios')}
      </div>
      <p className="pista">{t.pctPuntosAyuda}</p>
      <div className="gz-pcts">
        <label className="gz-pct">
          <span>{t.pctPuntos}</span>
          <input
            type="text"
            inputMode="decimal"
            value={puntos}
            placeholder={t.pctVacio}
            onChange={(e) => setPuntos(e.target.value)}
            data-testid="pct-propio-puntos"
          />
        </label>
        <label className="gz-pct">
          <span>{t.pctTasa}</span>
          <input
            type="text"
            inputMode="decimal"
            value={tasa}
            placeholder={t.pctVacio}
            onChange={(e) => setTasa(e.target.value)}
            data-testid="pct-propio-tasa"
          />
        </label>
        <label className="gz-pct">
          <span>{t.pctAlcance}</span>
          <select
            value={alcance}
            onChange={(e) => setAlcance(e.target.value === 'zona' ? 'zona' : 'equipo')}
            data-testid="pct-propio-alcance"
          >
            <option value="equipo">{t.alcances.equipo}</option>
            <option value="zona">{t.alcances.zona}</option>
          </select>
        </label>
      </div>
      {error ? (
        <p role="alert" className="error-general">
          {error}
        </p>
      ) : null}
      <div className="gz-acciones">
        <button type="button" className="boton" disabled={enviando} onClick={guardar}>
          {t.guardarSusPct}
        </button>
        {g.porcentajes?.propios ? (
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() =>
              void enviar(
                {
                  equipo: null,
                  saldo: null,
                  restaurantes: null,
                  puntosViaje: null,
                  tasaViaje: null,
                  alcance: null,
                },
                t.confirmarGenerales(g.nombre),
                t.susPctGuardados,
              )
            }
          >
            {t.volverGenerales}
          </button>
        ) : null}
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {t.cancelar}
        </button>
      </div>
    </div>
  );
}

/** Las liquidaciones semanales del Gerente, con «Marcar pagada» y su referencia. */
function Liquidaciones({ g, t, idioma }: { g: Gerente; t: Textos; idioma: Idioma }) {
  const puede = usePermisos().puedeVer('dinero.ver');
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState<LiquidacionSemana[] | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    pedir<{ liquidaciones: LiquidacionSemana[] }>(
      'GET',
      `/datos/admin/gerentes-zona/${encodeURIComponent(g.id)}/liquidaciones`,
    )
      .then((r) => {
        if (vivo) setLista(r.liquidaciones ?? []);
      })
      .catch((e: unknown) => {
        if (vivo) setAviso({ ok: false, texto: errorGerente(e, idioma) });
      });
    return () => {
      vivo = false;
    };
  }, [abierto, vuelta, g.id, idioma]);
  if (!puede) return null;
  return (
    <section className="gz-bloque">
      <button
        type="button"
        className="boton secundario chico"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        {abierto ? t.ocultarLiq : t.verLiq}
      </button>
      {aviso ? (
        <p
          role={aviso.ok ? 'status' : 'alert'}
          className={aviso.ok ? 'texto-exito' : 'error-general'}
        >
          {aviso.texto}
        </p>
      ) : null}
      {abierto && lista === null && !aviso ? <p role="status">{t.cargando}</p> : null}
      {abierto && lista?.length === 0 ? <p className="pista">{t.sinLiq}</p> : null}
      {abierto && lista?.length ? (
        <ul className="gz-liquidaciones">
          {lista.map((l) => (
            <FilaLiquidacion
              key={l.id}
              l={l}
              t={t}
              idioma={idioma}
              conAcuerdo={Boolean(g.acuerdoAceptadoEn)}
              alPagar={() => {
                setAviso({ ok: true, texto: t.marcada });
                setVuelta((n) => n + 1);
              }}
              alFallar={(texto) => setAviso({ ok: false, texto })}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function FilaLiquidacion({
  l,
  t,
  idioma,
  conAcuerdo,
  alPagar,
  alFallar,
}: {
  l: LiquidacionSemana;
  t: Textos;
  idioma: Idioma;
  conAcuerdo: boolean;
  alPagar: () => void;
  alFallar: (texto: string) => void;
}) {
  const [referencia, setReferencia] = useState('');
  const [enviando, setEnviando] = useState(false);
  const pagada = l.estado === 'pagada';
  async function marcar() {
    setEnviando(true);
    try {
      await pedir(
        'POST',
        `/datos/admin/gerentes-zona/liquidaciones/${encodeURIComponent(l.id)}/pagada`,
        { referencia: referencia.trim() },
      );
      alPagar();
    } catch (e) {
      alFallar(errorGerente(e, idioma));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <li className="gz-liquidacion">
      <div className="gz-cabecera">
        <strong>{t.semanaDel(fechaGerente(l.semana, idioma))}</strong>
        <Insignia tono={pagada ? 'hecho' : 'pendiente'}>
          {new Map(Object.entries(t.estados)).get(l.estado) ?? l.estado}
        </Insignia>
      </div>
      <p>
        {t.deEquipo(l.pctEquipo)}: {monto(l.montoEquipo, l.moneda, idioma)} · {t.total}:{' '}
        <strong>{monto(l.total, l.moneda, idioma)}</strong>
      </p>
      {pagada ? (
        <p className="pista">
          {t.pagadaEl(fechaGerente(l.pagadaEn, idioma), l.referenciaPago ?? '')}
        </p>
      ) : (
        <>
          {conAcuerdo ? null : <p className="gz-falta">{t.acuerdoNo}</p>}
          <div className="gz-pagar">
            <input
              type="text"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              aria-label={t.referencia}
              placeholder={t.referencia}
              disabled={!conAcuerdo}
            />
            <button
              type="button"
              className="boton chico"
              disabled={!conAcuerdo || referencia.trim().length < 2 || enviando}
              onClick={() => void marcar()}
            >
              {t.marcarPagada}
            </button>
          </div>
        </>
      )}
    </li>
  );
}
