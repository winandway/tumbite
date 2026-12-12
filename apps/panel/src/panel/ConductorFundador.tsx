import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  NOMBRE_PROMO_FUNDADOR,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR en el panel (11 dic 2026, Richard por Gerencia) — «El Aguinaldo Divoox»
 * (el nombre vive en `NOMBRE_PROMO_FUNDADOR`). Dentro de Promociones (Configuración). 12 dic 2026,
 * Richard: «Si todos aceptan, pues lanzamos la promoción. Y si vemos que muchos no lo aceptan, pues la
 * paramos». Primero el equipo INVITA a los conductores de la ciudad (aviso al celular y en Driver, con
 * su chulito); el contador dice en vivo cuántos fueron avisados, lo vieron, aceptaron, dijeron «Ahora
 * no» o no respondieron. Los clientes no ven nada hasta que el DUEÑO la enciende para ellos. Todo el
 * equipo ve los premios Bronce entregados (de 100), los sacados, las invitaciones de clientes (solo
 * medición) y saca del programa al que lo pidió por su Gerente de Zona (o lo vuelve a incluir), con
 * motivo. Solo el dueño enciende o apaga, ajusta la fecha tope y nombra un Bronce (lo decide el servidor).
 */
type ZonaFundador = {
  zonaId: string;
  zonaNombre: string;
  activa: boolean;
  encendidaEn: string | null;
  venceEn: string | null;
  terminadaEn: string | null;
  topeConductores: number;
  participantes: number;
  convocadaEn: string | null;
  pueden: number;
  avisados: number;
  vieron: number;
  ahoraNo: number;
  sinResponder: number;
  premiados: number;
  premiosCompletos: boolean;
  sacados: number;
  bronce: number;
  carrerasMax: number;
  montoMax: number;
  topeDiario: number;
  radioKm: number;
  usadas: number;
  enCurso: number;
  invitado: number;
  vivas: number;
  dormidas: number;
};
type ConductorFundador = {
  conductorId: string;
  nombre: string;
  telefono: string | null;
  zonaId: string | null;
  apuntadoEn: string | null;
  puntos: number;
  carreras: number;
  hechas: number;
  nivel: 'ninguno' | 'inicio' | 'bronce';
  sinCobroHasta: string | null;
  nombrado: boolean;
  participa: boolean;
  sacadoEn: string | null;
  sacadoMotivo: string | null;
  sacadoPor: string | null;
  respuesta: 'acepta' | 'ahora_no' | null;
  respondidoEn: string | null;
  vistoEn: string | null;
  avisadoEn: string | null;
};
type Datos = { zonas: ZonaFundador[]; conductores: ConductorFundador[]; dueno: boolean };
type Zona = { id: string; nombre: string };

