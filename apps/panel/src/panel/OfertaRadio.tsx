import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  type AjusteRadioOferta,
  ErrorApi,
  type Idioma,
  type ReglaRadioOferta,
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
 * C-RADIO-OFERTA-PRECIO (17 dic 2026, Richard por Gerencia) — todos los países. «Distancia máxima
 * hasta la recogida» en Configuración: hasta qué distancia se le ofrece un viaje a un conductor, según
 * el largo del viaje (de él sale su precio) y el servicio. Cuatro números por servicio, o por servicio
 * y país. Vale en la siguiente oferta, sin publicar ni compilar; cada cambio queda en la auditoría.
 */
type Servicio = AjusteRadioOferta['servicio'];
type Estado = {
  ajustes: AjusteRadioOferta[];
  deFabrica: Record<Servicio, ReglaRadioOferta>;
  techoMaximo: number;
  actualizadoEn: string | null;
  actualizadoPor: string | null;
  paises: string[];
};
const CAMPOS = ['inicialKm', 'porMinutoKm', 'kmPorKmViaje', 'techoKm'] as const;
type Campo = (typeof CAMPOS)[number];
/** Lo que se escribe en las casillas (texto, para poder borrar y volver a escribir). */
type Fila = { servicio: Servicio; pais: string } & Record<Campo, string>;
/** Lo que se escribe, con su borrador (reglas-formularios: nada se pierde al salir). */
type Valores = { filas: Fila[] };
const VACIO: Valores = { filas: [] };

const aFila = (a: { servicio: Servicio; pais: string | null } & ReglaRadioOferta): Fila => ({
  servicio: a.servicio,
  pais: a.pais ?? '',
  inicialKm: String(a.inicialKm),
  porMinutoKm: String(a.porMinutoKm),
  kmPorKmViaje: String(a.kmPorKmViaje),
  techoKm: String(a.techoKm),
});
const desdeServidor = (e: { ajustes: AjusteRadioOferta[] }): Valores => ({
  filas: e.ajustes.map(aFila),
});

/** Los rangos de cada casilla (los mismos del servidor). */
const RANGO = new Map<Campo, [number, number]>([
  ['inicialKm', [0.5, 15]],
  ['porMinutoKm', [0, 10]],
  ['kmPorKmViaje', [0, 5]],
  ['techoKm', [1, 30]],
]);

/** Lo de fábrica de un servicio, tal como lo manda el servidor. */
function fabricaDe(e: Estado, s: Servicio): ReglaRadioOferta {
  return new Map(Object.entries(e.deFabrica)).get(s) ?? e.deFabrica.carro;
}

/** El cambio de UNA casilla de la fila. */
function conValor(c: Campo, v: string): Partial<Fila> {
  switch (c) {
    case 'inicialKm':
      return { inicialKm: v };
    case 'porMinutoKm':
      return { porMinutoKm: v };
    case 'kmPorKmViaje':
      return { kmPorKmViaje: v };
    case 'techoKm':
      return { techoKm: v };
  }
}

/** Lo escrito en una casilla de la fila. */
function leer(f: Fila, c: Campo): string {
  switch (c) {
    case 'inicialKm':
      return f.inicialKm;
    case 'porMinutoKm':
      return f.porMinutoKm;
    case 'kmPorKmViaje':
      return f.kmPorKmViaje;
    case 'techoKm':
      return f.techoKm;
  }
}

