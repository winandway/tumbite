import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { api } from './api';
import { AvisoBorrador } from './AvisoBorrador';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';

/**
 * C-GRUPO-SECTORES (17 dic 2026, orden de Richard: «Caño Seco 1, 2 y 3, La Blanca, 12 de Octubre,
 * Aroa… vendrían siendo lo mismo, 5 por la noche, después de las 9, y 3 por el día»; «esto va a pasar
 * cada rato») — todos los países y servicios. Un grupo de sectores con UN precio de día, de noche y de
 * madrugada, como las zonas del tabulador de Guayana: se cargan de una vez desde la salida de la ciudad,
 * ida y vuelta, y al guardar el mismo precio queda en todas las rutas del grupo. Al instante, sin
 * publicar código. Sin sectores, solo cambia el precio del grupo.
 */
const T = {
  es: {
    titulo: 'Grupo de sectores con un mismo precio',
    intro:
      'Carga varios sectores de una vez, con su precio de día y de noche, ida y vuelta. Al guardar, todas las rutas del grupo cobran ese precio. Se aplica al instante.',
    servicio: 'Servicio',
    elegir: 'Elige una ciudad.',
    sinSalida:
      'Esta ciudad todavía no tiene rutas en este servicio. Crea primero una ruta desde el centro en «Precios de la zona».',
    grupo: 'Nombre del grupo',
    salida: 'Salen de',
    precio: 'Precio de día',
    noche: 'Precio de noche (vacío = el recargo de noche de la ciudad)',
    madrugada: 'Precio de madrugada (vacío = el de la noche)',
    idaYVuelta: 'También la vuelta de cada sector al centro, al mismo precio',
    sectores: 'Sectores, uno por línea: nombre; latitud; longitud; radio en km (opcional)',
    sectoresAyuda:
      'Ejemplo: «Caño Seco II; 8.6350; -71.6187; 0.5». Si dejas esto vacío, solo cambia el precio de las rutas que ya están en el grupo.',
    leidos: (n: number) => `${n} sectores listos para cargar.`,
    lineaMala: (n: number) => `La línea ${n} no se entiende: nombre; latitud; longitud; radio.`,
    precioMal: 'Escribe el precio de día.',
    nocheMenor: 'El precio de noche y el de madrugada no pueden ser menores que el de día.',
    grupoMal: 'Escribe el nombre del grupo.',
    guardar: 'Guardar el grupo',
    guardado: (n: number, c: number, i: number) =>
      `Guardado: ${n} rutas nuevas, ${c} con precio nuevo y ${i} que ya estaban igual. Las cotizaciones nuevas ya cobran así.`,
    moto: 'Moto',
    carro: 'Carro',
  },
  en: {
    titulo: 'Group of areas with one price',
    intro:
      'Load several areas at once, with their day and night price, both ways. When you save, every route in the group charges that price. It applies right away.',
    servicio: 'Service',
    elegir: 'Choose a city.',
    sinSalida:
      'This city has no routes in this service yet. First create a route from downtown in “Zone prices”.',
    grupo: 'Group name',
    salida: 'Leaving from',
    precio: 'Day price',
    noche: 'Night price (empty = the city’s night surcharge)',
    madrugada: 'Late-night price (empty = the night price)',
    idaYVuelta: 'Also the way back from each area to downtown, at the same price',
    sectores: 'Areas, one per line: name; latitude; longitude; radius in km (optional)',
    sectoresAyuda:
      'Example: “Downtown Novi; 42.4806; -83.4755; 0.5”. If you leave this empty, only the price of the routes already in the group changes.',
    leidos: (n: number) => `${n} areas ready to load.`,
    lineaMala: (n: number) => `Line ${n} can’t be read: name; latitude; longitude; radius.`,
    precioMal: 'Enter the day price.',
    nocheMenor: 'The night and late-night prices can’t be lower than the day price.',
    grupoMal: 'Enter the group name.',
    guardar: 'Save the group',
    guardado: (n: number, c: number, i: number) =>
      `Saved: ${n} new routes, ${c} with a new price and ${i} already the same. New quotes charge this way now.`,
    moto: 'Moto',
    carro: 'Car',
  },
};

export type SectorTexto = { nombre: string; lat: number; lng: number; radioKm: number };

