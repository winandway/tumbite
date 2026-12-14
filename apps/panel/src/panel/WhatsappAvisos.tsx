/* eslint-disable security/detect-object-injection -- las claves son servicios, ciudades y estados de listas propias o del servidor (validadas con zod) */
import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';
import './rezagados.css';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026, encargo 0.6 de Richard) — todos los países. En Configuración:
 * - el tablero de los avisos de pedidos por WhatsApp (enviados, entregados, leídos y fallidos de los
 *   últimos siete días y de hoy);
 * - el estado en Meta de cada plantilla (español e inglés);
 * - el interruptor por servicio y por ciudad, y los topes del día.
 * Cambiarlo es de alguien con alcance total (el servidor lo exige y lo audita).
 */

type Servicio = 'viaje' | 'envio' | 'comida' | 'logistica' | 'saldo' | 'conductor';
const SERVICIOS: readonly Servicio[] = [
  'viaje',
  'envio',
  'comida',
  'logistica',
  'saldo',
  'conductor',
];

type Ajustes = {
  servicios: Record<Servicio, boolean>;
  apagadosPorZona: Record<string, Servicio[]>;
  topeDiario: number;
  presupuestoDiaUsd: number;
  costoUsd: number;
};
type EstadoMeta = { estado: string; categoria: string | null; motivo: string | null } | null;
type Datos = {
  ajustes: Ajustes;
  tablero: {
    total: { enviados: number; entregados: number; leidos: number; fallidos: number; hoy: number };
    porAviso: Record<string, Record<string, number>>;
  };
  plantillas: {
    nombre: string;
    idioma: string;
    servicio: Servicio;
    imagen: boolean;
    cuerpo: string;
    estado: EstadoMeta;
  }[];
  zonas: { id: string; nombre: string; pais: string }[];
};

const T = {
  es: {
    titulo: 'Avisos de pedidos por WhatsApp',
    ayuda:
      'Le avisan al cliente antes de que pregunte: conductor asignado, llegó, terminado, paquete recogido con su foto, pedido aceptado, en camino con la foto de la comida, entregado y cancelado. Solo salen con la plantilla aprobada por Meta y a quien confirmó su celular por WhatsApp.',
    cargando: 'Cargando…',
    enviados: 'Enviados (7 días)',
    entregados: 'Entregados',
    leidos: 'Leídos',
    fallidos: 'Fallidos',
    hoy: 'Hoy',
    servicios: 'Servicios encendidos',
    nombres: {
      viaje: 'Mototaxi y taxi',
      envio: 'Envíos',
      comida: 'Comida y comercios',
      logistica: 'Logística',
      saldo: 'Saldo cargado',
      conductor: 'Conductores (llamado y bonos)',
    } as Record<Servicio, string>,
    ciudad: 'Apagar en una ciudad',
    elegirCiudad: 'Elige la ciudad',
    apagadoEn: 'Apagado en esta ciudad',
    tope: 'Mensajes al día como mucho',
    presupuesto: 'Dólares al día como mucho',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado.',
    plantillas: 'Plantillas en Meta',
    conFoto: 'con foto',
    estados: {
      APPROVED: 'Aprobada',
      PENDING: 'En revisión',
      REJECTED: 'Rechazada',
      PAUSED: 'En pausa',
      DISABLED: 'Desactivada',
      IN_APPEAL: 'En apelación',
      sin_crear: 'Sin crear',
    } as Record<string, string>,
    soloTotal: 'Para cambiarlo hace falta alcance total.',
  },
  en: {
    titulo: 'Order updates on WhatsApp',
    ayuda:
      'They tell the customer before they ask: driver assigned, arrived, trip finished, package picked up with its photo, order accepted, on the way with the food photo, delivered and canceled. They only go out with the template approved by Meta and to people who confirmed their phone on WhatsApp.',
    cargando: 'Loading…',
    enviados: 'Sent (7 days)',
    entregados: 'Delivered',
    leidos: 'Read',
    fallidos: 'Failed',
    hoy: 'Today',
    servicios: 'Services on',
    nombres: {
      viaje: 'Moto and car rides',
      envio: 'Deliveries',
      comida: 'Food and stores',
      logistica: 'Logistics',
      saldo: 'Balance added',
      conductor: 'Drivers (call to go online and bonuses)',
    } as Record<Servicio, string>,
    ciudad: 'Turn off in a city',
    elegirCiudad: 'Choose the city',
    apagadoEn: 'Off in this city',
    tope: 'Maximum messages per day',
    presupuesto: 'Maximum dollars per day',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved.',
    plantillas: 'Templates in Meta',
    conFoto: 'with photo',
    estados: {
      APPROVED: 'Approved',
      PENDING: 'In review',
      REJECTED: 'Rejected',
      PAUSED: 'Paused',
      DISABLED: 'Disabled',
      IN_APPEAL: 'In appeal',
      sin_crear: 'Not created',
    } as Record<string, string>,
    soloTotal: 'Changing this needs full access.',
  },
};

