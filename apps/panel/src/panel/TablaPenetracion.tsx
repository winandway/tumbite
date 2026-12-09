import { type ReactNode, useMemo, useState } from 'react';
import {
  type FilaPenetracion,
  type Idioma,
  type OrdenCiudades,
  csvPenetracion,
  enIdioma,
  ordenarCiudades,
  penetracionEscrita,
  sumaPorEje,
} from '@tumbite/compartido';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026) — Venezuela. La tabla de penetración por ciudad y municipio: la
 * MISMA para el superadmin («Ciudades y municipios») y para el Gerente de Zona (solo sus zonas). Los
 * habitantes son estimados y así se dicen. Solo muestra: los números los calcula el servidor.
 *
 * Para segmentar campañas (Richard: «los habitantes son clave»): se ordena por habitantes, prioridad o
 * penetración (tocando el título de la columna), se filtra por prioridad y por eje, la tarjeta «Por
 * eje» suma los habitantes de cada eje, y «Descargar CSV» baja lo que se está viendo.
 */
export const T_PENETRACION = {
  es: {
    ciudad: 'Ciudad',
    municipio: 'Municipio',
    municipioYEstado: 'Municipio y estado',
    estado: 'Estado',
    eje: 'Eje',
    zona: 'Zona',
    prioridad: 'Prioridad',
    habitantes: 'Habitantes (estimado)',
    clientes: 'Clientes',
    conductores: 'Conductores',
    comercios: 'Comercios',
    penetracion: 'Penetración',
    verificados: 'Verificados',
    pendientes: 'Pendientes',
    total: 'Total',
    sinZona: 'Sin zona',
    sinEje: 'Sin eje',
    estimado: (n: string) => `${n} estimado`,
    prioridadN: (n: number) => `Prioridad ${n}`,
    vacia: 'Todavía no hay ciudades en el catálogo.',
    nadaConFiltro: 'Ninguna ciudad cumple estos filtros.',
    nota: 'Penetración = cuentas de Divoox que viven en el municipio (clientes, conductores y comercios) sobre sus habitantes estimados. Verificados y pendientes son conductores y comercios.',
    todasPrioridades: 'Todas las prioridades',
    todosEjes: 'Todos los ejes',
    porEje: 'Por eje',
    ciudadesN: (n: number) => (n === 1 ? '1 ciudad' : `${n} ciudades`),
    csv: 'Descargar CSV',
    ordenarPor: (c: string) => `Ordenar por ${c.toLowerCase()}`,
  },
  en: {
    ciudad: 'City',
    municipio: 'Municipality',
    municipioYEstado: 'Municipality and state',
    estado: 'State',
    eje: 'Axis',
    zona: 'Zone',
    prioridad: 'Priority',
    habitantes: 'Population (estimated)',
    clientes: 'Customers',
    conductores: 'Drivers',
    comercios: 'Businesses',
    penetracion: 'Penetration',
    verificados: 'Verified',
    pendientes: 'Pending',
    total: 'Total',
    sinZona: 'No zone',
    sinEje: 'No axis',
    estimado: (n: string) => `${n} estimated`,
    prioridadN: (n: number) => `Priority ${n}`,
    vacia: 'There are no cities in the catalog yet.',
    nadaConFiltro: 'No city matches these filters.',
    nota: 'Penetration = Divoox accounts living in the municipality (customers, drivers and businesses) over its estimated population. Verified and pending are drivers and businesses.',
    todasPrioridades: 'All priorities',
    todosEjes: 'All axes',
    porEje: 'By axis',
    ciudadesN: (n: number) => (n === 1 ? '1 city' : `${n} cities`),
    csv: 'Download CSV',
    ordenarPor: (c: string) => `Sort by ${c.toLowerCase()}`,
  },
};

export function numero(n: number, idioma: Idioma) {
  return n.toLocaleString(idioma === 'es' ? 'es-VE' : 'en-US');
}

