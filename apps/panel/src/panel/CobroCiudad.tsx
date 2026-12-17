import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  SERVICIOS_VIAJE,
  type ServicioViaje,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { api } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';

/**
 * C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026, orden de Richard) — todos los países; hoy
 * se usa en Moto de El Vigía. «Cómo cobra la ciudad», por ciudad y servicio, al instante y sin
 * publicar código:
 * - «Cobrar la hoja tal cual»: la ruta fija manda sola, sin comparar con el precio por distancia.
 * - «El grupo que es la ciudad»: sus rutas son las carreras cortas dentro del casco; un lugar con su
 *   propia ruta (La Blanca) ya no cae en ellas aunque quede dentro del círculo del casco.
 * - La madrugada (por defecto de 0 a 5, el estándar del mercado): cada ruta cobra su precio de
 *   madrugada; sin él, el recargo de madrugada de la ciudad; sin ninguno, la noche de siempre.
 */
const T = {
  es: {
    titulo: 'Cómo cobra la ciudad',
    intro:
      'Se aplica al instante en las cotizaciones nuevas de esa ciudad y ese servicio. No hace falta publicar nada.',
    ciudad: 'Ciudad',
    servicio: 'Servicio',
    elegir: 'Elige una ciudad para ver cómo cobra.',
    ilegible: 'No se pudo leer cómo cobra esta ciudad.',
    exacto: 'Cobrar la hoja tal cual (el precio de la ruta, sin compararlo con el de distancia)',
    exactoCiudad: 'Toda la ciudad ya cobra la hoja tal cual, en todos sus servicios.',
    nucleo: 'Grupo de rutas que es la ciudad (las carreras cortas dentro del casco)',
    nucleoNinguno: 'Ninguno',
    nucleoAyuda:
      'Un lugar con su propia ruta (por ejemplo La Blanca) ya no se cobra como carrera corta aunque quede cerca del casco.',
    noche: (pb: number, desde: number, hasta: number) =>
      `La noche de esta ciudad: ${pb / 100} % más, de ${desde} a ${hasta}. Se cambia en la tarifa de la ciudad.`,
    sinNoche: 'Esta ciudad no cobra tarifa nocturna.',
    madrugada: 'Cobrar la madrugada aparte',
    madrugadaAyuda:
      'De madrugada cada ruta cobra su «precio de madrugada» (se pone al editar la ruta). Si la ruta no lo tiene, cobra el recargo de abajo; si tampoco, la noche de siempre.',
    recargo:
      'Recargo de madrugada de la ciudad, en % (vacío = solo el precio de madrugada de cada ruta)',
    desde: 'Empieza a las (0 a 23)',
    hasta: 'Termina a las (0 a 23)',
    guardar: 'Guardar cómo cobra',
    guardado: 'Guardado. Las cotizaciones nuevas ya cobran así.',
    recargoMal: 'El recargo de madrugada va de 0 a 200 %.',
    horasMal: 'Las horas van de 0 a 23, sin decimales, y no pueden ser iguales.',
    moto: 'Moto',
    carro: 'Carro',
    envios: 'Envíos',
    motocarga: 'Motocarga',
    motocarro: 'Motocarro',
    carga: 'Carga y mudanzas',
  },
  en: {
    titulo: 'How the city charges',
    intro:
      'It applies right away to new quotes in that city and service. Nothing needs to be published.',
    ciudad: 'City',
    servicio: 'Service',
    elegir: 'Choose a city to see how it charges.',
    ilegible: 'We couldn’t read how this city charges.',
    exacto: 'Charge the price list as is (the route price, not compared with the distance price)',
    exactoCiudad: 'The whole city already charges the price list as is, in every service.',
    nucleo: 'Route group that is the city itself (short rides inside downtown)',
    nucleoNinguno: 'None',
    nucleoAyuda:
      'A place with its own route is no longer charged as a short ride, even if it sits close to downtown.',
    noche: (pb: number, desde: number, hasta: number) =>
      `This city’s night rate: ${pb / 100}% more, from ${desde} to ${hasta}. Change it in the city’s pricing.`,
    sinNoche: 'This city has no night rate.',
    madrugada: 'Charge late night separately',
    madrugadaAyuda:
      'Late at night each route charges its “late-night price” (set it when editing the route). If the route has none, it charges the surcharge below; if there is none either, the usual night rate.',
    recargo: 'City late-night surcharge, in % (empty = only each route’s late-night price)',
    desde: 'Starts at (0 to 23)',
    hasta: 'Ends at (0 to 23)',
    guardar: 'Save how it charges',
    guardado: 'Saved. New quotes charge this way now.',
    recargoMal: 'The late-night surcharge goes from 0 to 200%.',
    horasMal: 'Hours go from 0 to 23, whole numbers, and can’t be the same.',
    moto: 'Moto',
    carro: 'Car',
    envios: 'Delivery',
    motocarga: 'Cargo trike',
    motocarro: 'Covered trike',
    carga: 'Freight and moving',
  },
};