/** Lee los sectores escritos o pegados de una hoja: «nombre; lat; lng; radio». Pura. */
export function leerSectores(texto: string): { sectores: SectorTexto[]; malas: number[] } {
  const sectores: SectorTexto[] = [];
  const malas: number[] = [];
  texto.split(/\r?\n/).forEach((crudo, i) => {
    const linea = crudo.trim();
    if (!linea) return;
    // Las coordenadas van con punto; latitud y longitud pueden venir juntas («8.63, -71.62», como las
    // copia el mapa). El radio, al final, acepta coma («0,5»).
    const [nombre = '', ...resto] = linea.split(/[;\t|]/).map((p) => p.trim());
    const nums: string[] = [];
    resto.forEach((p, j) => {
      if (j === resto.length - 1 && nums.length >= 2) nums.push(p.replace(',', '.'));
      else nums.push(...p.split(',').map((x) => x.trim()));
    });
    const [la = '', ln = '', ra = ''] = nums.filter(Boolean);
    const lat = Number(la);
    const lng = Number(ln);
    const radio = ra ? Number(ra) : 0.5;
    if (
      nombre.length < 2 ||
      !la ||
      !ln ||
      !(Math.abs(lat) <= 90) ||
      !(Math.abs(lng) <= 180) ||
      !(radio >= 0.05 && radio <= 30)
    ) {
      // La primera línea puede ser el título de las columnas.
      if (!sectores.length && !malas.length && !/\d/.test(linea)) return;
      malas.push(i + 1);
      return;
    }
    sectores.push({ nombre, lat, lng, radioKm: radio });
  });
  return { sectores, malas };
}

type Ruta = {
  desde: { lat: number; lng: number; radioKm: number; nombre: string } | null;
  grupo: string | null;
  activa: boolean;
};

const VACIO = {
  grupo: '',
  salida: '',
  precio: '',
  noche: '',
  madrugada: '',
  idaYVuelta: true,
  sectores: '',
};

