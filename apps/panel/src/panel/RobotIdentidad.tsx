import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma, nombrePais } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { fechaSuper } from './horario';

/**
 * C-ROBOT-IDENTIDAD (30 nov 2026, roadmap 0.5): Verificaciones → Configuración. El robot aprueba la
 * identidad SOLO cuando todo está en verde (la misma regla de «Aprobar en verde»), con lo ya guardado
 * y sin IA. Aquí se enciende, se le pone el tope por hora y se ve la muestra del día para revisarla.
 *
 * C-KYC-AUTO (11 dic 2026): la verificación automática entera. El interruptor por país y por ciudad
 * (la ciudad manda sobre su país), el tope del día, qué más hace sola (fotos del vehículo, pedir la
 * foto mala, avisos de vencimiento, recordatorios) y cómo está leyendo la IA hoy.
 */
const T = {
  es: {
    titulo: 'Verificación automática',
    detalle:
      'Aprueba sola al conductor que está claro: la cédula se lee bien, la cara es la del documento, no hay otra cuenta con la misma cédula ni la misma cara, y la licencia y el seguro están vigentes. Todo lo dudoso, y todo lo que la IA no leyó, va al equipo. Nunca aprueba a alguien bloqueado o con un regalo en revisión. Corre al llegar cada foto y cada hora.',
    encendido: 'Encendida',
    topeHora: 'Máximo de aprobaciones por hora',
    topeDia: 'Máximo de aprobaciones al día',
    muestraDia: 'Tamaño de la muestra del día',
    donde: 'Dónde está encendida',
    dondeAyuda:
      'Un país sin marcar está apagado. Una ciudad puede ir distinta a su país: «Como su país» la deja seguirlo.',
    comoPais: 'Como su país',
    si: 'Encendida',
    no: 'Apagada',
    ciudades: (n: number) => `Ciudades (${n})`,
    queHace: 'Qué más hace sola',
    vehiculo: 'Aprobar las fotos del vehículo que están claras',
    pedirFotos:
      'Pedir otra foto una sola vez si el error es claro. Si hay dudas, decide el equipo.',
    avisosVencimiento: 'Avisar 30 y 7 días antes de que venzan la licencia y el seguro',
    recordatorios:
      'Recordar sus fotos a quien empezó y no envió nada (al día siguiente y a los 3 días)',
    ia: 'Lectura de fotos hoy',
    iaEstado: {
      ok: 'Leyendo bien.',
      tope: 'Llegó a su tope de gasto de hoy: lo nuevo va al equipo hasta mañana.',
      atrasado: 'Está fallando: lo que no se pudo leer va al equipo. Nada se aprueba sin lectura.',
      error: 'Con problemas: todo va al equipo hasta que vuelva.',
    },
    guardar: 'Guardar',
    guardado: (n: number, p: number) =>
      n || p
        ? `Guardado. Aprobó ${n} que estaban claros${p ? ` y pidió ${p} ${p === 1 ? 'foto' : 'fotos'} de nuevo` : ''}.`
        : 'Guardado.',
    ultimaHora: 'Última hora',
    dia: 'Últimas 24 horas',
    pedidas: 'Fotos pedidas de nuevo',
    muestra: 'Muestra del día para revisar',
    muestraAyuda:
      'Mira estas fichas: si alguna no debió pasar, quita su aprobación en su ficha y apaga la verificación automática.',
    sinMuestra: 'Todavía no aprobó a nadie en las últimas 24 horas.',
    verFicha: 'Ver ficha',
    error: 'No se pudo cargar la verificación automática.',
  },
  en: {
    titulo: 'Automatic verification',
    detalle:
      'It approves, on its own, the driver who is clear: the ID reads well, the face matches the ID, no other account has the same ID number or the same face, and the license and insurance are valid. Anything doubtful, and anything the AI didn’t read, goes to the team. It never approves someone blocked or with a gift under review. It runs as each photo arrives and every hour.',
    encendido: 'On',
    topeHora: 'Maximum approvals per hour',
    topeDia: 'Maximum approvals per day',
    muestraDia: 'Size of the daily sample',
    donde: 'Where it is on',
    dondeAyuda:
      'An unchecked country is off. A city can differ from its country: “Same as its country” makes it follow.',
    comoPais: 'Same as its country',
    si: 'On',
    no: 'Off',
    ciudades: (n: number) => `Cities (${n})`,
    queHace: 'What else it does on its own',
    vehiculo: 'Approve vehicle photos that are clear',
    pedirFotos: 'Request a replacement once for clear errors. The team reviews uncertain cases.',
    avisosVencimiento: 'Warn 30 and 7 days before the license and insurance expire',
    recordatorios:
      'Remind those who started and sent nothing about their photos (the next day and after 3 days)',
    ia: 'Photo reading today',
    iaEstado: {
      ok: 'Reading well.',
      tope: 'It reached today’s spending cap: new photos go to the team until tomorrow.',
      atrasado:
        'It is failing: what couldn’t be read goes to the team. Nothing is approved unread.',
      error: 'Having trouble: everything goes to the team until it is back.',
    },
    guardar: 'Save',
    guardado: (n: number, p: number) =>
      n || p
        ? `Saved. It approved ${n} that were clear${p ? ` and asked for ${p} ${p === 1 ? 'photo' : 'photos'} again` : ''}.`
        : 'Saved.',
    ultimaHora: 'Last hour',
    dia: 'Last 24 hours',
    pedidas: 'Photos asked again',
    muestra: 'Today’s sample to review',
    muestraAyuda:
      'Check these profiles: if any shouldn’t have passed, remove its approval in its profile and turn automatic verification off.',
    sinMuestra: 'It hasn’t approved anyone in the last 24 hours.',
    verFicha: 'See profile',
    error: 'Automatic verification couldn’t be loaded.',
  },
};

