import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  type AjustesProgramadas,
  type ClaveAjusteProgramadas,
  ErrorApi,
  type Idioma,
  RANGOS_PROGRAMADAS,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { usePermisos } from './permisosPanel';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. «Carreras programadas» en Configuración: el interruptor (apagado, todo como antes: la
 * reserva busca conductor 30 minutos antes) y los números de la aceptación anticipada (cuánto dura
 * la oferta, el techo de avisos por minuto, el tope por día, las faltas…). Vale en la siguiente vuelta
 * del reloj, sin publicar ni compilar, y cada cambio queda en la auditoría.
 */
type Estado = AjustesProgramadas & {
  rangos: typeof RANGOS_PROGRAMADAS;
  deFabrica: AjustesProgramadas;
  actualizadoEn: string | null;
  actualizadoPor: string | null;
  semana: { tomadas: number; cumplidas: number; faltas: number; activas: number };
};
type Valores = { encendido: boolean } & Record<ClaveAjusteProgramadas, string>;
const CLAVES = Object.keys(RANGOS_PROGRAMADAS) as ClaveAjusteProgramadas[];
const RANGOS = new Map(Object.entries(RANGOS_PROGRAMADAS)) as Map<
  ClaveAjusteProgramadas,
  { min: number; max: number; fabrica: number }
>;
/** El valor de un campo (sin indexar con una variable: lint de seguridad). */
const campo = (v: object, k: string) => String(new Map(Object.entries(v)).get(k) ?? '');
const VACIO = {
  encendido: true,
  ...Object.fromEntries(CLAVES.map((k) => [k, ''])),
} as Valores;
const desdeServidor = (e: AjustesProgramadas): Valores =>
  ({
    encendido: e.encendido,
    ...Object.fromEntries(CLAVES.map((k) => [k, campo(e, k)])),
  }) as Valores;

const T = {
  es: {
    titulo: 'Carreras programadas',
    ayuda:
      'Las carreras que el pasajero reserva con tiempo salen como oferta a los conductores de su ciudad, en tandas lentas. El primero que acepta se la queda; lo que nadie toma queda en «Carreras programadas» de Driver y, si al final nadie la toma, se despacha como siempre 30 minutos antes. Apagado, todo funciona como antes.',
    encendido: 'Ofrecer las carreras programadas por adelantado',
    campos: {
      segundosOferta: ['Segundos que dura la oferta', 'segundos'],
      avisosPorMinuto: ['Avisos por minuto, como mucho (entre todas)', 'avisos'],
      minutosCierre: ['Se puede tomar hasta antes de la hora', 'minutos'],
      topeDia: ['Carreras programadas por conductor y por día', 'carreras'],
      minutosEntre: ['Tiempo mínimo entre dos del mismo conductor', 'minutos'],
      faltasLimite: ['Faltas para perder el acceso', 'faltas'],
      diasFaltas: ['Las faltas se cuentan en los últimos', 'días'],
      horasSoltarSinFalta: ['Soltarla no es falta hasta antes de la hora', 'horas'],
      minutosSinConexion: ['Si no está conectado antes de la hora, pasa a otro', 'minutos'],
    } as Record<ClaveAjusteProgramadas, [string, string]>,
    rango: (min: number, max: number, f: number) => `De ${min} a ${max}. De fábrica: ${f}.`,
    semana: (s: Estado['semana']) =>
      `Últimos 7 días: ${s.tomadas} tomadas, ${s.cumplidas} cumplidas, ${s.faltas} faltas, ${s.activas} por hacer.`,
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado. La siguiente vuelta ya usa lo nuevo.',
    cambio: (f: string, quien: string | null) =>
      quien ? `Último cambio: ${f}, por ${quien}.` : `Último cambio: ${f}.`,
    fueraDeRango: 'Cada número tiene que ser un entero dentro de su rango.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Scheduled rides',
    ayuda:
      'Rides that a rider books ahead of time go out as an offer to the drivers in their city, in slow batches. The first one to accept keeps it; whatever nobody takes stays in Driver’s “Scheduled rides” and, if nobody takes it in the end, it is dispatched as usual 30 minutes before. Turned off, everything works as before.',
    encendido: 'Offer scheduled rides ahead of time',
    campos: {
      segundosOferta: ['Seconds the offer lasts', 'seconds'],
      avisosPorMinuto: ['Notifications per minute, at most (all together)', 'notifications'],
      minutosCierre: ['It can be taken until before the time', 'minutes'],
      topeDia: ['Scheduled rides per driver per day', 'rides'],
      minutosEntre: ['Minimum time between two for the same driver', 'minutes'],
      faltasLimite: ['Misses to lose access', 'misses'],
      diasFaltas: ['Misses are counted over the last', 'days'],
      horasSoltarSinFalta: ['Releasing it is not a miss until before the time', 'hours'],
      minutosSinConexion: ['If offline before the time, it goes to another driver', 'minutes'],
    } as Record<ClaveAjusteProgramadas, [string, string]>,
    rango: (min: number, max: number, f: number) => `From ${min} to ${max}. Default: ${f}.`,
    semana: (s: Estado['semana']) =>
      `Last 7 days: ${s.tomadas} taken, ${s.cumplidas} completed, ${s.faltas} misses, ${s.activas} upcoming.`,
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved. The next round already uses the new values.',
    cambio: (f: string, quien: string | null) =>
      quien ? `Last change: ${f}, by ${quien}.` : `Last change: ${f}.`,
    fueraDeRango: 'Each number must be a whole number within its range.',
    sinPermiso: 'Only people with settings permission can change it.',
    falla: 'Could not save it. Try again.',
  },
};