export function GrupoSectores({
  idioma,
  zonas,
  monedaDe,
}: {
  idioma: Idioma;
  zonas: { id: string; nombre: string }[];
  monedaDe: (zona: string) => string;
}) {
  const t = enIdioma(T, idioma);
  const [zona, setZona] = useState('');
  const [servicio, setServicio] = useState<'moto' | 'carro'>('moto');
  const [leidas, setLeidas] = useState<{ clave: string; rutas: Ruta[] } | null>(null);
  const [falla, setFalla] = useState('');
  const [aviso, setAviso] = useState('');
  const b = useBorrador({
    formulario: 'grupo-sectores',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const v = b.valores;
  const clave = `${zona}|${servicio}`;
  const rutas = leidas?.clave === clave ? leidas.rutas : null;

  useEffect(() => {
    if (!zona) return;
    api
      .pedir<{ rutas?: Ruta[] }>(
        'GET',
        `/datos/admin/viajes/precios-zona?zona=${encodeURIComponent(zona)}&servicio=${servicio}`,
      )
      .then((r) => setLeidas({ clave: `${zona}|${servicio}`, rutas: r?.rutas ?? [] }))
      .catch((x: unknown) => setFalla(x instanceof ErrorApi ? x.message : String(x)));
  }, [zona, servicio]);

  const vivas = (rutas ?? []).filter((r) => r.activa);
  const salidas = [
    ...new Map(
      vivas.flatMap((r) => (r.desde ? [[r.desde.nombre, r.desde] as const] : [])),
    ).values(),
  ].sort((a, b2) => b2.radioKm - a.radioKm);
  const grupos = [...new Set(vivas.flatMap((r) => (r.grupo ? [r.grupo] : [])))].sort();
  const salida = salidas.find((s) => s.nombre === v.salida) ?? salidas[0] ?? null;
  const lectura = leerSectores(v.sectores);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setFalla('');
    setAviso('');
    if (!salida) return setFalla(t.sinSalida);
    if (v.grupo.trim().length < 2) return setFalla(t.grupoMal);
    const m = monedaDe(zona) || 'USD';
    const precio = textoAMonto(v.precio, m);
    if (!(precio > 0)) return setFalla(t.precioMal);
    const franja = (x: string) => (x.trim() ? textoAMonto(x, m) : null);
    const noche = franja(v.noche);
    const madrugada = franja(v.madrugada);
    if ((noche != null && !(noche >= precio)) || (madrugada != null && !(madrugada >= precio)))
      return setFalla(t.nocheMenor);
    if (lectura.malas.length) return setFalla(t.lineaMala(lectura.malas[0] ?? 0));
    try {
      const r = await api.pedir<{
        resumen: { nuevas: number; cambiadas: number; iguales: number };
      }>('PUT', '/datos/admin/viajes/grupo-sectores', {
        zona,
        servicio,
        grupo: v.grupo.trim(),
        desde: salida,
        precio,
        precioNoche: noche,
        precioMadrugada: madrugada,
        idaYVuelta: v.idaYVuelta,
        sectores: lectura.sectores,
      });
      // Lo guardado queda como base (el borrador se borra); la lista se vacía para la próxima carga.
      b.cargar({ ...VACIO, grupo: v.grupo.trim(), salida: salida.nombre });
      if (r?.resumen)
        setAviso(t.guardado(r.resumen.nuevas, r.resumen.cambiadas, r.resumen.iguales));
      const l = await api.pedir<{ rutas?: Ruta[] }>(
        'GET',
        `/datos/admin/viajes/precios-zona?zona=${encodeURIComponent(zona)}&servicio=${servicio}`,
      );
      setLeidas({ clave, rutas: l?.rutas ?? [] });
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <section className="tarjeta-form" data-testid="grupo-sectores">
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
          pantalla="grupo-sectores"
        />
        <label className="campo">
          <span>{t.servicio}</span>
          <select
            data-testid="grupo-sectores-servicio"
            value={servicio}
            onChange={(e) => setServicio(e.target.value === 'carro' ? 'carro' : 'moto')}
          >
            <option value="moto">{t.moto}</option>
            <option value="carro">{t.carro}</option>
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
      {zona && rutas && !salida ? <p>{t.sinSalida}</p> : null}
      {zona && rutas && salida ? (
        <form className="flex-form" onSubmit={(e) => void guardar(e)} noValidate>
          <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
          <label className="campo">
            <span>{t.grupo}</span>
            <input
              data-testid="grupo-sectores-grupo"
              list="grupo-sectores-grupos"
              value={v.grupo}
              maxLength={60}
              onChange={(e) => b.cambiar('grupo', e.target.value)}
            />
            <datalist id="grupo-sectores-grupos">
              {grupos.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </label>
          <label className="campo">
            <span>{t.salida}</span>
            <select
              data-testid="grupo-sectores-salida"
              value={salida.nombre}
              onChange={(e) => b.cambiar('salida', e.target.value)}
            >
              {salidas.map((s) => (
                <option key={s.nombre} value={s.nombre}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>{t.precio}</span>
            <input
              data-testid="grupo-sectores-precio"
              inputMode="decimal"
              value={v.precio}
              onChange={(e) => b.cambiar('precio', e.target.value)}
            />
          </label>
          <label className="campo">
            <span>{t.noche}</span>
            <input
              data-testid="grupo-sectores-noche"
              inputMode="decimal"
              value={v.noche}
              onChange={(e) => b.cambiar('noche', e.target.value)}
            />
          </label>
          <label className="campo">
            <span>{t.madrugada}</span>
            <input
              data-testid="grupo-sectores-madrugada"
              inputMode="decimal"
              value={v.madrugada}
              onChange={(e) => b.cambiar('madrugada', e.target.value)}
            />
          </label>
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              data-testid="grupo-sectores-vuelta"
              checked={v.idaYVuelta}
              onChange={(e) => b.cambiar('idaYVuelta', e.target.checked)}
            />
            <span>{t.idaYVuelta}</span>
          </label>
          <label className="campo">
            <span>{t.sectores}</span>
            <textarea
              data-testid="grupo-sectores-lista"
              rows={8}
              value={v.sectores}
              onChange={(e) => b.cambiar('sectores', e.target.value)}
            />
            <small>{t.sectoresAyuda}</small>
          </label>
          {lectura.sectores.length ? <p>{t.leidos(lectura.sectores.length)}</p> : null}
          <button type="submit" className="boton" data-testid="grupo-sectores-guardar">
            {t.guardar}
          </button>
        </form>
      ) : null}
    </section>
  );
}
