/* eslint-disable security/detect-object-injection -- las claves son servicios de una lista propia */
import { useCallback, useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  formatearMonto,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { Insignia } from './diseno/Insignia';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * 0.5b-3 (30 nov 2026) — todos los países. «Bonos por meta» en Configuración: el equipo arma una meta
 * (ciudad, servicios, cuántos viajes o entregas, desde y hasta cuándo, el bono, el presupuesto y el
 * cupo de ganadores) y la pausa o reanuda. Se ve lo ya dado y cuántos ganaron. El servidor paga solo,
 * dentro del presupuesto, y exige alcance total para armarlas.
 */
type Servicio = 'moto' | 'carro' | 'envios' | 'carga' | 'motocarga' | 'motocarro' | 'comida';
const SERVICIOS: readonly Servicio[] = [
  'moto',
  'carro',
  'envios',
  'carga',
  'motocarga',
  'motocarro',
  'comida',
];
type Meta = {
  id: string;
  nombre: string;
  ciudad: string;
  servicios: Servicio[];
  objetivo: number;
  bono: number;
  moneda: string;
  presupuesto: number;
  topeGanadores: number | null;
  inicio: string;
  fin: string;
  activa: boolean;
  dado: number;
  ganadores: number;
};
type Datos = {
  metas: Meta[];
  zonas: { id: string; nombre: string; pais: string; moneda: string }[];
};

const T = {
  es: {
    titulo: 'Bonos por meta',
    ayuda:
      'El conductor ve su avance en Ganancias y, al cumplir la meta, el bono entra solo a su saldo. Nunca se pasa del presupuesto ni del cupo de ganadores.',
    nueva: 'Armar una meta',
    nombre: 'Nombre que ve el conductor',
    ciudad: 'Ciudad',
    elegir: 'Elige la ciudad',
    servicios: 'Cuentan los servicios',
    nombres: {
      moto: 'Motodriver',
      carro: 'Autodriver',
      envios: 'Envíos',
      carga: 'Carga y mudanzas',
      motocarga: 'Motocarga',
      motocarro: 'Motocarro',
      comida: 'Comida',
    } as Record<Servicio, string>,
    objetivo: 'Viajes o entregas para ganar',
    bono: 'Bono por conductor',
    presupuesto: 'Presupuesto total',
    cupo: 'Cupo de ganadores (vacío = sin cupo)',
    desde: 'Desde',
    hasta: 'Hasta',
    crear: 'Armar la meta',
    creada: 'Meta armada. Ya la ven los conductores de esa ciudad.',
    faltan: 'Completa el nombre, la ciudad, los servicios y las fechas.',
    sin: 'Todavía no hay metas.',
    dado: (d: string, p: string) => `Dado ${d} de ${p}`,
    ganadores: (n: number) => (n === 1 ? '1 ganador' : `${n} ganadores`),
    activa: 'Activa',
    pausada: 'En pausa',
    pausar: 'Pausar',
    reanudar: 'Reanudar',
  },
  en: {
    titulo: 'Goal bonuses',
    ayuda:
      'Drivers see their progress in Earnings and, when they reach the goal, the bonus goes into their balance on its own. It never goes over the budget or the winner limit.',
    nueva: 'Set up a goal',
    nombre: 'Name the driver sees',
    ciudad: 'City',
    elegir: 'Choose the city',
    servicios: 'Services that count',
    nombres: {
      moto: 'Motodriver',
      carro: 'Autodriver',
      envios: 'Deliveries',
      carga: 'Cargo and moving',
      motocarga: 'Cargo trike',
      motocarro: 'Covered trike',
      comida: 'Food',
    } as Record<Servicio, string>,
    objetivo: 'Trips or deliveries to win',
    bono: 'Bonus per driver',
    presupuesto: 'Total budget',
    cupo: 'Winner limit (empty = no limit)',
    desde: 'From',
    hasta: 'Until',
    crear: 'Set up the goal',
    creada: 'Goal set up. Drivers in that city can see it now.',
    faltan: 'Fill in the name, the city, the services and the dates.',
    sin: 'There are no goals yet.',
    dado: (d: string, p: string) => `Given ${d} of ${p}`,
    ganadores: (n: number) => (n === 1 ? '1 winner' : `${n} winners`),
    activa: 'Active',
    pausada: 'Paused',
    pausar: 'Pause',
    reanudar: 'Resume',
  },
};

const aCentavos = (s: string) => Math.round(Number(String(s).replace(',', '.') || 0) * 100);
/** «2026-12-01T08:00» (hora de esta computadora) → «2026-12-01 12:00:00» (UTC, como la base). */
const aUtc = (local: string) => {
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 19).replace('T', ' ');
};