/** La suma de toda la tabla (la fila «Total»). */
export function totalPenetracion(filas: readonly FilaPenetracion[]) {
  const t = filas.reduce(
    (a, f) => ({
      habitantes: a.habitantes + f.habitantes,
      clientes: a.clientes + f.clientes,
      conductores: a.conductores + f.conductores,
      comercios: a.comercios + f.comercios,
      verificados: a.verificados + f.verificados,
      pendientes: a.pendientes + f.pendientes,
    }),
    { habitantes: 0, clientes: 0, conductores: 0, comercios: 0, verificados: 0, pendientes: 0 },
  );
  const registrados = t.clientes + t.conductores + t.comercios;
  return {
    ...t,
    registrados,
    penetracion: t.habitantes ? (registrados / t.habitantes) * 100 : null,
  };
}

/** Baja el CSV de las filas que se están viendo (con el filtro y el orden de la pantalla). */
export function descargarCsv(filas: readonly FilaPenetracion[], idioma: Idioma) {
  const blob = new Blob([csvPenetracion(filas, idioma)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `divoox-ciudades-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Orden = { columna: OrdenCiudades; ascendente: boolean } | null;

export function TablaPenetracion({
  filas,
  idioma,
  zonas,
  verEnVerificaciones,
  acciones,
  conZona = true,
}: {
  filas: readonly FilaPenetracion[];
  idioma: Idioma;
  /** Nombre de cada zona por su id (la zona puede no existir todavía: se muestra su código). */
  zonas?: ReadonlyMap<string, string>;
  /** Enlace a Verificaciones filtrado por esa ciudad (solo el superadmin). */
  verEnVerificaciones?: (f: FilaPenetracion) => string;
  /** El menú de tres puntos de la fila (solo el superadmin). */
  acciones?: (f: FilaPenetracion) => ReactNode;
  conZona?: boolean;
}) {
  const t = enIdioma(T_PENETRACION, idioma);
  const [prioridad, setPrioridad] = useState('');
  const [eje, setEje] = useState<string | null>(null);
  const [orden, setOrden] = useState<Orden>(null);
  const ejes = useMemo(() => sumaPorEje(filas), [filas]);
  const vistas = useMemo(() => {
    const filtradas = filas.filter(
      (f) => (!prioridad || f.prioridad === Number(prioridad)) && (eje === null || f.eje === eje),
    );
    return orden ? ordenarCiudades(filtradas, orden.columna, orden.ascendente) : filtradas;
  }, [filas, prioridad, eje, orden]);
  if (!filas.length) return <p className="pista">{t.vacia}</p>;
  const n = (x: number) => numero(x, idioma);
  const tot = totalPenetracion(vistas);
  const nombreEje = (x: string) => x || t.sinEje;

  /** Título que ordena: el primer toque, de mayor a menor (la prioridad, 1 primero); el segundo invierte. */
  const titulo = (columna: OrdenCiudades, texto: string, num = true) => {
    const activo = orden?.columna === columna;
    const sube = activo && orden.ascendente;
    return (
      <th
        className={num ? 'num' : undefined}
        aria-sort={activo ? (sube ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          className="orden-columna"
          title={t.ordenarPor(texto)}
          data-testid={`ordenar-${columna}`}
          onClick={() =>
            setOrden(
              activo
                ? { columna, ascendente: !sube }
                : { columna, ascendente: columna === 'prioridad' },
            )
          }
        >
          {texto}
          <span aria-hidden="true">{activo ? (sube ? ' ▲' : ' ▼') : ''}</span>
        </button>
      </th>
    );
  };

  return (
    <div className="penetracion">
      <section className="ejes-penetracion" aria-label={t.porEje} data-testid="suma-ejes">
        <h3>{t.porEje}</h3>
        <ul>
          {ejes.map((x) => (
            <li key={x.eje}>
              <button
                type="button"
                className={eje === x.eje ? 'activo' : undefined}
                aria-pressed={eje === x.eje}
                onClick={() => setEje(eje === x.eje ? null : x.eje)}
                data-testid={`eje-${x.eje || 'sin-eje'}`}
              >
                <strong>{nombreEje(x.eje)}</strong>
                <span>{t.estimado(n(x.habitantes))}</span>
                <small>
                  {t.prioridadN(x.prioridad)} · {t.ciudadesN(x.ciudades)} ·{' '}
                  {penetracionEscrita(x.penetracion, idioma)}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="filtros-penetracion" role="search">
        <label>
          <span className="solo-lector">{t.prioridad}</span>
          <select
            value={prioridad}
            onChange={(e) => setPrioridad(e.target.value)}
            aria-label={t.prioridad}
            data-testid="filtro-prioridad"
          >
            <option value="">{t.todasPrioridades}</option>
            {[1, 2, 3].map((p) => (
              <option key={p} value={String(p)}>
                {t.prioridadN(p)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="solo-lector">{t.eje}</span>
          <select
            value={eje === null ? '' : `e:${eje}`}
            onChange={(e) => setEje(e.target.value ? e.target.value.slice(2) : null)}
            aria-label={t.eje}
            data-testid="filtro-eje"
          >
            <option value="">{t.todosEjes}</option>
            {ejes.map((x) => (
              <option key={x.eje} value={`e:${x.eje}`}>
                {nombreEje(x.eje)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="boton secundario"
          onClick={() => descargarCsv(vistas, idioma)}
          disabled={!vistas.length}
          data-testid="descargar-csv"
        >
          {t.csv}
        </button>
      </div>

      {!vistas.length ? (
        <p className="pista">{t.nadaConFiltro}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla tabla-penetracion" data-testid="tabla-penetracion">
            <thead>
              <tr>
                <th>{t.ciudad}</th>
                <th>{t.municipioYEstado}</th>
                <th>{t.eje}</th>
                {conZona ? <th>{t.zona}</th> : null}
                {titulo('prioridad', t.prioridad, false)}
                {titulo('habitantes', t.habitantes)}
                <th className="num">{t.clientes}</th>
                <th className="num">{t.conductores}</th>
                <th className="num">{t.comercios}</th>
                {titulo('penetracion', t.penetracion)}
                <th className="num">{t.verificados}</th>
                <th className="num">{t.pendientes}</th>
                {acciones ? <th aria-label="…" /> : null}
              </tr>
            </thead>
            <tbody>
              {vistas.map((f) => (
                <tr key={f.id} data-testid={`ciudad-${f.id}`}>
                  <td>
                    {verEnVerificaciones ? (
                      <a href={verEnVerificaciones(f)}>
                        <strong>{f.ciudad}</strong>
                      </a>
                    ) : (
                      <strong>{f.ciudad}</strong>
                    )}
                  </td>
                  <td>
                    {f.municipio}
                    <small className="estado-ciudad">{f.estado}</small>
                  </td>
                  <td>{nombreEje(f.eje)}</td>
                  {conZona ? (
                    <td>{f.zonaId ? (zonas?.get(f.zonaId) ?? f.zonaId) : t.sinZona}</td>
                  ) : null}
                  <td>
                    <span className={`prioridad-ciudad p${f.prioridad}`}>
                      {t.prioridadN(f.prioridad)}
                    </span>
                  </td>
                  <td className="num">{t.estimado(n(f.habitantes))}</td>
                  <td className="num">{n(f.clientes)}</td>
                  <td className="num">{n(f.conductores)}</td>
                  <td className="num">{n(f.comercios)}</td>
                  <td className="num">
                    <strong>{penetracionEscrita(f.penetracion, idioma)}</strong>
                  </td>
                  <td className="num">{n(f.verificados)}</td>
                  <td className="num">{n(f.pendientes)}</td>
                  {acciones ? <td>{acciones(f)}</td> : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={conZona ? 5 : 4}>{t.total}</th>
                <th className="num">{t.estimado(n(tot.habitantes))}</th>
                <th className="num">{n(tot.clientes)}</th>
                <th className="num">{n(tot.conductores)}</th>
                <th className="num">{n(tot.comercios)}</th>
                <th className="num">{penetracionEscrita(tot.penetracion, idioma)}</th>
                <th className="num">{n(tot.verificados)}</th>
                <th className="num">{n(tot.pendientes)}</th>
                {acciones ? <th /> : null}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="pista">{t.nota}</p>
    </div>
  );
}