/** «2026-12-16 11:20:43» (UTC, como lo guarda la base) → fecha y hora local legible. */
function cuando(valor: string, idioma: Idioma) {
  const d = new Date(`${valor.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? valor
    : d.toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
        day: 'numeric',
        month: 'long',
        hour: 'numeric',
        minute: '2-digit',
      });
}

export function ProgramadasAjustes({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const b = useBorrador<Valores>({
    formulario: 'programadas-ajustes',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const { cargarBase, cargar: cargarGuardado, cambiar } = b;

  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/programadas-ajustes')
      .then((e) => {
        setEstado(e);
        cargarBase(desdeServidor(e));
      })
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla }),
      );
  }, [cargarBase, t.falla]);
  useEffect(cargar, [cargar]);

  const valido = (k: ClaveAjusteProgramadas) => {
    const v = campo(b.valores, k).trim();
    const r = RANGOS.get(k);
    return (
      Boolean(r) && /^\d+$/.test(v) && Number(v) >= (r?.min ?? 0) && Number(v) <= (r?.max ?? 0)
    );
  };

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (CLAVES.some((k) => !valido(k))) {
      setAviso({ ok: false, texto: t.fueraDeRango });
      return;
    }
    setEnviando(true);
    try {
      const nuevo = await pedir<AjustesProgramadas>('PUT', '/datos/admin/programadas-ajustes', {
        encendido: b.valores.encendido,
        ...Object.fromEntries(CLAVES.map((k) => [k, Number(campo(b.valores, k))])),
      });
      cargarGuardado(desdeServidor(nuevo));
      setAviso({ ok: true, texto: t.guardado });
      cargar();
    } catch (err) {
      setAviso({ ok: false, texto: err instanceof ErrorApi ? err.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      className="tarjeta-form"
      aria-labelledby="programadas-ajustes-titulo"
      data-testid="programadas-ajustes"
    >
      <h2 id="programadas-ajustes-titulo">
        {t.titulo}
        <AyudaAqui guia="scheduled-rides" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <form onSubmit={(e) => void guardar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo casilla-fila" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={b.valores.encendido}
              disabled={!puede || enviando}
              onChange={(e) => cambiar('encendido', e.target.checked)}
              data-testid="programadas-ajustes-encendido"
            />
            <span>{t.encendido}</span>
          </label>
          {CLAVES.map((k) => {
            const r = RANGOS.get(k) ?? { min: 0, max: 0, fabrica: 0 };
            const [nombre, unidad] = new Map(Object.entries(t.campos)).get(k) ?? [k, ''];
            return (
              <label className="campo" key={k}>
                <span>{nombre}</span>
                <span className="casilla-fila">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={r.min}
                    max={r.max}
                    step={1}
                    value={campo(b.valores, k)}
                    disabled={!puede || enviando}
                    aria-invalid={!valido(k)}
                    onChange={(e) => cambiar(k, e.target.value)}
                    data-testid={`programadas-ajustes-${k}`}
                    style={{ maxWidth: 110 }}
                  />{' '}
                  {unidad}
                </span>
                <span className="suave">{t.rango(r.min, r.max, r.fabrica)}</span>
              </label>
            );
          })}
          <p className="suave" data-testid="programadas-ajustes-semana">
            {t.semana(estado.semana)}
          </p>
          {puede ? (
            <button
              type="submit"
              className="boton"
              disabled={enviando}
              data-testid="programadas-ajustes-guardar"
            >
              {enviando ? t.guardando : t.guardar}
            </button>
          ) : (
            <p className="suave">{t.sinPermiso}</p>
          )}
          {estado.actualizadoEn ? (
            <p className="suave">
              {t.cambio(cuando(estado.actualizadoEn, idioma), estado.actualizadoPor)}
            </p>
          ) : null}
        </form>
      ) : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}
