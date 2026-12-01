import type { Idioma } from '@tumbite/compartido';
import datos from './lanzamientos.json';

/**
 * C-PORTADA-LANZAMIENTOS (30 nov 2026, orden de Richard por Gerencia): las ciudades a las que Divoox
 * está llegando con fecha CONFIRMADA, para el módulo «Lanzamientos» de la portada. Se editan en
 * lanzamientos.json, sin programar. Solo se anuncia en positivo: nada de «muy pronto» ni de listas de
 * dónde no funciona (C-WEB-SIN-LISTA-DE-CIUDADES sigue para todo lo demás).
 *
 * Una entrada mal escrita no rompe la portada: no se muestra, y la prueba datosLanzamientos.test.ts la
 * marca en rojo antes de publicar.
 */
export const SERVICIOS_LANZAMIENTO = ['moto', 'carro', 'envios', 'comida'] as const;
export type ServicioLanzamiento = (typeof SERVICIOS_LANZAMIENTO)[number];

type Texto = Record<Idioma, string>;
export type Lanzamiento = {
  id: string;
  pais: string;
  ciudad: Texto;
  zonas: Texto;
  estado: Texto;
  /** AAAA-MM-DD, fecha confirmada del lanzamiento. */
  fecha: string;
  servicios: ServicioLanzamiento[];
  /** Su Gerente de Zona y el código de su equipo (abre /join/<código>). Opcional. */
  gerente?: { nombre: string; codigo: string };
};

const esTexto = (v: unknown): v is Texto =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Texto).es === 'string' &&
  (v as Texto).es.trim() !== '' &&
  typeof (v as Texto).en === 'string' &&
  (v as Texto).en.trim() !== '';

/** Fecha real del calendario, escrita AAAA-MM-DD (rechaza el 31 de febrero). */
export const fechaValida = (f: unknown): f is string => {
  if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
};

/** Lo que tiene de malo una entrada, en palabras (vacío si está bien). */
export function problemasLanzamiento(l: unknown): string[] {
  const p: string[] = [];
  const x = (l ?? {}) as Partial<Record<keyof Lanzamiento, unknown>>;
  if (
    typeof x.id !== 'string' ||
    !/^[a-z0-9-]+$/.test(x.id) ||
    x.id.startsWith('-') ||
    x.id.endsWith('-') ||
    x.id.includes('--')
  )
    p.push('id: minúsculas y guiones');
  if (typeof x.pais !== 'string' || !/^[A-Z]{2}$/.test(x.pais)) p.push('pais: dos letras (VE, US)');
  if (!esTexto(x.ciudad)) p.push('ciudad: es y en');
  if (!esTexto(x.zonas)) p.push('zonas: es y en');
  if (!esTexto(x.estado)) p.push('estado: es y en');
  if (!fechaValida(x.fecha)) p.push('fecha: año-mes-día real');
  if (
    !Array.isArray(x.servicios) ||
    x.servicios.length === 0 ||
    !x.servicios.every((s) => (SERVICIOS_LANZAMIENTO as readonly unknown[]).includes(s))
  )
    p.push(`servicios: uno o más de ${SERVICIOS_LANZAMIENTO.join(', ')}`);
  if (
    x.gerente !== undefined &&
    (typeof x.gerente !== 'object' ||
      x.gerente === null ||
      typeof (x.gerente as { nombre?: unknown }).nombre !== 'string' ||
      !(x.gerente as { nombre: string }).nombre.trim() ||
      !/^[A-Z0-9]{4,20}$/.test(String((x.gerente as { codigo?: unknown }).codigo)))
  )
    p.push('gerente: nombre y código (letras y números en mayúscula)');
  const todo = JSON.stringify(l ?? '');
  if (/muy pronto|pr[oó]ximamente|coming soon/i.test(todo)) p.push('sin «muy pronto»');
  return p;
}

/** Todas las entradas del archivo (también las malas: para la prueba). */
export const LANZAMIENTOS_CRUDOS: unknown[] = Array.isArray(datos.lanzamientos)
  ? datos.lanzamientos
  : [];

/** Las entradas que se pueden mostrar, ordenadas por fecha. */
export const LANZAMIENTOS: Lanzamiento[] = LANZAMIENTOS_CRUDOS.filter(
  (l): l is Lanzamiento => problemasLanzamiento(l).length === 0,
).sort((a, b) => a.fecha.localeCompare(b.fecha));

/**
 * Los lanzamientos que se anuncian hoy: desde que se confirman hasta 60 días después de la fecha
 * (ese tiempo dicen «Ya llegamos»); después salen solos de la portada.
 */
export function lanzamientosVigentes(hoy: string, lista: Lanzamiento[] = LANZAMIENTOS) {
  return lista.filter((l) => {
    const fin = new Date(`${l.fecha}T12:00:00Z`);
    fin.setUTCDate(fin.getUTCDate() + 60);
    return hoy <= fin.toISOString().slice(0, 10);
  });
}

/** «12 de diciembre» / «December 12». */
export function fechaLanzamiento(fecha: string, idioma: Idioma) {
  return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${fecha}T12:00:00Z`));
}

/** La fecha de hoy (AAAA-MM-DD) en la hora de Caracas, que es donde se lanza hoy. */
export const hoyLanzamientos = (ahora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(ahora);