const T = {
  es: {
    titulo: NOMBRE_PROMO_FUNDADOR.es as string,
    ayuda:
      'Divoox no pone dinero. Primero se invita a los conductores aprobados en Moto o Carro de la ciudad: les llega un aviso al celular y en Driver ven la promoción con la casilla «Quiero ser Conductor Fundador». Solo quien acepta invita la primera carrera de clientes nuevos, hasta el tope, y como máximo sus 20 carreras. Los primeros en completarlas, hasta el número de premios, suben a Bronce y reciben su aguinaldo: quince días sin cobro. Los clientes no ven nada hasta que el dueño la enciende para ellos, mirando cuántos aceptaron. La promoción termina sola cuando se entregan todos los premios o en la fecha tope. Quien aceptó y ya no quiere se lo pide a su Gerente de Zona y aquí se le saca.',
    ciudad: 'Ciudad',
    encendida: 'Encendida para clientes',
    apagada: 'Apagada para clientes',
    convocada: (f: string) => `Invitación a los conductores abierta desde ${f} (UTC)`,
    sinConvocar: 'Los conductores todavía no fueron invitados',
    contador: (c: {
      pueden: number;
      avisados: number;
      vieron: number;
      participantes: number;
      ahoraNo: number;
      sinResponder: number;
    }) =>
      `${c.pueden} pueden aceptar · ${c.avisados} avisados al celular · ${c.vieron} lo vieron · ${c.participantes} aceptaron · ${c.ahoraNo} dijeron «Ahora no» · ${c.sinResponder} sin responder`,
    convocarTitulo: 'Invitar a los conductores',
    convocarAyuda:
      'Abre la promoción solo para los conductores de la ciudad elegida: a cada uno le llega un aviso al celular y la ve en Driver para aceptar o decir «Ahora no». Los clientes no ven nada todavía. Tocarlo otra vez avisa solo a los que faltan, como los aprobados después.',
    motivoConvocar: 'Motivo',
    convocar: 'Invitar a los conductores de esta ciudad',
    avisarFaltan: 'Avisar a los que faltan',
    convocadoOk: (n: number, q: number) =>
      `Avisamos a ${n} ${n === 1 ? 'conductor' : 'conductores'}.${q ? ` Quedan ${q} por avisar: toca el botón otra vez.` : ''} Quedó en la auditoría con tu nombre.`,
    desde: (f: string) => `desde ${f} (UTC)`,
    hasta: (f: string) => `fecha tope ${f} (UTC)`,
    terminada: (f: string) => `Terminada el ${f} (UTC)`,
    cupo: (p: number, de: number, b: number, s: number) =>
      `${p} de ${de} premios Bronce entregados · ${b} en Bronce en total · ${s} ${s === 1 ? 'sacado' : 'sacados'}`,
    lleno: 'Premios completos: la promoción terminó',
    carreras: (n: number, m: string, c: number) => `${n} carreras invitadas (${m}) · ${c} en curso`,
    invitaciones: (v: number, d: number) =>
      `${v} invitaciones vivas sin usar · ${d} con tres días o más sin usarse`,
    topeConductores: 'Premios Bronce (los primeros que completan)',
    carrerasMax: 'Carreras invitadas por conductor (total)',
    venceEn: 'Fecha tope (vacía = 30 días o la que ya tiene)',
    montoMax: 'Hasta (centavos de dólar)',
    topeDiario: 'Carreras invitadas por conductor al día',
    radioKm: 'Buscar un Conductor Fundador hasta (km)',
    motivo: 'Motivo del cambio',
    encender: 'Encender para los clientes de esta ciudad',
    apagar: 'Apagar en esta ciudad',
    guardar: 'Guardar',
    soloDueno:
      'Solo el dueño de Divoox enciende el programa o nombra a un Conductor Fundador Bronce.',
    sinCiudades: 'Todavía no se invitó a los conductores de ninguna ciudad.',
    nombrarTitulo: 'Nombrar Conductor Fundador Bronce',
    nombrarAyuda:
      'El premio del Gerente de Zona. Pasa directo a Bronce, con su perfil nuevo y su aguinaldo: quince días sin cobro desde hoy (una sola vez en su vida). No gasta ninguno de los premios Bronce de la ciudad.',
    telefono: 'Celular del conductor',
    nombrar: 'Nombrar Bronce',
    nombrado: (n: string, f: string | null) =>
      f
        ? `${n} ya es Conductor Fundador Bronce. Sin cobro hasta ${f} (UTC).`
        : `${n} ya es Conductor Fundador Bronce.`,
    yaTuvo: 'Ya había tenido sus días sin cobro: no se le dan otra vez.',
    conductoresTitulo: 'Conductores del programa',
    nadie: 'Todavía no hay conductores aprobados en Moto o Carro en las ciudades del programa.',
    salidaTitulo: 'Sacar a un conductor del programa',
    salidaAyuda:
      'Quien acepta no tiene botón para salirse. Si ya no quiere participar, se lo dice a su Gerente de Zona y aquí lo sacas: deja de recibir carreras invitadas y conserva lo que ya ganó. Escribe el motivo y toca «Sacar» en su fila. Queda tu nombre y la hora.',
    motivoSalida: 'Motivo (para sacar o volver a incluir)',
    sacar: 'Sacar',
    incluir: 'Volver a incluir',
    sacado: (f: string, por: string | null, m: string | null) =>
      `Sacado el ${f} (UTC)${por ? ` por ${por}` : ''}${m ? `: ${m}` : ''}`,
    sacadoOk: (n: string) => `${n} ya no participa. Quedó en la auditoría con tu nombre.`,
    incluidoOk: (n: string) => `${n} participa otra vez. Quedó en la auditoría con tu nombre.`,
    colNombre: 'Conductor',
    colNivel: 'Nivel',
    colPuntos: 'Puntos',
    colCarreras: 'Carreras',
    deMax: (n: number, m: number) => `${n} de ${m}`,
    colSinCobro: 'Sin cobro hasta',
    colApuntado: 'Participa',
    si: 'Sí',
    no: 'No',
    respuesta: (c: ConductorFundador) =>
      c.respuesta === 'acepta' || c.apuntadoEn
        ? `Aceptó el ${c.respondidoEn ?? c.apuntadoEn} (UTC)`
        : c.respuesta === 'ahora_no'
          ? 'Dijo «Ahora no»'
          : c.vistoEn
            ? 'Lo vio, sin responder'
            : c.avisadoEn
              ? 'Avisado, todavía no lo abre'
              : 'Sin avisar',
    niveles: {
      ninguno: 'Sin carreras aún',
      inicio: 'Fundador · Inicio',
      bronce: 'Fundador Bronce',
    },
    guardado: 'Guardado. Quedó en la auditoría con tu nombre.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: NOMBRE_PROMO_FUNDADOR.en as string,
    ayuda:
      'Divoox puts in no money. First, approved Moto or Car drivers in the city are invited: they get a phone notification and see the promotion in Driver with the “I want to be a Founding Driver” box. Only those who accept treat new customers to their first ride, up to the cap, and at most their 20 rides. The first to complete them, up to the number of awards, move up to Bronze and get their aguinaldo: fifteen days with no fees. Customers see nothing until the owner turns it on for them, based on how many accepted. The promotion ends on its own once every award is given or on the end date. Drivers who accepted and no longer want to take part ask their Zone Manager and you take them out here.',
    ciudad: 'City',
    encendida: 'On for customers',
    apagada: 'Off for customers',
    convocada: (f: string) => `Driver invitation open since ${f} (UTC)`,
    sinConvocar: 'Drivers haven’t been invited yet',
    contador: (c: {
      pueden: number;
      avisados: number;
      vieron: number;
      participantes: number;
      ahoraNo: number;
      sinResponder: number;
    }) =>
      `${c.pueden} can accept · ${c.avisados} notified · ${c.vieron} saw it · ${c.participantes} accepted · ${c.ahoraNo} said “Not now” · ${c.sinResponder} haven’t answered`,
    convocarTitulo: 'Invite the drivers',
    convocarAyuda:
      'Opens the promotion only to drivers in the selected city: each one gets a phone notification and sees it in Driver to accept or say “Not now”. Customers see nothing yet. Tapping it again only notifies the ones still missing, like drivers approved later.',
    motivoConvocar: 'Reason',
    convocar: 'Invite this city’s drivers',
    avisarFaltan: 'Notify the ones still missing',
    convocadoOk: (n: number, q: number) =>
      `We notified ${n} ${n === 1 ? 'driver' : 'drivers'}.${q ? ` ${q} still to notify: tap the button again.` : ''} It’s in the audit log with your name.`,
    desde: (f: string) => `since ${f} (UTC)`,
    hasta: (f: string) => `end date ${f} (UTC)`,
    terminada: (f: string) => `Ended on ${f} (UTC)`,
    cupo: (p: number, de: number, b: number, s: number) =>
      `${p} of ${de} Bronze awards given · ${b} at Bronze in total · ${s} taken out`,
    lleno: 'All awards given: the promotion ended',
    carreras: (n: number, m: string, c: number) => `${n} rides treated (${m}) · ${c} in progress`,
    invitaciones: (v: number, d: number) =>
      `${v} unused invitations · ${d} unused for three days or more`,
    topeConductores: 'Bronze awards (the first to complete)',
    carrerasMax: 'Treated rides per driver (total)',
    venceEn: 'End date (empty = 30 days or the current one)',
    montoMax: 'Up to (US cents)',
    topeDiario: 'Treated rides per driver per day',
    radioKm: 'Look for a Founding Driver within (km)',
    motivo: 'Reason for the change',
    encender: 'Turn on for this city’s customers',
    apagar: 'Turn off in this city',
    guardar: 'Save',
    soloDueno: 'Only the Divoox owner turns the program on or names a Founding Driver Bronze.',
    sinCiudades: 'No city’s drivers have been invited yet.',
    nombrarTitulo: 'Name a Founding Driver Bronze',
    nombrarAyuda:
      'The Zone Manager’s award. They go straight to Bronze, with their new profile and their aguinaldo: fifteen days with no fees starting today (once in a lifetime). It doesn’t use any of the city’s Bronze awards.',
    telefono: 'Driver’s phone number',
    nombrar: 'Name Bronze',
    nombrado: (n: string, f: string | null) =>
      f
        ? `${n} is now a Founding Driver Bronze. No fees until ${f} (UTC).`
        : `${n} is now a Founding Driver Bronze.`,
    yaTuvo: 'They already had their fee-free days: they don’t get them again.',
    conductoresTitulo: 'Drivers in the program',
    nadie: 'There are no approved Moto or Car drivers in the program’s cities yet.',
    salidaTitulo: 'Take a driver out of the program',
    salidaAyuda:
      'Drivers who accept have no button to leave. If one no longer wants to take part, they tell their Zone Manager and you take them out here: they stop getting treated rides and keep what they already earned. Write the reason and tap “Take out” on their row. Your name and the time are recorded.',
    motivoSalida: 'Reason (to take out or add back)',
    sacar: 'Take out',
    incluir: 'Add back',
    sacado: (f: string, por: string | null, m: string | null) =>
      `Taken out on ${f} (UTC)${por ? ` by ${por}` : ''}${m ? `: ${m}` : ''}`,
    sacadoOk: (n: string) => `${n} no longer takes part. It’s in the audit log with your name.`,
    incluidoOk: (n: string) => `${n} takes part again. It’s in the audit log with your name.`,
    colNombre: 'Driver',
    colNivel: 'Level',
    colPuntos: 'Points',
    colCarreras: 'Rides',
    deMax: (n: number, m: number) => `${n} of ${m}`,
    colSinCobro: 'No fees until',
    colApuntado: 'Takes part',
    si: 'Yes',
    no: 'No',
    respuesta: (c: ConductorFundador) =>
      c.respuesta === 'acepta' || c.apuntadoEn
        ? `Accepted on ${c.respondidoEn ?? c.apuntadoEn} (UTC)`
        : c.respuesta === 'ahora_no'
          ? 'Said “Not now”'
          : c.vistoEn
            ? 'Saw it, no answer yet'
            : c.avisadoEn
              ? 'Notified, hasn’t opened it'
              : 'Not notified',
    niveles: { ninguno: 'No rides yet', inicio: 'Founding · Starter', bronce: 'Founding Bronze' },
    guardado: 'Saved. It’s in the audit log with your name.',
    cargando: 'Loading…',
  },
};

