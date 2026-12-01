import { useEffect, useState } from 'react';
import { type Idioma, ErrorApi, formatearMonto } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { useZonas } from './equipo/Piezas';
import {
  EncabezadoPagina,
  EsqueletoTabla,
  GraficaBarras,
  Metricas,
  Tabla,
  Tarjeta,
  TarjetaAvance,
  TarjetaMetrica,
} from './armazon/Piezas';

/**
 * C-CAMPANA-PANEL (1 dic 2026, Richard por Gerencia: «lo que no esté listo del panel… para la captación
 * de clientes y usuarios, hay que terminarlo»). «Campaña»: cómo va la captación en una pantalla.
 * Cuentas nuevas por día y por ciudad con su ORIGEN (un anuncio de Meta, el código de un Gerente de
 * Zona o directo), cuántos conductores ya están aprobados, cuántos hicieron su primer viaje, los
 * regalos de bienvenida entregados y los conductores de cada ciudad que no están en ningún equipo.
 * Lee `GET /datos/admin/campana` (solo cuentas reales). Panel interno: nunca va a Docs públicos.
 */
type Cuenta = { registros: number; meta: number; codigo: number; directo: number };
export type DatosCampana = {
  desde: string;
  hasta: string;
  conductores: Cuenta & { aprobados: number; primerViaje: number };
  clientes: Cuenta & { primerViaje: number };
  porDia: {
    dia: string;
    conductores: number;
    clientes: number;
    meta: number;
    codigo: number;
    directo: number;
  }[];
  porCiudad: {
    zonaId: string | null;
    ciudad: string | null;
    pais: string | null;
    conductores: number;
    aprobados: number;
    primerViaje: number;
    clientes: number;
    clientesPrimerViaje: number;
    meta: number;
    codigo: number;
    directo: number;
    sinGerente: number;
  }[];
  bienvenida: {
    clientes: { personas: number; monto: number };
    conductores: { personas: number; monto: number };
  };
  sinGerente: number;
};

const PERIODOS = [1, 7, 14, 30] as const;