const T = {
  es: {
    titulo: 'Distancia máxima hasta la recogida',
    ayuda:
      'Hasta qué distancia de la recogida se le ofrece un viaje a un conductor. Un viaje corto y barato solo va a conductores cercanos; uno largo puede ir más lejos. La búsqueda empieza cerca y se abre cada minuto, sin pasar del tope del viaje. Si nadie cerca lo toma, no se le ofrece a nadie más lejos: el pasajero ve que no hay conductores cerca y no se le cobra nada. La siguiente oferta ya usa lo que guardes, sin publicar nada.',
    fabricaTitulo: 'Lo de fábrica',
    fabrica: (r: ReglaRadioOferta) =>
      `empieza en ${km(r.inicialKm)} y se abre ${km(r.porMinutoKm)} por minuto; su tope es ${km(r.kmPorKmViaje)} de recogida por cada km de viaje, nunca más de ${km(r.techoKm)}.`,
    ajustes: 'Distancias propias por servicio o país',
    sinAjustes: 'Ningún servicio tiene distancias propias: todos usan las de fábrica.',
    servicio: 'Servicio',
    pais: 'País',
    todos: 'Todos los países',
    campo: {
      inicialKm: 'Empieza en (km)',
      porMinutoKm: 'Por minuto (km)',
      kmPorKmViaje: 'Por km de viaje',
      techoKm: 'Nunca más de (km)',
    },
    agregar: 'Agregar distancias propias',
    masOpciones: (s: string) => `Más opciones de ${s}`,
    quitar: 'Quitar estas distancias propias',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado. La siguiente oferta ya usa las distancias nuevas.',
    cambio: (f: string, quien: string | null) =>
      quien ? `Último cambio: ${f}, por ${quien}.` : `Último cambio: ${f}.`,
    fueraDeRango:
      'Revisa los números: «Empieza en» de 0,5 a 15 km, «Por minuto» de 0 a 10, «Por km de viaje» de 0 a 5 y «Nunca más de» de 1 a 30, con un decimal como mucho.',
    inicialMayor: '«Empieza en» no puede ser mayor que «Nunca más de».',
    repetido: 'Hay dos filas para el mismo servicio y país. Deja una sola.',
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    falla: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'Maximum distance to pickup',
    ayuda:
      'How far from the pickup a ride is offered to a driver. A short, low-fare ride only goes to nearby drivers; a long one can go farther. The search starts close and widens every minute, never past the ride’s limit. If no one nearby takes it, it is not offered to anyone farther away: the rider sees that there are no drivers nearby and is not charged. The next offer already uses what you save, with no release.',
    fabricaTitulo: 'Defaults',
    fabrica: (r: ReglaRadioOferta) =>
      `starts at ${km(r.inicialKm)} and widens ${km(r.porMinutoKm)} per minute; its limit is ${km(r.kmPorKmViaje)} of pickup per km of ride, never more than ${km(r.techoKm)}.`,
    ajustes: 'Custom distances by service or country',
    sinAjustes: 'No service has custom distances: all of them use the defaults.',
    servicio: 'Service',
    pais: 'Country',
    todos: 'All countries',
    campo: {
      inicialKm: 'Starts at (km)',
      porMinutoKm: 'Per minute (km)',
      kmPorKmViaje: 'Per ride km',
      techoKm: 'Never over (km)',
    },
    agregar: 'Add custom distances',
    masOpciones: (s: string) => `More options for ${s}`,
    quitar: 'Remove these custom distances',
    guardar: 'Save',
    guardando: 'Saving…',
    guardado: 'Saved. The next offer already uses the new distances.',
    cambio: (f: string, quien: string | null) =>
      quien ? `Last change: ${f}, by ${quien}.` : `Last change: ${f}.`,
    fueraDeRango:
      'Check the numbers: “Starts at” from 0.5 to 15 km, “Per minute” from 0 to 10, “Per ride km” from 0 to 5 and “Never over” from 1 to 30, with at most one decimal.',
    inicialMayor: '“Starts at” cannot be greater than “Never over.”',
    repetido: 'There are two rows for the same service and country. Keep only one.',
    sinPermiso: 'Only people with settings permission can change it.',
    falla: 'Could not save it. Try again.',
  },
};

/** «3 km» o «1,5 km» (el número tal cual, con un decimal como mucho). */
function km(n: number) {
  return `${String(n)} km`;
}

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

/** Acepta coma o punto; un decimal como mucho, dentro de su rango. */
function numero(v: string): number | null {
  const t = v.trim().replace(',', '.');
  if (!/^\d+(\.\d)?$/.test(t)) return null;
  return Number(t);
}
function valido(campo: Campo, v: string) {
  const n = numero(v);
  const [min, max] = RANGO.get(campo) ?? [0, 0];
  return n != null && n >= min && n <= max;
}