export function MetasBono({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('dinero.configurar');
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const b = useBorrador({
    formulario: 'meta-bono-nueva',
    cuenta: 'superadmin',
    inicial: {
      nombre: '',
      zonaId: '',
      servicios: 'moto',
      objetivo: '20',
      bono: '5',
      presupuesto: '100',
      cupo: '',
      desde: '',
      hasta: '',
    },
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const leer = useCallback(() => {
    pedir<Datos>('GET', '/datos/admin/saldo-regalos/metas')
      .then(setD)
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, []);
  useEffect(leer, [leer]);
  const elegidos = v.servicios.split(',').filter(Boolean) as Servicio[];
  const alternar = (s: Servicio) =>
    b.cambiar(
      'servicios',
      (elegidos.includes(s) ? elegidos.filter((x) => x !== s) : [...elegidos, s]).join(','),
    );
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMsg('');
    const inicio = aUtc(v.desde);
    const fin = aUtc(v.hasta);
    if (!v.nombre.trim() || !v.zonaId || !elegidos.length || !inicio || !fin)
      return setError(t.faltan);
    try {
      await pedir('POST', '/datos/admin/saldo-regalos/metas', {
        nombre: v.nombre.trim(),
        zonaId: v.zonaId,
        servicios: elegidos,
        objetivo: Math.floor(Number(v.objetivo) || 0),
        bono: aCentavos(v.bono),
        presupuesto: aCentavos(v.presupuesto),
        topeGanadores: v.cupo.trim() ? Math.floor(Number(v.cupo) || 0) : null,
        inicio,
        fin,
      });
      await b.limpiar();
      setMsg(t.creada);
      leer();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  async function activar(m: Meta) {
    setError('');
    try {
      await pedir('POST', `/datos/admin/saldo-regalos/metas/${m.id}/activa`, { activa: !m.activa });
      leer();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  const moneda = d?.zonas.find((z) => z.id === v.zonaId)?.moneda ?? 'USD';
  return (
    <section className="flex-tarjeta rez-tarjeta" data-testid="metas-bono">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {d && !d.metas.length ? <p className="pista">{t.sin}</p> : null}
      <ul className="wa-plantillas" data-testid="metas-lista">
        {(d?.metas ?? []).map((m) => (
          <li key={m.id}>
            <strong>{m.nombre}</strong> · {m.ciudad} ·{' '}
            {m.servicios.map((s) => t.nombres[s] ?? s).join(', ')} · {m.objetivo} →{' '}
            {formatearMonto(m.bono, m.moneda, idioma)}{' '}
            <Insignia tono={m.activa ? 'hecho' : 'apagado'}>
              {m.activa ? t.activa : t.pausada}
            </Insignia>
            <br />
            <span className="pista">
              {t.dado(
                formatearMonto(m.dado, m.moneda, idioma),
                formatearMonto(m.presupuesto, m.moneda, idioma),
              )}{' '}
              · {t.ganadores(m.ganadores)}
              {m.topeGanadores ? ` / ${m.topeGanadores}` : ''}
            </span>{' '}
            {puede ? (
              <button
                type="button"
                className="boton secundario"
                onClick={() => void activar(m)}
                data-testid={`meta-activa-${m.id}`}
              >
                {m.activa ? t.pausar : t.reanudar}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {puede ? (
        <form
          className="formulario"
          noValidate
          onSubmit={(e) => void crear(e)}
          data-testid="meta-form"
        >
          <h3>{t.nueva}</h3>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => void b.empezarDeNuevo()}
          />
          <label className="campo">
            {t.nombre}
            <input
              value={v.nombre}
              maxLength={80}
              onChange={(e) => b.cambiar('nombre', e.target.value)}
            />
          </label>
          <label className="campo">
            {t.ciudad}
            <select value={v.zonaId} onChange={(e) => b.cambiar('zonaId', e.target.value)}>
              <option value="">{t.elegir}</option>
              {(d?.zonas ?? []).map((z) => (
                <option key={z.id} value={z.id}>
                  {z.nombre} ({z.pais})
                </option>
              ))}
            </select>
          </label>
          <fieldset className="rez-sin-marco">
            <legend>{t.servicios}</legend>
            {SERVICIOS.map((s) => (
              <label key={s} className="casilla-fila">
                <input
                  type="checkbox"
                  checked={elegidos.includes(s)}
                  onChange={() => alternar(s)}
                />{' '}
                {t.nombres[s]}
              </label>
            ))}
          </fieldset>
          <div className="wa-fila">
            <label className="campo">
              {t.objetivo}
              <input
                type="number"
                min={1}
                max={500}
                value={v.objetivo}
                onChange={(e) => b.cambiar('objetivo', e.target.value)}
              />
            </label>
            <label className="campo">
              {t.bono} ({moneda})
              <input
                inputMode="decimal"
                value={v.bono}
                onChange={(e) => b.cambiar('bono', e.target.value)}
              />
            </label>
            <label className="campo">
              {t.presupuesto} ({moneda})
              <input
                inputMode="decimal"
                value={v.presupuesto}
                onChange={(e) => b.cambiar('presupuesto', e.target.value)}
              />
            </label>
            <label className="campo">
              {t.cupo}
              <input
                inputMode="numeric"
                value={v.cupo}
                onChange={(e) => b.cambiar('cupo', e.target.value)}
              />
            </label>
            <label className="campo">
              {t.desde}
              <input
                type="datetime-local"
                value={v.desde}
                onChange={(e) => b.cambiar('desde', e.target.value)}
              />
            </label>
            <label className="campo">
              {t.hasta}
              <input
                type="datetime-local"
                value={v.hasta}
                onChange={(e) => b.cambiar('hasta', e.target.value)}
              />
            </label>
          </div>
          <button type="submit" className="boton" data-testid="meta-crear">
            {t.crear}
          </button>
        </form>
      ) : null}
      {msg ? <p className="exito-general">{msg}</p> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