export type Cobro = {
  zona: string;
  servicio: string;
  exacto: boolean;
  exactoCiudad: boolean;
  grupoNucleo: string | null;
  grupos: string[];
  madrugada: { recargoPb: number | null; desdeH: number; hastaH: number } | null;
  noche: { recargoPb: number | null; desdeH: number; hastaH: number } | null;
};

/** Lo escrito, con la ciudad y el servicio a los que pertenece (`clave`). */
type Formulario = {
  clave: string;
  exacto: boolean;
  nucleo: string;
  conMadrugada: boolean;
  recargo: string;
  desde: string;
  hasta: string;
};

const VACIO: Formulario = {
  clave: '',
  exacto: false,
  nucleo: '',
  conMadrugada: false,
  recargo: '',
  desde: '0',
  hasta: '5',
};

const deCobro = (c: Cobro): Formulario => ({
  clave: `${c.zona}|${c.servicio}`,
  exacto: c.exacto,
  nucleo: c.grupoNucleo ?? '',
  conMadrugada: c.madrugada != null,
  recargo: c.madrugada?.recargoPb == null ? '' : String(c.madrugada.recargoPb / 100),
  desde: String(c.madrugada?.desdeH ?? 0),
  hasta: String(c.madrugada?.hastaH ?? 5),
});

const hora = (x: string) => (/^\d{1,2}$/.test(x.trim()) ? Number(x) : Number.NaN);

