import { useCallback, useEffect, useState } from 'react';
import {
  type ConfigRacha,
  ErrorApi,
  type Idioma,
  LIMITES_RACHA,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';

/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia) — por ciudad (de fábrica encendida en Venezuela).
 * El superadmin ve el costo del mes de la racha por ciudad (lo ganado, lo usado en comisiones, el tope
 * y lo que sigue vivo) y el ranking de conductores (página «Racha Divoox», en Dinero). En
 * Configuración, una tarjeta por ciudad (y una para todas) con los números de la racha; cada cambio
 * queda en el historial. La racha se gana en centavos de descuento en la comisión: nunca es efectivo.
 */

type ConfigConOrigen = ConfigRacha & { origen: 'ciudad' | 'todas' | 'fabrica' };
export type CostoRacha = {
  zona: string;
  ganado: number;
  usado: number;
  viajes: number;
  vivo: number;
  tope: number | null;
  servicioMesAnterior: number | null;
};
export type FilaRanking = {
  id: string;
  nombre: string;
  zona: string;
  dias: number;
  mejor: number;
  protectores: number;
  saldo: number;
};
type Datos = {
  fabrica: ConfigRacha;
  /** La regla de todas las ciudades, si alguien la fijó. */
  todas: ConfigConOrigen | null;
  ciudades: { id: string; nombre: string; pais: string; config: ConfigConOrigen }[];
  costo: CostoRacha[];
  ranking: FilaRanking[];
  historial: {
    zona_id: string;
    antes_json: string | null;
    despues_json: string;
    cambiado_en: string;
    autor: string | null;
  }[];
};