type Form = {
  zonaId: string;
  topeConductores: string;
  carrerasMax: string;
  venceEn: string;
  montoMax: string;
  topeDiario: string;
  radioKm: string;
  motivo: string;
  telefono: string;
  motivoBronce: string;
  motivoSalida: string;
  motivoConvocar: string;
};
const ZONA_INICIAL = 'VE-BOL-GUAYANA';

export function ConductorFundador({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [errorSalida, setErrorSalida] = useState('');
  const [okSalida, setOkSalida] = useState('');
  const [errorConvocar, setErrorConvocar] = useState('');
  const [okConvocar, setOkConvocar] = useState('');
  const b = useBorrador<Form>({
    formulario: 'promo-conductor-fundador',
    cuenta: 'superadmin',
    inicial: {
      zonaId: ZONA_INICIAL,
      topeConductores: '100',
      carrerasMax: '20',
      venceEn: '',
      montoMax: '200',
      topeDiario: '6',
      radioKm: '9',
      motivo: '',
      telefono: '',
      motivoBronce: '',
      motivoSalida: '',
      motivoConvocar: '',
    },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const dinero = (c: number) => formatearMonto(c, 'USD', idioma);
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', '/datos/admin/fundador')
      .then((d) => {
        if (!vivo) return;
        // Una respuesta sin sus listas no rompe la pantalla de Promociones: se dice y se sigue.
        if (Array.isArray(d?.zonas) && Array.isArray(d?.conductores)) setDatos(d);
        else console.error('fundador: respuesta sin zonas ni conductores', d);
      })
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas')
      .then((d) => vivo && setZonas(Array.isArray(d?.zonas) ? d.zonas : []))
      .catch((x: unknown) => console.error('fundador: no se pudieron leer las ciudades', x));
    return () => {
      vivo = false;
    };
  }, []);
  const actual = datos?.zonas.find((z) => z.zonaId === v.zonaId) ?? null;

  async function guardarZona(activa: boolean) {
    setError('');
    setOk('');
    try {
      const d = await pedir<Omit<Datos, 'dueno'>>(
        'PUT',
        `/datos/admin/fundador/zonas/${encodeURIComponent(v.zonaId)}`,
        {
          activa,
          topeConductores: Number(v.topeConductores),
          carrerasMax: Number(v.carrerasMax),
          venceEn: v.venceEn.trim() || null,
          montoMax: Number(v.montoMax),
          topeDiario: Number(v.topeDiario),
          radioKm: Number(v.radioKm),
          motivo: v.motivo.trim(),
        },
      );
      setDatos((x) => (x ? { ...x, ...d } : x));
      b.cambiar('motivo', '');
      setOk(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function nombrar() {
    setError('');
    setOk('');
    try {
      const d = await pedir<
        Omit<Datos, 'dueno'> & {
          nombrado: { nombre: string; sinCobroHasta: string | null; diasNuevos: boolean };
        }
      >('POST', '/datos/admin/fundador/bronce', {
        telefono: v.telefono.trim(),
        zonaId: v.zonaId,
        motivo: v.motivoBronce.trim(),
      });
      setDatos((x) => (x ? { ...x, zonas: d.zonas, conductores: d.conductores } : x));
      b.cambiar('telefono', '');
      b.cambiar('motivoBronce', '');
      setOk(
        `${t.nombrado(d.nombrado.nombre, d.nombrado.sinCobroHasta)}${d.nombrado.diasNuevos ? '' : ` ${t.yaTuvo}`}`,
      );
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function convocar() {
    setErrorConvocar('');
    setOkConvocar('');
    try {
      const d = await pedir<
        Omit<Datos, 'dueno'> & { avisos: { avisados: number; quedan: number } }
      >('POST', `/datos/admin/fundador/zonas/${encodeURIComponent(v.zonaId)}/convocar`, {
        motivo: v.motivoConvocar.trim(),
      });
      setDatos((x) => (x ? { ...x, zonas: d.zonas, conductores: d.conductores } : x));
      b.cambiar('motivoConvocar', '');
      setOkConvocar(t.convocadoOk(d.avisos.avisados, d.avisos.quedan));
    } catch (x) {
      setErrorConvocar(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  async function cambiarSalida(c: ConductorFundador, accion: 'sacar' | 'incluir') {
    setErrorSalida('');
    setOkSalida('');
    try {
      const d = await pedir<Omit<Datos, 'dueno'>>(
        'POST',
        `/datos/admin/fundador/conductores/${encodeURIComponent(c.conductorId)}/${accion}`,
        { motivo: v.motivoSalida.trim() },
      );
      setDatos((x) => (x ? { ...x, zonas: d.zonas, conductores: d.conductores } : x));
      b.cambiar('motivoSalida', '');
      setOkSalida(accion === 'sacar' ? t.sacadoOk(c.nombre) : t.incluidoOk(c.nombre));
    } catch (x) {
      setErrorSalida(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <div className="flex-tarjeta" data-testid="conductor-fundador">
      <h4>
        {t.titulo}
        <AyudaAqui guia="divoox-aguinaldo" idioma={idioma} />
      </h4>
      <p className="ficha-nota">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      {!datos ? (
        <p className="pista">{t.cargando}</p>
      ) : (
        <>
          {datos.zonas.length ? (
            <ul className="lista-simple" data-testid="fundador-zonas">
              {datos.zonas.map((z) => (
                <li key={z.zonaId} data-testid={`fundador-zona-${z.zonaId}`}>
                  <strong>{z.zonaNombre}</strong> · {z.activa ? t.encendida : t.apagada}
                  {z.encendidaEn ? ` ${t.desde(z.encendidaEn)}` : ''}
                  {z.terminadaEn ? (
                    <>
                      <br />
                      <strong>{t.terminada(z.terminadaEn)}</strong>
                    </>
                  ) : z.venceEn ? (
                    ` · ${t.hasta(z.venceEn)}`
                  ) : (
                    ''
                  )}
                  <br />
                  {z.convocadaEn ? t.convocada(z.convocadaEn) : t.sinConvocar}
                  <br />
                  <strong data-testid="fundador-contador">{t.contador(z)}</strong>
                  <br />
                  <span data-testid="fundador-cupo">
                    {t.cupo(z.premiados, z.topeConductores, z.bronce, z.sacados)}
                  </span>
                  {z.premiosCompletos ? <strong> · {t.lleno}</strong> : null}
                  <br />
                  {t.carreras(z.usadas, dinero(z.invitado), z.enCurso)}
                  <br />
                  <span data-testid="fundador-invitaciones">
                    {t.invitaciones(z.vivas, z.dormidas)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pista">{t.sinCiudades}</p>
          )}
          <h4>{t.convocarTitulo}</h4>
          <p className="pista">{t.convocarAyuda}</p>
          <div className="fila-campos">
            <label className="campo">
              {t.ciudad}
              <select
                value={v.zonaId}
                onChange={(e) => b.cambiar('zonaId', e.target.value)}
                data-testid="fundador-ciudad"
              >
                {(zonas.some((z) => z.id === v.zonaId)
                  ? zonas
                  : [{ id: v.zonaId, nombre: v.zonaId }, ...zonas]
                ).map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              {t.motivoConvocar}
              <input
                value={v.motivoConvocar}
                onChange={(e) => b.cambiar('motivoConvocar', e.target.value)}
                data-testid="fundador-motivo-convocar"
              />
            </label>
            <button
              type="button"
              className="boton"
              onClick={() => void convocar()}
              data-testid="fundador-convocar"
            >
              {actual?.convocadaEn ? t.avisarFaltan : t.convocar}
            </button>
          </div>
          {errorConvocar ? (
            <p className="error-general" role="alert">
              {errorConvocar}
            </p>
          ) : null}
          {okConvocar ? (
            <p className="texto-exito" role="status">
              {okConvocar}
            </p>
          ) : null}
          {datos.dueno ? (
            <form className="formulario" noValidate onSubmit={(e) => e.preventDefault()}>
              <AvisoBorrador
                visible={b.recuperado}
                idioma={idioma}
                empezar={() => void b.empezarDeNuevo()}
              />
              <div className="fila-campos">
                <label className="campo">
                  {t.topeConductores}
                  <input
                    inputMode="numeric"
                    value={v.topeConductores}
                    onChange={(e) =>
                      b.cambiar('topeConductores', e.target.value.replace(/\D/g, ''))
                    }
                  />
                </label>
                <label className="campo">
                  {t.carrerasMax}
                  <input
                    inputMode="numeric"
                    value={v.carrerasMax}
                    onChange={(e) => b.cambiar('carrerasMax', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="campo">
                  {t.venceEn}
                  <input
                    type="date"
                    value={v.venceEn}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => b.cambiar('venceEn', e.target.value)}
                    data-testid="fundador-vence"
                  />
                </label>
                <label className="campo">
                  {t.montoMax}
                  <input
                    inputMode="numeric"
                    value={v.montoMax}
                    onChange={(e) => b.cambiar('montoMax', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="campo">
                  {t.topeDiario}
                  <input
                    inputMode="numeric"
                    value={v.topeDiario}
                    onChange={(e) => b.cambiar('topeDiario', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
                <label className="campo">
                  {t.radioKm}
                  <input
                    inputMode="numeric"
                    value={v.radioKm}
                    onChange={(e) => b.cambiar('radioKm', e.target.value.replace(/\D/g, ''))}
                    data-testid="fundador-radio"
                  />
                </label>
              </div>
              <label className="campo">
                {t.motivo}
                <input
                  value={v.motivo}
                  onChange={(e) => b.cambiar('motivo', e.target.value)}
                  data-testid="fundador-motivo"
                />
              </label>
              <div className="fila-campos">
                {actual?.terminadaEn ? null : actual?.activa ? (
                  <>
                    <button
                      type="button"
                      className="boton"
                      onClick={() => void guardarZona(true)}
                      data-testid="fundador-guardar"
                    >
                      {t.guardar}
                    </button>
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => void guardarZona(false)}
                      data-testid="fundador-apagar"
                    >
                      {t.apagar}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="boton"
                    onClick={() => void guardarZona(true)}
                    data-testid="fundador-encender"
                  >
                    {t.encender}
                  </button>
                )}
              </div>

              <h4>{t.nombrarTitulo}</h4>
              <p className="pista">{t.nombrarAyuda}</p>
              <div className="fila-campos">
                <label className="campo">
                  {t.telefono}
                  <input
                    type="tel"
                    inputMode="tel"
                    value={v.telefono}
                    onChange={(e) => b.cambiar('telefono', e.target.value)}
                    data-testid="fundador-telefono"
                  />
                </label>
                <label className="campo">
                  {t.motivo}
                  <input
                    value={v.motivoBronce}
                    onChange={(e) => b.cambiar('motivoBronce', e.target.value)}
                    data-testid="fundador-motivo-bronce"
                  />
                </label>
                <button
                  type="button"
                  className="boton"
                  onClick={() => void nombrar()}
                  data-testid="fundador-nombrar"
                >
                  {t.nombrar}
                </button>
              </div>
            </form>
          ) : (
            <p className="pista">{t.soloDueno}</p>
          )}

          <h4>{t.conductoresTitulo}</h4>
          {datos.conductores.length ? (
            <>
              <h5>{t.salidaTitulo}</h5>
              <p className="pista">{t.salidaAyuda}</p>
              <label className="campo">
                {t.motivoSalida}
                <input
                  value={v.motivoSalida}
                  onChange={(e) => b.cambiar('motivoSalida', e.target.value)}
                  data-testid="fundador-motivo-salida"
                />
              </label>
              {errorSalida ? (
                <p className="error-general" role="alert">
                  {errorSalida}
                </p>
              ) : null}
              {okSalida ? (
                <p className="texto-exito" role="status">
                  {okSalida}
                </p>
              ) : null}
            </>
          ) : null}
          {datos.conductores.length ? (
            <div className="tabla-ancha">
              <table className="tabla" data-testid="fundador-conductores">
                <thead>
                  <tr>
                    <th>{t.colNombre}</th>
                    <th>{t.colNivel}</th>
                    <th>{t.colPuntos}</th>
                    <th>{t.colCarreras}</th>
                    <th>{t.colSinCobro}</th>
                    <th>{t.colApuntado}</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.conductores.map((c) => (
                    <tr key={c.conductorId}>
                      <td>
                        {c.nombre}
                        {c.telefono ? <div className="pista">{c.telefono}</div> : null}
                      </td>
                      <td>{t.niveles[c.nivel]}</td>
                      <td>{c.puntos.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE')}</td>
                      <td>{t.deMax(c.hechas, actual?.carrerasMax ?? 20)}</td>
                      <td>{c.sinCobroHasta ?? '—'}</td>
                      <td style={{ minWidth: 190 }}>
                        <div data-testid={`fundador-participa-${c.conductorId}`}>
                          {c.sacadoEn ? (
                            <>
                              {t.no}
                              <div className="pista" style={{ whiteSpace: 'normal' }}>
                                {t.sacado(c.sacadoEn, c.sacadoPor, c.sacadoMotivo)}
                              </div>
                            </>
                          ) : c.participa ? (
                            t.si
                          ) : (
                            t.no
                          )}
                          {c.sacadoEn ? null : (
                            <div className="pista" style={{ whiteSpace: 'normal' }}>
                              {t.respuesta(c)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          className="boton secundario"
                          style={{ marginTop: 6 }}
                          onClick={() => void cambiarSalida(c, c.sacadoEn ? 'incluir' : 'sacar')}
                          data-testid={`fundador-${c.sacadoEn ? 'incluir' : 'sacar'}-${c.conductorId}`}
                        >
                          {c.sacadoEn ? t.incluir : t.sacar}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="pista">{t.nadie}</p>
          )}
        </>
      )}
    </div>
  );
}