type Config = {
  activo: boolean;
  topeHora: number;
  topeDia: number;
  muestraDia: number;
  paises: Record<string, boolean>;
  zonas: Record<string, boolean>;
  vehiculo: boolean;
  pedirFotos: boolean;
  avisosVencimiento: boolean;
  recordatorios: boolean;
};
const DE_FABRICA: Config = {
  activo: false,
  topeHora: 20,
  topeDia: 100,
  muestraDia: 5,
  paises: { VE: true },
  zonas: {},
  vehiculo: true,
  pedirFotos: true,
  avisosVencimiento: true,
  recordatorios: true,
};
const EXTRAS = ['vehiculo', 'pedirFotos', 'avisosVencimiento', 'recordatorios'] as const;
type EstadoIa = 'ok' | 'tope' | 'atrasado' | 'error';
type Datos = {
  config: Config;
  zonas: { id: string; nombre: string; pais: string }[];
  ia: EstadoIa | null;
  aprobadas24h: number;
  aprobadasUltimaHora: number;
  pedidas24h: number;
  muestra: { id: string; nombre: string; aprobada: string; ciudad: string | null }[];
};

export function RobotIdentidad({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [activo, setActivo] = useState(false);
  const [topeHora, setTopeHora] = useState('20');
  const [muestraDia, setMuestraDia] = useState('5');
  const [topeDia, setTopeDia] = useState('100');
  const [paises, setPaises] = useState<Record<string, boolean>>({});
  const [zonas, setZonas] = useState<Record<string, boolean>>({});
  const [extras, setExtras] = useState<Record<(typeof EXTRAS)[number], boolean>>({
    vehiculo: true,
    pedirFotos: true,
    avisosVencimiento: true,
    recordatorios: true,
  });
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const x = await pedir<Partial<Datos>>('GET', '/datos/admin/robot-identidad');
      // Una respuesta incompleta (servidor de antes) no rompe la pantalla: valores de fábrica.
      const r: Datos = {
        config: { ...DE_FABRICA, ...x.config },
        zonas: Array.isArray(x.zonas) ? x.zonas : [],
        ia: x.ia ?? null,
        aprobadas24h: Number(x.aprobadas24h ?? 0),
        aprobadasUltimaHora: Number(x.aprobadasUltimaHora ?? 0),
        pedidas24h: Number(x.pedidas24h ?? 0),
        muestra: Array.isArray(x.muestra) ? x.muestra : [],
      };
      setD(r);
      setActivo(r.config.activo);
      setTopeHora(String(r.config.topeHora));
      setMuestraDia(String(r.config.muestraDia));
      setTopeDia(String(r.config.topeDia));
      setPaises(r.config.paises);
      setZonas(r.config.zonas);
      setExtras({
        vehiculo: r.config.vehiculo,
        pedirFotos: r.config.pedirFotos,
        avisosVencimiento: r.config.avisosVencimiento,
        recordatorios: r.config.recordatorios,
      });
      setError('');
    } catch {
      setError(t.error);
    }
  }, [t.error]);
  useEffect(() => {
    const x = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(x);
  }, [cargar]);

  async function guardar() {
    setOcupado(true);
    setAviso('');
    setError('');
    try {
      const r = await pedir<{ aprobadas: number; pedidas?: number }>(
        'PUT',
        '/datos/admin/robot-identidad',
        {
          activo,
          topeHora: Number(topeHora),
          muestraDia: Number(muestraDia),
          topeDia: Number(topeDia),
          paises,
          zonas,
          ...extras,
        },
      );
      setAviso(t.guardado(r.aprobadas, Number(r.pedidas ?? 0)));
      await cargar();
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  // Los países que se pueden marcar: los de las ciudades abiertas y los que ya tienen marca.
  const codigos = [...new Set([...(d?.zonas ?? []).map((z) => z.pais), ...Object.keys(paises)])]
    .filter(Boolean)
    .sort();
  const ponerZona = (id: string, v: string) =>
    setZonas((z) => {
      const resto = Object.fromEntries(Object.entries(z).filter(([k]) => k !== id));
      return v === '' ? resto : { ...resto, [id]: v === 'si' };
    });

  return (
    <div className="robot-identidad" data-testid="robot-identidad">
      <h2>{t.titulo}</h2>
      <p className="suave">{t.detalle}</p>
      <label className="fila-check">
        <input
          type="checkbox"
          checked={activo}
          onChange={(e) => setActivo(e.target.checked)}
          data-testid="robot-encendido"
        />{' '}
        {t.encendido}
      </label>
      <div className="fila-botones">
        <label>
          {t.topeHora}{' '}
          <input
            type="number"
            min={1}
            max={200}
            value={topeHora}
            onChange={(e) => setTopeHora(e.target.value)}
            data-testid="robot-tope"
          />
        </label>
        <label>
          {t.topeDia}{' '}
          <input
            type="number"
            min={1}
            max={1000}
            value={topeDia}
            onChange={(e) => setTopeDia(e.target.value)}
            data-testid="robot-tope-dia"
          />
        </label>
        <label>
          {t.muestraDia}{' '}
          <input
            type="number"
            min={1}
            max={50}
            value={muestraDia}
            onChange={(e) => setMuestraDia(e.target.value)}
          />
        </label>
      </div>
      <h3>{t.donde}</h3>
      <p className="pista">{t.dondeAyuda}</p>
      <ul className="robot-paises" data-testid="robot-paises">
        {codigos.map((p) => {
          const suyas = (d?.zonas ?? []).filter((z) => z.pais === p);
          return (
            <li key={p}>
              <label className="fila-check">
                <input
                  type="checkbox"
                  checked={new Map(Object.entries(paises)).get(p) === true}
                  onChange={(e) => setPaises((x) => ({ ...x, [p]: e.target.checked }))}
                  data-testid={`robot-pais-${p}`}
                />{' '}
                <strong>{nombrePais(p, idioma)}</strong>
              </label>
              {suyas.length ? (
                <details>
                  <summary>{t.ciudades(suyas.length)}</summary>
                  <ul className="robot-zonas">
                    {suyas.map((z) => (
                      <li key={z.id}>
                        <label>
                          {z.nombre}{' '}
                          <select
                            value={z.id in zonas ? (zonas[z.id] ? 'si' : 'no') : ''}
                            onChange={(e) => ponerZona(z.id, e.target.value)}
                            data-testid={`robot-zona-${z.id}`}
                          >
                            <option value="">{t.comoPais}</option>
                            <option value="si">{t.si}</option>
                            <option value="no">{t.no}</option>
                          </select>
                        </label>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
      <h3>{t.queHace}</h3>
      {EXTRAS.map((k) => (
        <label className="fila-check" key={k}>
          <input
            type="checkbox"
            // eslint-disable-next-line security/detect-object-injection -- k sale de la lista cerrada EXTRAS
            checked={extras[k]}
            onChange={(e) => setExtras((x) => ({ ...x, [k]: e.target.checked }))}
            data-testid={`robot-${k}`}
          />{' '}
          {/* eslint-disable-next-line security/detect-object-injection -- k sale de la lista cerrada EXTRAS */}
          {t[k]}
        </label>
      ))}
      <div className="fila-botones">
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void guardar()}
          data-testid="robot-guardar"
        >
          {t.guardar}
        </button>
      </div>
      {aviso ? (
        <p className="texto-exito" role="status">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {d ? (
        <>
          {d.ia ? (
            <p className={d.ia === 'ok' ? 'suave' : 'error-general'} data-testid="robot-ia">
              {t.ia}: {t.iaEstado[d.ia]}
            </p>
          ) : null}
          <p>
            {t.ultimaHora}: <strong>{d.aprobadasUltimaHora}</strong> · {t.dia}:{' '}
            <strong>{d.aprobadas24h}</strong> · {t.pedidas}: <strong>{d.pedidas24h}</strong>
          </p>
          <h3>{t.muestra}</h3>
          {d.muestra.length ? (
            <>
              <p className="pista">{t.muestraAyuda}</p>
              <ul className="robot-muestra" data-testid="robot-muestra">
                {d.muestra.map((m) => (
                  <li key={m.id}>
                    <strong>{m.nombre}</strong>
                    {m.ciudad ? ` · ${m.ciudad}` : ''} · {fechaSuper(m.aprobada, idioma)}{' '}
                    <Enlace a={`${base}/verifications/${m.id}`}>{t.verFicha}</Enlace>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="suave">{t.sinMuestra}</p>
          )}
        </>
      ) : null}
    </div>
  );
}