const T = {
  es: {
    titulo: 'Racha Divoox',
    ayuda:
      'Premia a los conductores que se quedan conectados en su ciudad: cada hora válida les da centavos de descuento en la comisión de Divoox de sus próximos viajes. Nunca es efectivo ni se retira.',
    costoTitulo: 'Costo del mes por ciudad',
    ciudad: 'Ciudad',
    ganado: 'Ganado',
    usado: 'Usado en comisiones',
    viajes: 'Viajes',
    tope: 'Tope del mes',
    vivo: 'Por usar',
    sinTope: 'Sin calcular',
    total: 'Total',
    rankingTitulo: 'Ranking de racha',
    conductor: 'Conductor',
    dias: 'Días',
    mejor: 'Mejor',
    protector: 'Descanso',
    saldo: 'Descuento por usar',
    si: 'Sí',
    no: 'No',
    sinRanking: 'Todavía nadie tiene racha.',
    sinCosto: 'Este mes todavía no hay descuento ganado.',
    cargando: 'Cargando…',
    configTitulo: 'Racha Divoox por ciudad',
    configAyuda:
      'Una tarjeta para todas las ciudades y una por ciudad. Una ciudad sin regla propia sigue la de todas; sin ninguna, la de fábrica (encendida solo en Venezuela). Un cambio vale desde el próximo minuto; lo ya ganado conserva su valor.',
    todas: 'Todas las ciudades',
    fabricaVe: 'Regla de fábrica: encendida solo en Venezuela',
    reglaTodas: 'Regla de todas las ciudades',
    origen: { ciudad: 'Regla propia', todas: 'Sigue la de todas', fabrica: 'Regla de fábrica' },
    encendida: 'Encendida',
    apagada: 'Apagada',
    centavosHora: 'Centavos por hora',
    rechazoMaxPct: 'Rechazo máximo por hora (%)',
    minutosGracia: 'Minutos para volver',
    minutosAviso: 'Aviso al celular a los (min)',
    horasDia: 'Horas para que el día cuente',
    canjePct: 'Descuento máximo por viaje (% de la comisión)',
    venceDias: 'Vence a los (días)',
    topeMesPct: 'Tope del mes (% del servicio del mes anterior)',
    multiplicadores: 'Multiplicador (día = ×)',
    multiplicadoresPista: 'Ejemplo: 1=1, 3=1.2, 5=1.5, 7=2',
    bonos: 'Bonos (días = centavos)',
    bonosPista: 'Ejemplo: 3=2, 7=5, 30=30',
    rango: (campo: string, min: number, max: number) => `«${campo}» va de ${min} a ${max}.`,
    listaMal: (campo: string) => `Revisa «${campo}»: escribe pares como 3=1.2 separados por comas.`,
    avisoAntes: 'El aviso tiene que llegar antes de que pierda lo de hoy.',
    ejemplo: (c: ConfigRacha) =>
      `Con esto, un conductor que lleva 7 días y se conecta ${c.horasDia} horas gana ${(
        (c.horasDia * c.centavosHora * (c.multiplicadores.at(-1)?.milesimas ?? 1000)) /
        1000
      ).toLocaleString(
        'es-VE',
      )} centavos hoy, y cada viaje le descuenta hasta el ${c.canjePct} % de la comisión.`,
    guardar: 'Guardar',
    usarTodas: 'Usar la regla de todas',
    usarFabrica: 'Volver a la regla de fábrica',
    guardado: 'Guardado. Vale desde el próximo minuto.',
    historial: 'Historial de cambios',
    sinHistorial: 'Todavía no hay cambios.',
    quitada: 'Sin regla propia',
    resumen: (c: Partial<ConfigRacha>) =>
      `${c.activa ? 'Encendida' : 'Apagada'} · ${c.centavosHora ?? '–'} ¢/h · ${c.horasDia ?? '–'} h · hasta ${c.canjePct ?? '–'} % · tope ${c.topeMesPct ?? '–'} %`,
  },
  en: {
    titulo: 'Divoox Streak',
    ayuda:
      'Rewards drivers who stay online in their city: every valid hour gives them cents off the Divoox fee on their next rides. It is never cash and can’t be withdrawn.',
    costoTitulo: 'This month’s cost by city',
    ciudad: 'City',
    ganado: 'Earned',
    usado: 'Used on fees',
    viajes: 'Rides',
    tope: 'Monthly cap',
    vivo: 'Still to use',
    sinTope: 'Not calculated',
    total: 'Total',
    rankingTitulo: 'Streak ranking',
    conductor: 'Driver',
    dias: 'Days',
    mejor: 'Best',
    protector: 'Rest day',
    saldo: 'Discount to use',
    si: 'Yes',
    no: 'No',
    sinRanking: 'No one has a streak yet.',
    sinCosto: 'No discount earned this month yet.',
    cargando: 'Loading…',
    configTitulo: 'Divoox Streak by city',
    configAyuda:
      'One card for all cities and one per city. A city with no rule of its own follows the all-cities rule; with none, the default (on only in Venezuela). A change applies from the next minute; what was already earned keeps its value.',
    todas: 'All cities',
    fabricaVe: 'Default rule: on only in Venezuela',
    reglaTodas: 'All-cities rule',
    origen: { ciudad: 'Own rule', todas: 'Follows all cities', fabrica: 'Default rule' },
    encendida: 'On',
    apagada: 'Off',
    centavosHora: 'Cents per hour',
    rechazoMaxPct: 'Max declines per hour (%)',
    minutosGracia: 'Minutes to come back',
    minutosAviso: 'Phone alert after (min)',
    horasDia: 'Hours for the day to count',
    canjePct: 'Max discount per ride (% of the fee)',
    venceDias: 'Expires after (days)',
    topeMesPct: 'Monthly cap (% of last month’s fees)',
    multiplicadores: 'Multiplier (day = ×)',
    multiplicadoresPista: 'Example: 1=1, 3=1.2, 5=1.5, 7=2',
    bonos: 'Bonuses (days = cents)',
    bonosPista: 'Example: 3=2, 7=5, 30=30',
    rango: (campo: string, min: number, max: number) => `“${campo}” goes from ${min} to ${max}.`,
    listaMal: (campo: string) => `Check “${campo}”: type pairs like 3=1.2 separated by commas.`,
    avisoAntes: 'The alert has to arrive before they lose today’s discount.',
    ejemplo: (c: ConfigRacha) =>
      `With this, a driver on day 7 who is online for ${c.horasDia} hours earns ${(
        (c.horasDia * c.centavosHora * (c.multiplicadores.at(-1)?.milesimas ?? 1000)) /
        1000
      ).toLocaleString('en-US')}¢ today, and each ride takes up to ${c.canjePct}% off the fee.`,
    guardar: 'Save',
    usarTodas: 'Use the all-cities rule',
    usarFabrica: 'Go back to the default rule',
    guardado: 'Saved. It applies from the next minute.',
    historial: 'Change history',
    sinHistorial: 'No changes yet.',
    quitada: 'No rule of its own',
    resumen: (c: Partial<ConfigRacha>) =>
      `${c.activa ? 'On' : 'Off'} · ${c.centavosHora ?? '–'}¢/h · ${c.horasDia ?? '–'} h · up to ${c.canjePct ?? '–'}% · cap ${c.topeMesPct ?? '–'}%`,
  },
};
type Textos = (typeof T)['es'];

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));
const usd = (centavos: number, idioma: Idioma) => formatearMonto(centavos, 'USD', idioma);