const tonoDe = (e: string | undefined) =>
  e === 'APPROVED'
    ? ('hecho' as const)
    : e === 'REJECTED' || e === 'DISABLED'
      ? ('problema' as const)
      : e === 'PENDING' || e === 'IN_APPEAL'
        ? ('pendiente' as const)
        : ('apagado' as const);

export function WhatsappAvisos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puedeGuardar = puedeVer('tickets.configurar');
  const [d, setD] = useState<Datos | null>(null);
  const [a, setA] = useState<Ajustes | null>(null);
  const [zona, setZona] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const leer = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/camila/whatsapp-avisos')
      .then((x) => {
        setD(x);
        setA(x.ajustes);
      })
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, []);
  useEffect(leer, [leer]);
  async function guardar() {
    if (!a) return;
    setOcupado(true);
    setMsg('');
    setError('');
    try {
      await pedir('PUT', '/datos/admin/camila/whatsapp-avisos', a);
      setMsg(t.guardado);
      leer();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }
  if (!d || !a)
    return (
      <section className="flex-tarjeta rez-tarjeta" data-testid="whatsapp-avisos">
        <h2>{t.titulo}</h2>
        <p className={error ? 'error-general' : 'pista'} role={error ? 'alert' : undefined}>
          {error || t.cargando}
        </p>
      </section>
    );
  const k = d.tablero.total;
  const apagados = zona ? (a.apagadosPorZona[zona] ?? []) : [];
  const cambiarZona = (s: Servicio, apagar: boolean) => {
    const lista = new Set(apagados);
    if (apagar) lista.add(s);
    else lista.delete(s);
    const resto = { ...a.apagadosPorZona };
    if (lista.size) resto[zona] = [...lista];
    else delete resto[zona];
    setA({ ...a, apagadosPorZona: resto });
  };
  const porNombre = new Map<string, Datos['plantillas']>();
  for (const p of d.plantillas) porNombre.set(p.nombre, [...(porNombre.get(p.nombre) ?? []), p]);
  return (
    <section className="flex-tarjeta rez-tarjeta" data-testid="whatsapp-avisos">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <div className="wa-cifras" data-testid="whatsapp-avisos-tablero">
        {[
          [t.enviados, k.enviados],
          [t.entregados, k.entregados],
          [t.leidos, k.leidos],
          [t.fallidos, k.fallidos],
          [t.hoy, k.hoy],
        ].map(([etq, n]) => (
          <div key={String(etq)} className="wa-cifra">
            <strong>{n}</strong>
            <span>{etq}</span>
          </div>
        ))}
      </div>
      <fieldset className="rez-sin-marco" disabled={!puedeGuardar || ocupado}>
        <legend>{t.servicios}</legend>
        {SERVICIOS.map((s) => (
          <label key={s} className="casilla-fila">
            <input
              type="checkbox"
              checked={a.servicios[s]}
              onChange={(e) => setA({ ...a, servicios: { ...a.servicios, [s]: e.target.checked } })}
              data-testid={`whatsapp-avisos-servicio-${s}`}
            />{' '}
            {t.nombres[s]}
          </label>
        ))}
        <label className="campo">
          {t.ciudad}
          <select
            value={zona}
            onChange={(e) => setZona(e.target.value)}
            data-testid="whatsapp-avisos-zona"
          >
            <option value="">{t.elegirCiudad}</option>
            {d.zonas.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nombre} ({z.pais})
              </option>
            ))}
          </select>
        </label>
        {zona
          ? SERVICIOS.map((s) => (
              <label key={`z-${s}`} className="casilla-fila">
                <input
                  type="checkbox"
                  checked={apagados.includes(s)}
                  onChange={(e) => cambiarZona(s, e.target.checked)}
                />{' '}
                {t.nombres[s]} · {t.apagadoEn}
              </label>
            ))
          : null}
        <div className="wa-fila">
          <label className="campo">
            {t.tope}
            <input
              type="number"
              min={0}
              max={20000}
              value={a.topeDiario}
              onChange={(e) =>
                setA({ ...a, topeDiario: Math.max(0, Math.floor(Number(e.target.value) || 0)) })
              }
            />
          </label>
          <label className="campo">
            {t.presupuesto}
            <input
              type="number"
              min={0}
              max={500}
              step={0.5}
              value={a.presupuestoDiaUsd}
              onChange={(e) =>
                setA({ ...a, presupuestoDiaUsd: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </label>
        </div>
        <button
          type="button"
          className="boton"
          onClick={() => void guardar()}
          data-testid="whatsapp-avisos-guardar"
        >
          {ocupado ? t.guardando : t.guardar}
        </button>
      </fieldset>
      {!puedeGuardar ? <p className="pista">{t.soloTotal}</p> : null}
      {msg ? <p className="exito-general">{msg}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <h3>{t.plantillas}</h3>
      <ul className="wa-plantillas" data-testid="whatsapp-avisos-plantillas">
        {[...porNombre.entries()].map(([nombre, ps]) => (
          <li key={nombre}>
            <code title={nombre}>{nombre}</code>
            {ps[0]?.imagen ? <span className="pista"> · {t.conFoto}</span> : null}{' '}
            {ps.map((p) => (
              <Insignia key={p.idioma} tono={tonoDe(p.estado?.estado)}>
                {p.idioma === 'es' ? 'ES' : 'EN'} ·{' '}
                {t.estados[p.estado?.estado ?? 'sin_crear'] ?? p.estado?.estado}
              </Insignia>
            ))}
            {ps.some((p) => p.estado?.motivo) ? (
              <span className="pista">
                {' '}
                {ps
                  .map((p) => p.estado?.motivo)
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ───────── C-LLAMADO-AUTOMATICO (14 dic 2026): el llamado automático de conductores (antes 0.5b-2)

type AjustesLlamado = {
  version: 2;
  encendido: boolean;
  sinConductorMinimo: number;
  minutosVentana: number;
  minutosBuscando: number;
  maxPorDisparo: number;
  porPersonaDia: number;
  horasEntre: number;
  horaDesde: number;
  horaHasta: number;
  horasUbicacion: number;
  zonasApagadas: string[];
  zonasMadrugada: string[];
};
type ZonaLlamado = { id: string; nombre: string; pais: string; disparos: number; llamados: number };
type DatosLlamado = {
  ajustes: AjustesLlamado;
  resumen: {
    hoy: number;
    hoyConectados: number;
    semana: number;
    semanaConectados: number;
    disparosHoy: number;
    salvadosHoy: number;
    salvadosSemana: number;
  };
  zonas?: ZonaLlamado[];
};

const TL = {
  es: {
    titulo: 'Llamado automático de conductores',
    ayuda:
      'Cuando en una ciudad hay pedidos sin conductor (o uno lleva demasiado buscando), Divoox llama a los conductores aprobados de ese tipo de vehículo que están desconectados, primero a los más cerca, con un aviso que dice cuántos clientes están pidiendo. El Gerente de Zona lo sabe en su celular y en su panel. Cada conductor puede apagarlo en su perfil.',
    encendido: 'Encendido',
    disparosHoy: 'Veces que se disparó hoy',
    hoy: 'Conductores llamados hoy',
    hoyConectados: 'Se conectaron en 15 minutos (hoy)',
    salvadosHoy: 'Pedidos salvados hoy',
    tasa: 'Se conectaron (7 días)',
    salvadosSemana: 'Pedidos salvados (7 días)',
    sinConductorMinimo: 'Pedidos sin conductor para llamar',
    minutosVentana: 'En cuántos minutos',
    minutosBuscando: 'O un pedido buscando más de (minutos)',
    maxPorDisparo: 'Conductores por llamado, como mucho',
    porPersonaDia: 'Llamados por conductor al día',
    horasEntre: 'Horas entre un llamado y otro',
    horaDesde: 'Desde la hora (de la ciudad)',
    horaHasta: 'Hasta la hora',
    horasUbicacion: 'Última ubicación válida (horas)',
    ciudades: 'Por ciudad',
    ciudad: 'Ciudad',
    llama: 'Llama',
    madrugada: 'También de madrugada',
    ultimas24: 'Últimas 24 horas',
    disparos24: (d: number, l: number) =>
      d === 0 ? 'Sin llamados' : `${d} ${d === 1 ? 'vez' : 'veces'} · ${l} llamados`,
    guardar: 'Guardar',
    guardado: 'Guardado.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Automatic driver call',
    ayuda:
      'When a city has requests without a driver (or one has been searching too long), Divoox calls the approved drivers of that vehicle type who are offline, the closest first, with an alert that says how many customers are requesting. The Zone Manager is told on their phone and in their panel. Each driver can turn it off in their profile.',
    encendido: 'On',
    disparosHoy: 'Times it fired today',
    hoy: 'Drivers called today',
    hoyConectados: 'Went online within 15 minutes (today)',
    salvadosHoy: 'Requests saved today',
    tasa: 'Went online (7 days)',
    salvadosSemana: 'Requests saved (7 days)',
    sinConductorMinimo: 'Requests without a driver to call',
    minutosVentana: 'Within how many minutes',
    minutosBuscando: 'Or one request searching more than (minutes)',
    maxPorDisparo: 'Most drivers per call',
    porPersonaDia: 'Calls per driver per day',
    horasEntre: 'Hours between calls',
    horaDesde: 'From hour (city time)',
    horaHasta: 'Until hour',
    horasUbicacion: 'Last valid location (hours)',
    ciudades: 'By city',
    ciudad: 'City',
    llama: 'Calls',
    madrugada: 'Also overnight',
    ultimas24: 'Last 24 hours',
    disparos24: (d: number, l: number) =>
      d === 0 ? 'No calls' : `${d} ${d === 1 ? 'time' : 'times'} · ${l} called`,
    guardar: 'Save',
    guardado: 'Saved.',
    cargando: 'Loading…',
  },
};

export function LlamadoConectarse({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TL, idioma);
  const { puedeVer } = usePermisos();
  const [d, setD] = useState<DatosLlamado | null>(null);
  const [a, setA] = useState<AjustesLlamado | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<DatosLlamado>('GET', '/datos/admin/camila/llamado-conectarse')
      .then((x) => {
        setD(x);
        setA(x.ajustes);
      })
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, []);
  if (!d || !a)
    return (
      <section className="flex-tarjeta rez-tarjeta" data-testid="llamado-conectarse">
        <h2>{t.titulo}</h2>
        <p className={error ? 'error-general' : 'pista'}>{error || t.cargando}</p>
      </section>
    );
  const numero = (
    k: keyof AjustesLlamado,
    etiqueta: string,
    min: number,
    max: number,
    paso = 1,
  ) => (
    <label className="campo" key={k}>
      {etiqueta}
      <input
        type="number"
        min={min}
        max={max}
        step={paso}
        value={Number(a[k])}
        onChange={(e) =>
          setA({ ...a, [k]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })
        }
      />
    </label>
  );
  const r = d.resumen;
  return (
    <section className="flex-tarjeta rez-tarjeta" data-testid="llamado-conectarse">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <div className="wa-cifras" data-testid="llamado-resumen">
        {[
          [t.disparosHoy, r.disparosHoy ?? 0],
          [t.hoy, r.hoy],
          [t.hoyConectados, r.hoyConectados],
          [t.salvadosHoy, r.salvadosHoy ?? 0],
          [t.tasa, r.semana ? `${Math.round((r.semanaConectados / r.semana) * 100)} %` : '—'],
          [t.salvadosSemana, r.salvadosSemana ?? 0],
        ].map(([etq, n]) => (
          <div key={String(etq)} className="wa-cifra">
            <strong>{n}</strong>
            <span>{etq}</span>
          </div>
        ))}
      </div>
      <fieldset className="rez-sin-marco" disabled={!puedeVer('tickets.configurar')}>
        <label className="casilla-fila">
          <input
            type="checkbox"
            checked={a.encendido}
            onChange={(e) => setA({ ...a, encendido: e.target.checked })}
            data-testid="llamado-encendido"
          />{' '}
          {t.encendido}
        </label>
        <div className="wa-fila">
          {numero('sinConductorMinimo', t.sinConductorMinimo, 1, 50)}
          {numero('minutosVentana', t.minutosVentana, 5, 120)}
          {numero('minutosBuscando', t.minutosBuscando, 1, 30)}
          {numero('maxPorDisparo', t.maxPorDisparo, 1, 100)}
          {numero('porPersonaDia', t.porPersonaDia, 0, 10)}
          {numero('horasEntre', t.horasEntre, 1, 24)}
          {numero('horaDesde', t.horaDesde, 0, 23)}
          {numero('horaHasta', t.horaHasta, 1, 24)}
          {numero('horasUbicacion', t.horasUbicacion, 1, 168)}
        </div>
        {d.zonas?.length ? (
          <div className="tabla-scroll">
            <table className="tabla" data-testid="llamado-ciudades">
              <caption>{t.ciudades}</caption>
              <thead>
                <tr>
                  <th>{t.ciudad}</th>
                  <th>{t.llama}</th>
                  <th>{t.madrugada}</th>
                  <th>{t.ultimas24}</th>
                </tr>
              </thead>
              <tbody>
                {d.zonas.map((z) => (
                  <tr key={z.id} data-testid={`llamado-ciudad-${z.id}`}>
                    <td>
                      {z.nombre} <span className="pista">{z.pais}</span>
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`${t.llama}: ${z.nombre}`}
                        checked={!a.zonasApagadas.includes(z.id)}
                        onChange={(e) =>
                          setA({
                            ...a,
                            zonasApagadas: e.target.checked
                              ? a.zonasApagadas.filter((x) => x !== z.id)
                              : [...a.zonasApagadas, z.id],
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`${t.madrugada}: ${z.nombre}`}
                        checked={a.zonasMadrugada.includes(z.id)}
                        onChange={(e) =>
                          setA({
                            ...a,
                            zonasMadrugada: e.target.checked
                              ? [...a.zonasMadrugada, z.id]
                              : a.zonasMadrugada.filter((x) => x !== z.id),
                          })
                        }
                      />
                    </td>
                    <td>{t.disparos24(z.disparos, z.llamados)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <button
          type="button"
          className="boton"
          data-testid="llamado-guardar"
          onClick={() => {
            setMsg('');
            setError('');
            pedir('PUT', '/datos/admin/camila/llamado-conectarse', a)
              .then(() => setMsg(t.guardado))
              .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
          }}
        >
          {t.guardar}
        </button>
      </fieldset>
      {msg ? <p className="exito-general">{msg}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
