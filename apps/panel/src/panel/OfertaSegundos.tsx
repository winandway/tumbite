import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  type AjusteSegundosOferta,
  ErrorApi,
  type Idioma,
  SERVICIOS_VIAJE,
  almacenNavegador,
  enIdioma,
  nombreServicioMonitoreo,
  servicioDeOperacion,
  useBorrador,
} from '@tumbite/compartido';
import { pedir } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { MenuTresPuntos } from './MenuTresPuntos';
import { usePermisos } from './permisosPanel';

/**
 * C-OFERTA-SEGUNDOS-PANEL (16 dic 2026, Richard por Gerencia) — todos los países. «Segundos para
 * aceptar un viaje» en Configuración: cuánto tiempo tiene el conductor para aceptar un viaje o un
 * envío antes de que pase al siguiente. Un valor general y, si hace falta, uno por servicio o por
 * servicio y país (de 15 a 60). Vale en la siguiente oferta, sin publicar ni compilar, y cada cambio
 * queda en la auditoría con quién y cuándo. La Comida va aparte (45 s).
 */
type Estado = {
  general: number;
  ajustes: AjusteSegundosOferta[];
  min: number;
  max: number;
  deFabrica: number;
  actualizadoEn: string | null;
  actualizadoPor: string | null;
  paises: string[];
};
/** Lo que se escribe en las casillas (texto, para poder borrar y volver a escribir). */
type Fila = { servicio: AjusteSegundosOferta['servicio']; pais: string; segundos: string };
/** Lo que se escribe, con su borrador (reglas-formularios: nada se pierde al salir). */
type Valores = { general: string; filas: Fila[] };
const VACIO: Valores = { general: '', filas: [] };

const desdeServidor = (e: { general: number; ajustes: AjusteSegundosOferta[] }): Valores => ({
  general: String(e.general),
  filas: e.ajustes.map((a) => ({
    servicio: a.servicio,
    pais: a.pais ?? '',
    segundos: String(a.segundos),
  })),
});