export function CobroCiudad({
  idioma,
  zonas,
}: {
  idioma: Idioma;
  zonas: { id: string; nombre: string }[];
}) {
  const t = enIdioma(T, idioma);
  const [zona, setZona] = useState('');
  const [servicio, setServicio] = useState<string>('moto');
  // Lo leído se guarda con su ciudad y servicio: al cambiar de ciudad no se ve el de la anterior.
  const [leido, setLeido] = useState<{ clave: string; cobro: Cobro } | null>(null);
  const [falla, setFalla] = useState('');
  const [aviso, setAviso] = useState('');
  // C-BORRADOR-TODOS: lo escrito no se pierde; vale solo para la ciudad y el servicio donde se escribió.
  const b = useBorrador({ formulario: 'cobro-ciudad', inicial: VACIO, almacen: almacenNavegador });
  const { cargar, cargarBase } = b;
  const clave = `${zona}|${servicio}`;
  const cobro = leido?.clave === clave ? leido.cobro : null;
  const f = cobro && b.valores.clave === clave ? b.valores : null;
  const poner = useCallback(
    (c: Cobro, guardado = false) => {
      const v = deCobro(c);
      setLeido({ clave: v.clave, cobro: c });
      // Al leer: un borrador de esta misma ciudad se conserva (con su aviso). Al guardar: manda lo guardado.
      if (guardado) cargar(v);
      else cargarBase(v);
    },
    [cargar, cargarBase],
  );
  // Un borrador de otra ciudad o servicio no se mezcla: vale lo guardado de la que está elegida.
  const otraClave = cobro != null && b.valores.clave !== clave;
  useEffect(() => {
    if (otraClave && cobro) cargar(deCobro(cobro));
  }, [otraClave, cobro, cargar]);

  useEffect(() => {
    if (!zona) return;
    api
      .pedir<{ cobro?: Cobro }>(
        'GET',
        `/datos/admin/viajes/cobro-ciudad?zona=${encodeURIComponent(zona)}&servicio=${servicio}`,
      )
      .then((r) => {
        if (!r?.cobro || !Array.isArray(r.cobro.grupos)) return setFalla(t.ilegible);
        poner(r.cobro);
      })
      .catch((x: unknown) => setFalla(x instanceof ErrorApi ? x.message : String(x)));
  }, [zona, servicio, t.ilegible, poner]);

  const cambiar = <K extends keyof Formulario>(k: K, v: Formulario[K]) => {
    setAviso('');
    b.cambiar(k, v);
  };

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!f || !cobro) return;
    setFalla('');
    setAviso('');
    let madrugada: { recargoPb: number | null; desdeH: number; hastaH: number } | null = null;
    if (f.conMadrugada) {
      const texto = f.recargo.trim().replace(',', '.');
      const pct = texto ? Number(texto) : null;
      if (pct != null && !(Number.isFinite(pct) && pct >= 0 && pct <= 200))
        return setFalla(t.recargoMal);
      const desdeH = hora(f.desde);
      const hastaH = hora(f.hasta);
      if (!(desdeH >= 0 && desdeH <= 23 && hastaH >= 0 && hastaH <= 23) || desdeH === hastaH)
        return setFalla(t.horasMal);
      madrugada = { recargoPb: pct == null ? null : Math.round(pct * 100), desdeH, hastaH };
    }
    try {
      const r = await api.pedir<{ cobro: Cobro }>('PUT', '/datos/admin/viajes/cobro-ciudad', {
        zona: cobro.zona,
        servicio: cobro.servicio,
        exacto: f.exacto,
        grupoNucleo: f.nucleo || null,
        madrugada,
      });
      if (r?.cobro) poner(r.cobro, true);
      setAviso(t.guardado);
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  const nombreServicio = (s: ServicioViaje) =>
    s === 'carro'
      ? t.carro
      : s === 'envios'
        ? t.envios
        : s === 'carga'
          ? t.carga
          : s === 'motocarga'
            ? t.motocarga
            : s === 'motocarro'
              ? t.motocarro
              : t.moto;

  return (
    <section className="tarjeta-form" data-testid="cobro-ciudad">
      <h2>{t.titulo}</h2>
      <p>{t.intro}</p>
      <div className="flex-form" style={{ gap: 8 }}>
        <SelectorCiudad
          zonas={zonasConPais(zonas)}
          valor={zona || null}
          alCambiar={(id) => {
            setAviso('');
            setFalla('');
            setZona(id ?? '');
          }}
          idioma={idioma}
          pantalla="cobro-ciudad"
        />
        <label className="campo">
          <span>{t.servicio}</span>
          <select
            data-testid="cobro-ciudad-servicio"
            value={servicio}
            onChange={(e) => {
              setAviso('');
              setFalla('');
              setServicio(e.target.value);
            }}
          >
            {SERVICIOS_VIAJE.map((s) => (
              <option key={s} value={s}>
                {nombreServicio(s)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {falla && (
        <p className="error-general" role="alert">
          {falla}
        </p>
      )}
      {aviso && <p role="status">{aviso}</p>}
      {!zona ? <p>{t.elegir}</p> : null}
      {cobro && f ? (
        <form className="flex-form" onSubmit={(e) => void guardar(e)} noValidate>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => cobro && cargar(deCobro(cobro))}
          />
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              data-testid="cobro-ciudad-exacto"
              checked={f.exacto}
              onChange={(e) => cambiar('exacto', e.target.checked)}
            />
            <span>{t.exacto}</span>
          </label>
          {cobro.exactoCiudad ? <p style={{ margin: 0 }}>{t.exactoCiudad}</p> : null}
          <label className="campo">
            <span>{t.nucleo}</span>
            <select
              data-testid="cobro-ciudad-nucleo"
              value={f.nucleo}
              onChange={(e) => cambiar('nucleo', e.target.value)}
            >
              <option value="">{t.nucleoNinguno}</option>
              {cobro.grupos.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <small style={{ color: '#666B73' }}>{t.nucleoAyuda}</small>
          </label>
          <p data-testid="cobro-ciudad-noche" style={{ margin: 0, color: '#666B73' }}>
            {cobro.noche?.recargoPb
              ? t.noche(cobro.noche.recargoPb, cobro.noche.desdeH, cobro.noche.hastaH)
              : t.sinNoche}
          </p>
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              data-testid="cobro-ciudad-madrugada"
              checked={f.conMadrugada}
              onChange={(e) => cambiar('conMadrugada', e.target.checked)}
            />
            <span>{t.madrugada}</span>
          </label>
          {f.conMadrugada ? (
            <>
              <small style={{ color: '#666B73' }}>{t.madrugadaAyuda}</small>
              <label className="campo">
                <span>{t.recargo}</span>
                <input
                  inputMode="decimal"
                  data-testid="cobro-ciudad-recargo"
                  value={f.recargo}
                  onChange={(e) => cambiar('recargo', e.target.value)}
                />
              </label>
              <label className="campo">
                <span>{t.desde}</span>
                <input
                  inputMode="numeric"
                  data-testid="cobro-ciudad-desde"
                  value={f.desde}
                  onChange={(e) => cambiar('desde', e.target.value)}
                />
              </label>
              <label className="campo">
                <span>{t.hasta}</span>
                <input
                  inputMode="numeric"
                  data-testid="cobro-ciudad-hasta"
                  value={f.hasta}
                  onChange={(e) => cambiar('hasta', e.target.value)}
                />
              </label>
            </>
          ) : null}
          <button type="submit" className="boton">
            {t.guardar}
          </button>
        </form>
      ) : null}
    </section>
  );
}