export function OfertaRadio({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const b = useBorrador<Valores>({
    formulario: 'oferta-radio',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const { cargarBase, cargar: cargarGuardado, cambiar } = b;
  const { filas } = b.valores;
  const setFilas = (f: (x: Fila[]) => Fila[]) => cambiar('filas', f(b.valores.filas));

  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/oferta-radio')
      .then((e) => {
        setEstado(e);
        cargarBase(desdeServidor(e));
      })
      .catch((e: unknown) =>
        setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla }),
      );
  }, [cargarBase, t.falla]);
  useEffect(cargar, [cargar]);

  const cambiarFila = (i: number, cambio: Partial<Fila>) =>
    setFilas((f) => f.map((x, j) => (j === i ? { ...x, ...cambio } : x)));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (filas.some((f) => CAMPOS.some((c) => !valido(c, leer(f, c))))) {
      setAviso({ ok: false, texto: t.fueraDeRango });
      return;
    }
    if (filas.some((f) => Number(numero(f.inicialKm)) > Number(numero(f.techoKm)))) {
      setAviso({ ok: false, texto: t.inicialMayor });
      return;
    }
    const claves = filas.map((f) => `${f.pais}:${f.servicio}`);
    if (new Set(claves).size !== claves.length) {
      setAviso({ ok: false, texto: t.repetido });
      return;
    }
    setEnviando(true);
    try {
      const nuevo = await pedir<{ ajustes: AjusteRadioOferta[] }>(
        'PUT',
        '/datos/admin/oferta-radio',
        {
          ajustes: filas.map((f) => ({
            servicio: f.servicio,
            pais: f.pais || null,
            inicialKm: Number(numero(f.inicialKm)),
            porMinutoKm: Number(numero(f.porMinutoKm)),
            kmPorKmViaje: Number(numero(f.kmPorKmViaje)),
            techoKm: Number(numero(f.techoKm)),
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
      aria-labelledby="oferta-radio-titulo"
      data-testid="oferta-radio"
    >
      <h2 id="oferta-radio-titulo">
        {t.titulo}
        <AyudaAqui guia="ride-offer-radius" idioma={idioma} />
      </h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <form onSubmit={(e) => void guardar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <h3>{t.fabricaTitulo}</h3>
          <ul className="suave" data-testid="oferta-radio-fabrica">
            {SERVICIOS_VIAJE.map((s) => (
              <li key={s}>
                <strong>{nombreServicio(s, idioma)}</strong>: {t.fabrica(fabricaDe(estado, s))}
              </li>
            ))}
          </ul>

          <h3>{t.ajustes}</h3>
          {filas.length ? null : <p className="suave">{t.sinAjustes}</p>}
          {filas.map((f, i) => {
            const nombre = `${nombreServicio(f.servicio, idioma)} · ${f.pais ? nombrePais(f.pais, idioma) : t.todos}`;
            return (
              <div
                key={i}
                data-testid={`oferta-radio-ajuste-${i}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'minmax(140px, 1.4fr) minmax(130px, 1.3fr) repeat(4, minmax(86px, 1fr)) 40px',
                  gap: 8,
                  alignItems: 'end',
                  marginBottom: 8,
                }}
              >
                <label className="campo">
                  <span>{t.servicio}</span>
                  <select
                    aria-label={t.servicio}
                    value={f.servicio}
                    disabled={!puede || enviando}
                    onChange={(e) => cambiarFila(i, { servicio: e.target.value as Servicio })}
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
                {CAMPOS.map((c) => (
                  <label className="campo" key={c}>
                    <span>{new Map(Object.entries(t.campo)).get(c)}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={leer(f, c)}
                      disabled={!puede || enviando}
                      aria-invalid={!valido(c, leer(f, c))}
                      onChange={(e) => cambiarFila(i, conValor(c, e.target.value))}
                      data-testid={`oferta-radio-${c}-${i}`}
                      style={{ width: '100%' }}
                    />
                  </label>
                ))}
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
                    aFila({ servicio: 'moto', pais: null, ...estado.deFabrica.moto }),
                  ])
                }
                data-testid="oferta-radio-agregar"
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
              data-testid="oferta-radio-guardar"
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