const T = {
  es: {
    titulo: 'Segundos para aceptar un viaje',
    ayuda:
      'Cuánto tiempo tiene el conductor para aceptar un viaje o un envío antes de que pase al siguiente conductor. Vale para todos los países y servicios, y puedes poner otro tiempo a un servicio o a un servicio en un país. La siguiente oferta ya usa lo que guardes, sin publicar nada. La Comida va aparte, con 45 segundos, y no cambia aquí.',
    general: 'Para todos los viajes y envíos',
    segundos: 'segundos',
    columnaSegundos: 'Segundos',
    fabrica: (n: number) => `De fábrica: ${n} segundos.`,
    rango: (min: number, max: number) => `De ${min} a ${max} segundos.`,
    ajustes: 'Tiempos propios por servicio o país',
    sinAjustes: 'Ningún servicio tiene un tiempo propio: todos usan el general.',
    servicio: 'Servicio',
    pais: 'País',
    todos: 'Todos los países',
    agregar: 'Agregar un tiempo propio',
    masOpciones: (s: string) => `Más opciones de ${s}`,
    quitar: 'Quitar este tiempo propio',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado. La siguiente oferta ya dura lo nuevo.',
    cambio: (f: string, quien: string | null) =>
      quien ? `Último cambio: ${f}, por ${quien}.` : `Último cambio: ${f}.`,
    fueraDeRango: (min: number, max: number) =>
      `Cada tiempo tiene que ser un número entero de ${min} a ${max} segundos.`,
    repetido: 'Hay dos tiempos propios para el mismo servicio y país. Deja uno solo.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Seconds to accept a ride',
    ayuda:
      'How long a driver has to accept a ride or a delivery before it moves on to the next driver. It applies to every country and service, and you can set a different time for one service, or for one service in one country. The next offer already uses what you save, with no release. Food has its own 45 seconds and does not change here.',
    general: 'For all rides and deliveries',
    segundos: 'seconds',
    columnaSegundos: 'Seconds',
    fabrica: (n: number) => `Default: ${n} seconds.`,
    rango: (min: number, max: number) => `From ${min} to ${max} seconds.`,
    ajustes: 'Custom times by service or country',
    sinAjustes: 'No service has a custom time: all of them use the general one.',
    servicio: 'Service',
    pais: 'Country',
    todos: 'All countries',
    agregar: 'Add a custom time',
    masOpciones: (s: string) => `More options for ${s}`,
    quitar: 'Remove this custom time',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved. The next offer already lasts the new time.',
    cambio: (f: string, quien: string | null) =>
      quien ? `Last change: ${f}, by ${quien}.` : `Last change: ${f}.`,
    fueraDeRango: (min: number, max: number) =>
      `Each time must be a whole number from ${min} to ${max} seconds.`,
    repetido: 'There are two custom times for the same service and country. Keep only one.',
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

/** El nombre del servicio como lo ve el equipo («Viajes en moto», «Envíos»…). */
function nombreServicio(s: string, idioma: Idioma) {
  const m = servicioDeOperacion(s);
  return m ? nombreServicioMonitoreo(m, idioma === 'en' ? 'en' : 'es') : s;
}

/** El nombre del país en el idioma del panel («Venezuela», «United States»). */
function nombrePais(codigo: string, idioma: Idioma) {
  try {
    return (
      new Intl.DisplayNames([idioma === 'en' ? 'en' : 'es'], { type: 'region' }).of(codigo) ??
      codigo
    );
  } catch {
    return codigo;
  }
}

export function OfertaSegundos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const b = useBorrador<Valores>({
    formulario: 'oferta-segundos',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const { cargarBase, cargar: cargarGuardado, cambiar } = b;
  const { general, filas } = b.valores;
  const setGeneral = (v: string) => cambiar('general', v);
  const setFilas = (f: (x: Fila[]) => Fila[]) => cambiar('filas', f(b.valores.filas));

  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/oferta-segundos')
      .then((e) => {
        setEstado(e);
        cargarBase(desdeServidor(e));
      })
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla }),
      );
  }, [cargarBase, t.falla]);
  useEffect(cargar, [cargar]);

  const min = estado?.min ?? 15;
  const max = estado?.max ?? 60;
  const valido = (v: string) => /^\d+$/.test(v.trim()) && Number(v) >= min && Number(v) <= max;
  const cambiarFila = (i: number, cambio: Partial<Fila>) =>
    setFilas((f) => f.map((x, j) => (j === i ? { ...x, ...cambio } : x)));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (!valido(general) || filas.some((f) => !valido(f.segundos))) {
      setAviso({ ok: false, texto: t.fueraDeRango(min, max) });
      return;
    }
    const claves = filas.map((f) => `${f.pais}:${f.servicio}`);
    if (new Set(claves).size !== claves.length) {
      setAviso({ ok: false, texto: t.repetido });
      return;
    }
    setEnviando(true);
    try {
      const nuevo = await pedir<{ general: number; ajustes: AjusteSegundosOferta[] }>(
        'PUT',
        '/datos/admin/oferta-segundos',
        {
          general: Number(general),
          ajustes: filas.map((f) => ({
            servicio: f.servicio,
            pais: f.pais || null,
            segundos: Number(f.segundos),
          })),
        },
      );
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
      aria-labelledby="oferta-segundos-titulo"
      data-testid="oferta-segundos"
    >
      <h2 id="oferta-segundos-titulo">
        {t.titulo}
        <AyudaAqui guia="ride-offer-seconds" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <form onSubmit={(e) => void guardar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo">
            <span>{t.general}</span>
            <span className="casilla-fila">
              <input
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                step={1}
                value={general}
                disabled={!puede || enviando}
                aria-invalid={!valido(general)}
                onChange={(e) => setGeneral(e.target.value)}
                data-testid="oferta-segundos-general"
                style={{ maxWidth: 110 }}
              />{' '}
              {t.segundos}
            </span>
          </label>
          <p className="suave">
            {t.rango(min, max)} {t.fabrica(estado.deFabrica)}
          </p>

          <h3>{t.ajustes}</h3>
          {filas.length ? null : <p className="suave">{t.sinAjustes}</p>}
          {filas.map((f, i) => {
            const nombre = `${nombreServicio(f.servicio, idioma)} · ${f.pais ? nombrePais(f.pais, idioma) : t.todos}`;
            return (
              <div
                className="casilla-fila"
                key={i}
                data-testid={`oferta-segundos-ajuste-${i}`}
                style={{ gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 8 }}
              >
                <label className="campo">
                  <span>{t.servicio}</span>
                  <select
                    aria-label={t.servicio}
                    value={f.servicio}
                    disabled={!puede || enviando}
                    onChange={(e) =>
                      cambiarFila(i, { servicio: e.target.value as Fila['servicio'] })
                    }
                  >
                    {SERVICIOS_VIAJE.map((s) => (
                      <option key={s} value={s}>
                        {nombreServicio(s, idioma)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="campo">
                  <span>{t.pais}</span>
                  <select
                    aria-label={t.pais}
                    value={f.pais}
                    disabled={!puede || enviando}
                    onChange={(e) => cambiarFila(i, { pais: e.target.value })}
                  >
                    <option value="">{t.todos}</option>
                    {estado.paises.map((p) => (
                      <option key={p} value={p}>
                        {nombrePais(p, idioma)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="campo">
                  <span>{t.columnaSegundos}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={max}
                    step={1}
                    value={f.segundos}
                    disabled={!puede || enviando}
                    aria-invalid={!valido(f.segundos)}
                    onChange={(e) => cambiarFila(i, { segundos: e.target.value })}
                    style={{ maxWidth: 110 }}
                  />
                </label>
                {puede ? (
                  <MenuTresPuntos
                    etiqueta={t.masOpciones(nombre)}
                    opciones={[
                      {
                        texto: t.quitar,
                        peligro: true,
                        alTocar: () => setFilas((x) => x.filter((_, j) => j !== i)),
                      },
                    ]}
                  />
                ) : null}
              </div>
            );
          })}
          {puede ? (
            <p>
              <button
                type="button"
                className="boton secundario"
                disabled={enviando}
                onClick={() =>
                  setFilas((x) => [
                    ...x,
                    { servicio: 'moto', pais: '', segundos: String(estado.general) },
                  ])
                }
                data-testid="oferta-segundos-agregar"
              >
                {t.agregar}
              </button>
            </p>
          ) : null}
          {puede ? (
            <button
              type="submit"
              className="boton"
              disabled={enviando}
              data-testid="oferta-segundos-guardar"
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