// ───────── Costo del mes y ranking (también los usa el panel del Gerente de Zona) ─────────

export function TablaCostoRacha({
  costo,
  nombre,
  idioma,
}: {
  costo: CostoRacha[];
  nombre: (zona: string) => string;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  if (costo.length === 0) return <p className="pista">{t.sinCosto}</p>;
  const suma = (de: (f: CostoRacha) => number) => costo.reduce((s, f) => s + Number(de(f) || 0), 0);
  return (
    <div className="tabla-scroll">
      <table className="tabla" data-testid="racha-costo">
        <thead>
          <tr>
            <th>{t.ciudad}</th>
            <th>{t.ganado}</th>
            <th>{t.usado}</th>
            <th>{t.viajes}</th>
            <th>{t.tope}</th>
            <th>{t.vivo}</th>
          </tr>
        </thead>
        <tbody>
          {costo.map((f) => (
            <tr key={f.zona}>
              <td>{nombre(f.zona)}</td>
              <td>{usd(f.ganado, idioma)}</td>
              <td>{usd(f.usado, idioma)}</td>
              <td>{f.viajes}</td>
              <td>{f.tope == null ? t.sinTope : usd(f.tope, idioma)}</td>
              <td>{usd(f.vivo, idioma)}</td>
            </tr>
          ))}
          {costo.length > 1 ? (
            <tr>
              <th>{t.total}</th>
              <th>
                {usd(
                  suma((f) => f.ganado),
                  idioma,
                )}
              </th>
              <th>
                {usd(
                  suma((f) => f.usado),
                  idioma,
                )}
              </th>
              <th>{suma((f) => f.viajes)}</th>
              <th />
              <th>
                {usd(
                  suma((f) => f.vivo),
                  idioma,
                )}
              </th>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export function TablaRankingRacha({
  ranking,
  nombre,
  idioma,
  conCiudad = true,
}: {
  ranking: FilaRanking[];
  nombre: (zona: string) => string;
  idioma: Idioma;
  conCiudad?: boolean;
}) {
  const t = enIdioma(T, idioma);
  if (ranking.length === 0) return <p className="pista">{t.sinRanking}</p>;
  return (
    <div className="tabla-scroll">
      <table className="tabla" data-testid="racha-ranking">
        <thead>
          <tr>
            <th>#</th>
            <th>{t.conductor}</th>
            {conCiudad ? <th>{t.ciudad}</th> : null}
            <th>{t.dias}</th>
            <th>{t.mejor}</th>
            <th>{t.protector}</th>
            <th>{t.saldo}</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((f, i) => (
            <tr key={f.id}>
              <td>{i + 1}</td>
              <td>{f.nombre}</td>
              {conCiudad ? <td>{nombre(f.zona)}</td> : null}
              <td>{f.dias}</td>
              <td>{f.mejor}</td>
              <td>{f.protectores > 0 ? t.si : t.no}</td>
              <td>{usd(f.saldo, idioma)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useDatosRacha() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/racha')
      .then((d) => {
        setDatos(d);
        setError('');
      })
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  useEffect(cargar, [cargar]);
  return { datos, error, cargar };
}

/** La página «Racha Divoox» del superadmin (Dinero): costo del mes y ranking. */
export function SuperRacha({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { datos, error } = useDatosRacha();
  const nombre = (zona: string) => datos?.ciudades.find((c) => c.id === zona)?.nombre ?? zona;
  return (
    <section data-testid="super-racha">
      <h2>
        {t.titulo} <AyudaAqui guia="driver-streak" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="texto-error" role="alert">
          {error}
        </p>
      ) : null}
      {!datos && !error ? <p className="pista">{t.cargando}</p> : null}
      {datos ? (
        <>
          <h3>{t.costoTitulo}</h3>
          <TablaCostoRacha costo={datos.costo} nombre={nombre} idioma={idioma} />
          <h3>{t.rankingTitulo}</h3>
          <TablaRankingRacha ranking={datos.ranking} nombre={nombre} idioma={idioma} />
        </>
      ) : null}
    </section>
  );
}

// ───────── Configuración por ciudad ─────────

type Campos = {
  activa: boolean;
  centavosHora: string;
  rechazoMaxPct: string;
  minutosGracia: string;
  minutosAviso: string;
  horasDia: string;
  canjePct: string;
  venceDias: string;
  topeMesPct: string;
  multiplicadores: string;
  bonos: string;
};

const aCampos = (c: ConfigRacha): Campos => ({
  activa: c.activa,
  centavosHora: String(c.centavosHora),
  rechazoMaxPct: String(c.rechazoMaxPct),
  minutosGracia: String(c.minutosGracia),
  minutosAviso: String(c.minutosAviso),
  horasDia: String(c.horasDia),
  canjePct: String(c.canjePct),
  venceDias: String(c.venceDias),
  topeMesPct: String(c.topeMesPct),
  multiplicadores: c.multiplicadores.map((m) => `${m.desde}=${m.milesimas / 1000}`).join(', '),
  bonos: c.bonos.map((b) => `${b.dias}=${b.centavos}`).join(', '),
});

/** «3=1.2, 7=2» → pares; null si algo no se entiende. */
function pares(s: string): [number, number][] | null {
  const partes = s
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const out: [number, number][] = [];
  for (const p of partes) {
    const [a = '', b = '', ...resto] = p.split('=').map((x) => x.trim());
    const dia = Number(a);
    const valor = Number(b.replace(',', '.'));
    if (resto.length || !/^\d{1,3}$/.test(a) || !b || !Number.isFinite(valor)) return null;
    out.push([dia, valor]);
  }
  return out;
}

/** Lo escrito como configuración, o el primer error en palabras. */
export function aConfigRacha(c: Campos, t: Textos): ConfigRacha | string {
  const L = LIMITES_RACHA;
  const entero = (s: string, l: { min: number; max: number }, campo: string) => {
    const n = Number(s.trim());
    return Number.isInteger(n) && n >= l.min && n <= l.max ? n : t.rango(campo, l.min, l.max);
  };
  const centavosHora = entero(c.centavosHora, L.centavosHora, t.centavosHora);
  if (typeof centavosHora === 'string') return centavosHora;
  const rechazoMaxPct = entero(c.rechazoMaxPct, L.rechazoMaxPct, t.rechazoMaxPct);
  if (typeof rechazoMaxPct === 'string') return rechazoMaxPct;
  const minutosGracia = entero(c.minutosGracia, L.minutosGracia, t.minutosGracia);
  if (typeof minutosGracia === 'string') return minutosGracia;
  const minutosAviso = entero(c.minutosAviso, L.minutosAviso, t.minutosAviso);
  if (typeof minutosAviso === 'string') return minutosAviso;
  if (minutosAviso >= minutosGracia) return t.avisoAntes;
  const horasDia = entero(c.horasDia, L.horasDia, t.horasDia);
  if (typeof horasDia === 'string') return horasDia;
  const canjePct = entero(c.canjePct, L.canjePct, t.canjePct);
  if (typeof canjePct === 'string') return canjePct;
  const venceDias = entero(c.venceDias, L.venceDias, t.venceDias);
  if (typeof venceDias === 'string') return venceDias;
  const topeMesPct = entero(c.topeMesPct, L.topeMesPct, t.topeMesPct);
  if (typeof topeMesPct === 'string') return topeMesPct;
  const mult = pares(c.multiplicadores);
  if (!mult || mult.length === 0 || mult.length > 10) return t.listaMal(t.multiplicadores);
  const multiplicadores = mult.map(([desde, x]) => ({ desde, milesimas: Math.round(x * 1000) }));
  if (
    multiplicadores.some(
      (m) =>
        m.desde < 1 ||
        m.desde > 365 ||
        m.milesimas < L.milesimas.min ||
        m.milesimas > L.milesimas.max,
    )
  )
    return t.rango(t.multiplicadores, 1, 5);
  const bon = pares(c.bonos);
  if (!bon || bon.length > 10) return t.listaMal(t.bonos);
  const bonos = bon.map(([dias, centavos]) => ({ dias, centavos }));
  if (
    bonos.some(
      (b) =>
        b.dias < 1 ||
        b.dias > 365 ||
        !Number.isInteger(b.centavos) ||
        b.centavos > L.bonoCentavos.max,
    )
  )
    return t.rango(t.bonos, L.bonoCentavos.min, L.bonoCentavos.max);
  return {
    activa: c.activa,
    centavosHora,
    rechazoMaxPct,
    minutosGracia,
    minutosAviso,
    horasDia,
    multiplicadores: multiplicadores.sort((a, b) => a.desde - b.desde),
    bonos: bonos.sort((a, b) => a.dias - b.dias),
    canjePct,
    venceDias,
    topeMesPct,
  };
}

const leer = (s: string | null): Partial<ConfigRacha> | null => {
  if (!s) return null;
  try {
    const v = JSON.parse(s) as unknown;
    if (!v || typeof v !== 'object') return null;
    const o = v as Record<string, unknown>;
    // La fila guardada usa nombres de columna; lo nuevo, los de la configuración.
    return {
      activa: Boolean(o.activa),
      centavosHora: Number(o.centavosHora ?? o.centavos_hora),
      horasDia: Number(o.horasDia ?? o.horas_dia),
      canjePct: Number(o.canjePct ?? o.canje_pct),
      topeMesPct: Number(o.topeMesPct ?? o.tope_mes_pct),
    };
  } catch {
    return null;
  }
};

/** C-RACHA-DIVOOX en Configuración: una tarjeta para todas las ciudades y una por ciudad. */
export function RachaConfiguracion({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { datos, error: errorCarga, cargar } = useDatosRacha();
  const [error, setError] = useState<{ clave: string; texto: string } | null>(null);
  const [ok, setOk] = useState('');
  const [enviando, setEnviando] = useState('');
  const b = useBorrador<{ cambios: Record<string, Campos> }>({
    formulario: 'super-racha-config',
    inicial: { cambios: {} },
    almacen: almacenNavegador,
  });
  const cambios = b.valores.cambios ?? {};

  if (!datos)
    return (
      <section data-testid="racha-config">
        <h2>{t.configTitulo}</h2>
        {errorCarga ? (
          <p className="texto-error" role="alert">
            {errorCarga}
          </p>
        ) : (
          <p className="pista">{t.cargando}</p>
        )}
      </section>
    );

  const nombre = (zona: string) =>
    zona === '*' ? t.todas : (datos.ciudades.find((c) => c.id === zona)?.nombre ?? zona);

  const hayTodas = datos.todas != null;

  async function guardar(zonaId: string, cfg: ConfigRacha | null) {
    setError(null);
    setOk('');
    setEnviando(zonaId);
    try {
      if (cfg) await pedir('PUT', '/datos/admin/racha/config', { zonaId, ...cfg });
      else await pedir('DELETE', `/datos/admin/racha/config/${encodeURIComponent(zonaId)}`);
      b.cambiar(
        'cambios',
        Object.fromEntries(Object.entries(cambios).filter(([x]) => x !== zonaId)),
      );
      setOk(zonaId);
      cargar();
    } catch (x) {
      setError({ clave: zonaId, texto: mensaje(x) });
    } finally {
      setEnviando('');
    }
  }

  function Tarjeta({
    zonaId,
    vigente,
    origen,
  }: {
    zonaId: string;
    vigente: ConfigRacha;
    origen: ConfigConOrigen['origen'];
  }) {
    const c = new Map(Object.entries(cambios)).get(zonaId) ?? aCampos(vigente);
    const poner = (campo: keyof Campos, valor: string | boolean) =>
      b.cambiar('cambios', { ...cambios, [zonaId]: { ...c, [campo]: valor } });
    const cfg = aConfigRacha(c, t);
    const id = `racha-${zonaId.replace(/[^a-zA-Z0-9]/g, '-')}`;
    const tienePropia = zonaId === '*' ? hayTodas : origen === 'ciudad';
    return (
      <div
        className="tarjeta-form"
        data-testid={`racha-config-${zonaId}`}
        style={{ display: 'grid', gap: 10, margin: '12px 0' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>{nombre(zonaId)}</h3>
          <span className="pista" style={{ margin: 0 }} data-testid={`${id}-origen`}>
            {zonaId === '*'
              ? hayTodas
                ? t.reglaTodas
                : t.fabricaVe
              : origen === 'ciudad'
                ? t.origen.ciudad
                : origen === 'todas'
                  ? t.origen.todas
                  : t.origen.fabrica}
          </span>
          <label className="interruptor" style={{ marginLeft: 'auto' }}>
            <input
              type="checkbox"
              role="switch"
              checked={c.activa}
              onChange={(e) => poner('activa', e.target.checked)}
              data-testid={`${id}-activa`}
            />
            {c.activa ? t.encendida : t.apagada}
          </label>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 16,
            alignItems: 'end',
          }}
        >
          {(
            [
              ['centavosHora', t.centavosHora, c.centavosHora],
              ['horasDia', t.horasDia, c.horasDia],
              ['rechazoMaxPct', t.rechazoMaxPct, c.rechazoMaxPct],
              ['minutosGracia', t.minutosGracia, c.minutosGracia],
              ['minutosAviso', t.minutosAviso, c.minutosAviso],
              ['canjePct', t.canjePct, c.canjePct],
              ['venceDias', t.venceDias, c.venceDias],
              ['topeMesPct', t.topeMesPct, c.topeMesPct],
            ] as const
          ).map(([k, etiqueta, valor]) => (
            <div className="campo" key={k}>
              <label htmlFor={`${id}-${k}`}>{etiqueta}</label>
              <input
                id={`${id}-${k}`}
                inputMode="numeric"
                style={{ width: '100%', maxWidth: 160 }}
                value={valor}
                onChange={(e) => poner(k, e.target.value)}
                data-testid={`${id}-${k}`}
              />
            </div>
          ))}
          <div className="campo">
            <label htmlFor={`${id}-mult`}>{t.multiplicadores}</label>
            <input
              id={`${id}-mult`}
              value={c.multiplicadores}
              placeholder={t.multiplicadoresPista}
              onChange={(e) => poner('multiplicadores', e.target.value)}
              data-testid={`${id}-multiplicadores`}
            />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-bonos`}>{t.bonos}</label>
            <input
              id={`${id}-bonos`}
              value={c.bonos}
              placeholder={t.bonosPista}
              onChange={(e) => poner('bonos', e.target.value)}
              data-testid={`${id}-bonos`}
            />
          </div>
        </div>
        <p className="pista" data-testid={`${id}-ejemplo`} style={{ fontWeight: 600 }}>
          {typeof cfg === 'string' ? cfg : t.ejemplo(cfg)}
        </p>
        {error?.clave === zonaId ? (
          <p className="texto-error" role="alert">
            {error.texto}
          </p>
        ) : null}
        {ok === zonaId ? (
          <p className="texto-exito" role="status">
            {t.guardado}
          </p>
        ) : null}
        <div className="fila-botones">
          <button
            type="button"
            className="boton"
            disabled={enviando !== '' || typeof cfg === 'string'}
            onClick={() => typeof cfg !== 'string' && void guardar(zonaId, cfg)}
            data-testid={`${id}-guardar`}
          >
            {t.guardar}
          </button>
          {tienePropia ? (
            <button
              type="button"
              className="boton secundario"
              disabled={enviando !== ''}
              onClick={() => void guardar(zonaId, null)}
              data-testid={`${id}-quitar`}
            >
              {zonaId === '*' ? t.usarFabrica : t.usarTodas}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const todas = datos.todas ?? datos.fabrica;

  return (
    <section data-testid="racha-config">
      <h2>
        {t.configTitulo} <AyudaAqui guia="driver-streak-settings" idioma={idioma} />
      </h2>
      <p className="pista">{t.configAyuda}</p>
      {b.recuperado ? (
        <p className="aviso-borrador">
          {idioma === 'en'
            ? 'We recovered what you were typing.'
            : 'Recuperamos lo que estabas escribiendo.'}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {idioma === 'en' ? 'Start over' : 'Empezar de nuevo'}
          </button>
        </p>
      ) : null}
      {Tarjeta({ zonaId: '*', vigente: todas, origen: 'todas' })}
      {datos.ciudades.map((z) => (
        <div key={z.id}>
          {Tarjeta({ zonaId: z.id, vigente: z.config, origen: z.config.origen })}
        </div>
      ))}
      <h3>{t.historial}</h3>
      {datos.historial.length === 0 ? (
        <p className="pista">{t.sinHistorial}</p>
      ) : (
        <ul className="lista-simple" data-testid="racha-historial">
          {datos.historial.map((h, i) => {
            const antes = leer(h.antes_json);
            const despues = leer(h.despues_json);
            return (
              <li key={`${h.zona_id}-${h.cambiado_en}-${i}`}>
                <strong>{nombre(h.zona_id)}</strong> — {h.autor ?? '—'} · {h.cambiado_en}
                <br />
                <span className="pista">
                  {antes ? t.resumen(antes) : t.quitada} →{' '}
                  {despues ? t.resumen(despues) : t.quitada}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