const T = {
  es: {
    titulo: 'Campaña',
    detalle:
      'Cómo va la captación: cuentas nuevas con su origen, conductores aprobados y primer viaje. Solo cuentas reales; las fechas van en hora del servidor (UTC).',
    periodo: 'Período',
    periodos: {
      1: 'Hoy',
      7: 'Últimos 7 días',
      14: 'Últimos 14 días',
      30: 'Últimos 30 días',
    } as Record<number, string>,
    ciudad: 'Ciudad',
    todas: 'Todas las ciudades',
    cargando: 'Cargando la campaña…',
    error: 'No se pudo leer la campaña. Recarga la página.',
    conductores: 'Conductores nuevos',
    clientes: 'Clientes nuevos',
    aprobados: 'Conductores aprobados',
    primerViaje: 'Conductores con su primer viaje',
    bienvenida: 'Regalos de bienvenida',
    sinGerente: 'Conductores sin Gerente',
    origen: (c: Cuenta) => `Meta ${c.meta} · Código ${c.codigo} · Directo ${c.directo}`,
    deRegistrados: (n: number, de: number) => `${n} de ${de} registrados`,
    clientesViaje: (n: number) => `${n} ya hicieron su primer viaje o pedido`,
    bienvenidaDetalle: (cl: number, monto: string, co: number) =>
      `${cl} clientes (${monto}) · ${co} conductores`,
    sinGerenteDetalle: 'No están en el equipo de ningún Gerente. Toca para verlos.',
    camino: 'De registrado a primer viaje (conductores)',
    pasoAprobado: 'Aprobados',
    pasoViaje: 'Con su primer viaje',
    porDia: 'Cuentas nuevas por día',
    sinDias: 'Todavía no hay cuentas nuevas en este período.',
    porDiaTabla: 'Por día y origen',
    porCiudad: 'Por ciudad',
    sinCiudades: 'Todavía no hay cuentas nuevas en este período.',
    sinCiudad: 'Sin ciudad todavía',
    col: {
      dia: 'Día',
      ciudad: 'Ciudad',
      conductores: 'Conductores',
      clientes: 'Clientes',
      meta: 'Meta',
      codigo: 'Código',
      directo: 'Directo',
      aprobados: 'Aprobados',
      primerViaje: 'Primer viaje',
      sinGerente: 'Sin Gerente',
    },
    origenAyuda:
      'Meta: llegó por un anuncio. Código: escribió o traía el código de un Gerente de Zona. Directo: todo lo demás.',
  },
  en: {
    titulo: 'Campaign',
    detalle:
      'How acquisition is going: new accounts by source, approved drivers and first ride. Real accounts only; dates are in server time (UTC).',
    periodo: 'Period',
    periodos: { 1: 'Today', 7: 'Last 7 days', 14: 'Last 14 days', 30: 'Last 30 days' } as Record<
      number,
      string
    >,
    ciudad: 'City',
    todas: 'All cities',
    cargando: 'Loading the campaign…',
    error: 'We couldn’t load the campaign. Reload the page.',
    conductores: 'New drivers',
    clientes: 'New customers',
    aprobados: 'Approved drivers',
    primerViaje: 'Drivers with their first ride',
    bienvenida: 'Welcome gifts',
    sinGerente: 'Drivers without a Zone Manager',
    origen: (c: Cuenta) => `Meta ${c.meta} · Code ${c.codigo} · Direct ${c.directo}`,
    deRegistrados: (n: number, de: number) => `${n} of ${de} signed up`,
    clientesViaje: (n: number) => `${n} already took their first ride or order`,
    bienvenidaDetalle: (cl: number, monto: string, co: number) =>
      `${cl} customers (${monto}) · ${co} drivers`,
    sinGerenteDetalle: 'Not on any Zone Manager’s team. Tap to see them.',
    camino: 'From sign-up to first ride (drivers)',
    pasoAprobado: 'Approved',
    pasoViaje: 'With their first ride',
    porDia: 'New accounts per day',
    sinDias: 'No new accounts in this period yet.',
    porDiaTabla: 'By day and source',
    porCiudad: 'By city',
    sinCiudades: 'No new accounts in this period yet.',
    sinCiudad: 'No city yet',
    col: {
      dia: 'Day',
      ciudad: 'City',
      conductores: 'Drivers',
      clientes: 'Customers',
      meta: 'Meta',
      codigo: 'Code',
      directo: 'Direct',
      aprobados: 'Approved',
      primerViaje: 'First ride',
      sinGerente: 'No Zone Manager',
    },
    origenAyuda:
      'Meta: came from an ad. Code: typed or brought a Zone Manager’s code. Direct: everything else.',
  },
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
export function rangoDe(dias: number, ahora = new Date()) {
  return { desde: iso(new Date(ahora.getTime() - (dias - 1) * 86_400_000)), hasta: iso(ahora) };
}
const pct = (n: number, de: number) => (de > 0 ? (n / de) * 100 : 0);

export function SuperCampana({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = idioma === 'en' ? T.en : T.es;
  const zonas = useZonas();
  const [dias, setDias] = useState<number>(14);
  const [zona, setZona] = useState('');
  const [datos, setDatos] = useState<DatosCampana | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    const p = new URLSearchParams(rangoDe(dias));
    if (zona) p.set('zona', zona);
    pedir<DatosCampana>('GET', `/datos/admin/campana?${p.toString()}`)
      .then((r) => {
        if (vivo) {
          setDatos(r);
          setError('');
        }
      })
      .catch((e: unknown) => {
        if (vivo) setError(e instanceof ErrorApi ? e.message : t.error);
      });
    return () => {
      vivo = false;
    };
  }, [dias, zona, t.error]);
  const sinEquipo = (z?: string | null) =>
    `${base}/drivers?equipo=sin_equipo${z ? `&zona=${encodeURIComponent(z)}` : ''}`;
  const c = datos?.conductores;
  const dineroBienvenida = formatearMonto(datos?.bienvenida.clientes.monto ?? 0, 'USD', idioma);
  return (
    <div className="campana" data-testid="campana">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle} />
      <div className="campana-filtros">
        <label>
          {t.periodo}
          <select
            value={dias}
            onChange={(e) => {
              setDatos(null);
              setDias(Number(e.target.value));
            }}
          >
            {PERIODOS.map((d) => (
              <option key={d} value={d}>
                {new Map(Object.entries(t.periodos)).get(String(d))}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.ciudad}
          <select
            value={zona}
            onChange={(e) => {
              setDatos(null);
              setZona(e.target.value);
            }}
          >
            <option value="">{t.todas}</option>
            {zonas.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nombre} ({z.pais})
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : !datos || !c ? (
        <EsqueletoTabla filas={4} etiqueta={t.cargando} />
      ) : (
        <>
          <Metricas>
            <TarjetaMetrica
              etiqueta={t.conductores}
              valor={c.registros}
              icono="drivers"
              detalle={t.origen(c)}
            />
            <TarjetaMetrica
              etiqueta={t.aprobados}
              valor={c.aprobados}
              icono="verifications"
              tono="exito"
              detalle={t.deRegistrados(c.aprobados, c.registros)}
            />
            <TarjetaMetrica
              etiqueta={t.primerViaje}
              valor={c.primerViaje}
              icono="rides"
              tono="exito"
              detalle={t.deRegistrados(c.primerViaje, c.registros)}
            />
            <TarjetaMetrica
              etiqueta={t.clientes}
              valor={datos.clientes.registros}
              icono="customers"
              detalle={`${t.origen(datos.clientes)} · ${t.clientesViaje(datos.clientes.primerViaje)}`}
            />
            <TarjetaMetrica
              etiqueta={t.bienvenida}
              valor={datos.bienvenida.clientes.personas + datos.bienvenida.conductores.personas}
              icono="gift-codes"
              detalle={t.bienvenidaDetalle(
                datos.bienvenida.clientes.personas,
                dineroBienvenida,
                datos.bienvenida.conductores.personas,
              )}
            />
            <TarjetaMetrica
              etiqueta={t.sinGerente}
              valor={datos.sinGerente}
              icono="zone-managers"
              tono={datos.sinGerente > 0 ? 'espera' : 'neutro'}
              detalle={t.sinGerenteDetalle}
              a={sinEquipo(zona)}
            />
          </Metricas>
          <div className="campana-rejilla">
            <Tarjeta titulo={t.porDia}>
              <GraficaBarras
                titulo={t.porDia}
                vacio={t.sinDias}
                datos={[...datos.porDia]
                  .sort((a, z) => a.dia.localeCompare(z.dia))
                  .map((d, i, todos) => ({
                    // Con más de diez días, un día sí y otro no: a 375 no se montan las fechas.
                    etiqueta: todos.length > 10 && (todos.length - 1 - i) % 2 ? '' : d.dia.slice(8),
                    valor: d.conductores + d.clientes,
                  }))}
              />
            </Tarjeta>
            <Tarjeta titulo={t.camino}>
              <TarjetaAvance
                titulo={t.pasoAprobado}
                porcentaje={pct(c.aprobados, c.registros)}
                detalle={t.deRegistrados(c.aprobados, c.registros)}
              />
              <TarjetaAvance
                titulo={t.pasoViaje}
                porcentaje={pct(c.primerViaje, c.registros)}
                detalle={t.deRegistrados(c.primerViaje, c.registros)}
              />
              <p className="campana-nota">{t.origenAyuda}</p>
            </Tarjeta>
          </div>
          <Tarjeta titulo={t.porCiudad}>
            <Tabla
              vacio={t.sinCiudades}
              columnas={[
                { clave: 'ciudad', titulo: t.col.ciudad },
                { clave: 'conductores', titulo: t.col.conductores, numero: true },
                { clave: 'aprobados', titulo: t.col.aprobados, numero: true },
                { clave: 'primerViaje', titulo: t.col.primerViaje, numero: true },
                { clave: 'clientes', titulo: t.col.clientes, numero: true },
                { clave: 'meta', titulo: t.col.meta, numero: true },
                { clave: 'codigo', titulo: t.col.codigo, numero: true },
                { clave: 'directo', titulo: t.col.directo, numero: true },
                { clave: 'sinGerente', titulo: t.col.sinGerente, numero: true },
              ]}
              filas={datos.porCiudad.map((f) => ({
                id: f.zonaId ?? 'sin-ciudad',
                ciudad: f.zonaId
                  ? `${f.ciudad ?? f.zonaId}${f.pais ? ` (${f.pais})` : ''}`
                  : t.sinCiudad,
                conductores: f.conductores,
                aprobados: f.aprobados,
                primerViaje: f.primerViaje,
                clientes: f.clientes,
                meta: f.meta,
                codigo: f.codigo,
                directo: f.directo,
                sinGerente:
                  f.sinGerente > 0 && f.zonaId ? (
                    <Enlace a={sinEquipo(f.zonaId)}>{f.sinGerente}</Enlace>
                  ) : (
                    f.sinGerente
                  ),
              }))}
            />
          </Tarjeta>
          <Tarjeta titulo={t.porDiaTabla}>
            <Tabla
              vacio={t.sinDias}
              columnas={[
                { clave: 'dia', titulo: t.col.dia },
                { clave: 'conductores', titulo: t.col.conductores, numero: true },
                { clave: 'clientes', titulo: t.col.clientes, numero: true },
                { clave: 'meta', titulo: t.col.meta, numero: true },
                { clave: 'codigo', titulo: t.col.codigo, numero: true },
                { clave: 'directo', titulo: t.col.directo, numero: true },
              ]}
              filas={datos.porDia.map((d) => ({ id: d.dia, ...d }))}
            />
          </Tarjeta>
        </>
      )}
    </div>
  );
}
