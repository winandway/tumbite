import {
  COMISION_COMERCIO_POR_DEFECTO,
  type ComisionRestaurante,
  PRIORIDAD_COMISION_GENERAL_FIJA,
  comisionComercioPorDefecto,
  comisionRestaurante,
  elegirPolitica,
  inicioComisionRestaurante,
} from '@tumbite/compartido';
import { ahoraSql, type FilaPolitica, filaAPolitica } from './finanzas/politicas';

/**
 * C-COMISION-ZONA-FIJA (Richard, 9 dic 2026, Venezuela): las zonas con una comisión fija para los
 * comercios, en puntos base, por id de zona (en minúsculas). Sale de las políticas de comisión de
 * restaurantes de cada zona (Configuración, Finanzas: servicio comida, cuenta restaurante, prepago,
 * porcentaje parejo, con la ciudad = id de la zona). Es la MISMA política que elige el cobro del
 * saldo (`reglaComisionRestaurante`), así lo que se muestra y lo que se cobra no se separan. Solo lee.
 *
 * C-COMISIONES-POR-CIUDAD (11 dic 2026): el general FIJO de un país (regla sin ciudad con la
 * prioridad `PRIORIDAD_COMISION_GENERAL_FIJA`) vale para sus ciudades sin regla propia.
 */
export async function comisionesFijasPorZona(
  db: D1Database,
  en: string = ahoraSql(),
): Promise<Map<string, number>> {
  const { results } = await db
    .prepare(
      `SELECT * FROM politicas_financieras
        WHERE servicio = 'food' AND tipo_cuenta = 'restaurante' AND activa = 1`,
    )
    .all<FilaPolitica>();
  const lista = results.map(filaAPolitica).filter((p) => p !== null);
  const fijas = new Map<string, number>();
  for (const p of lista) {
    if (!p.ciudad) continue;
    const zona = p.ciudad.trim().toLowerCase();
    if (fijas.has(zona)) continue;
    const rige = elegirPolitica(lista, {
      servicio: 'food',
      tipoCuenta: 'restaurante',
      pais: p.pais,
      ciudad: zona,
      moneda: p.moneda,
      en,
    });
    if (
      rige?.ciudad?.trim().toLowerCase() === zona &&
      rige.modalidad === 'prepago' &&
      rige.regla.tipo === 'porcentaje' &&
      rige.regla.pb > 0
    )
      fijas.set(zona, rige.regla.pb);
  }
  const paises = new Set(
    lista
      .filter((p) => !p.ciudad && p.pais !== '*' && p.prioridad >= PRIORIDAD_COMISION_GENERAL_FIJA)
      .map((p) => p.pais),
  );
  for (const pais of paises) {
    const { results: zonas } = await db
      .prepare('SELECT id, moneda FROM zonas WHERE pais = ?')
      .bind(pais)
      .all<{ id: string; moneda: string }>();
    for (const z of zonas) {
      const zona = z.id.trim().toLowerCase();
      if (fijas.has(zona)) continue;
      const rige = elegirPolitica(lista, {
        servicio: 'food',
        tipoCuenta: 'restaurante',
        pais,
        ciudad: zona,
        moneda: z.moneda,
        en,
      });
      if (
        rige &&
        !rige.ciudad &&
        rige.prioridad >= PRIORIDAD_COMISION_GENERAL_FIJA &&
        rige.modalidad === 'prepago' &&
        rige.regla.tipo === 'porcentaje' &&
        rige.regla.pb > 0
      )
        fijas.set(zona, rige.regla.pb);
    }
  }
  // C-COMISION-VE-POR-DEFECTO: las zonas de un país con comisión por defecto que no tienen NINGUNA
  // regla (ni suya ni del país) toman esa comisión, fija, también las que se creen después.
  for (const pais of Object.keys(COMISION_COMERCIO_POR_DEFECTO)) {
    const { results: zonas } = await db
      .prepare('SELECT id, moneda FROM zonas WHERE pais = ?')
      .bind(pais)
      .all<{ id: string; moneda: string }>();
    for (const z of zonas) {
      const zona = z.id.trim().toLowerCase();
      if (fijas.has(zona)) continue;
      const pb = comisionComercioPorDefecto(pais, zona);
      if (pb === null) continue;
      const rige = elegirPolitica(lista, {
        servicio: 'food',
        tipoCuenta: 'restaurante',
        pais,
        ciudad: zona,
        moneda: z.moneda,
        en,
      });
      if (!rige) fijas.set(zona, pb);
    }
  }
  return fijas;
}

/** La comisión fija de una zona (null = la zona sigue el 10/13). */
export const fijaDeZona = (fijas: Map<string, number>, zona: unknown) =>
  typeof zona === 'string' ? (fijas.get(zona.trim().toLowerCase()) ?? null) : null;

/**
 * C-COMISION-10-13: la comisión que rige para un comercio (10 % sus tres primeros meses, 13 %
 * después). Un comercio que no existe se trata como recién llegado (10 %), nunca como gratis.
 * C-COMISION-ZONA-FIJA: si su zona tiene comisión fija, esa rige desde el primer día.
 */
export async function comisionDelComercio(
  db: D1Database,
  restauranteId: string,
  momento: Date = new Date(),
): Promise<ComisionRestaurante & { desde: string | null }> {
  const r = await db
    .prepare('SELECT aprobado_en, creado_en, zona_id FROM restaurantes WHERE id = ?')
    .bind(restauranteId)
    .first<{ aprobado_en: string | null; creado_en: string | null; zona_id: string | null }>();
  const desde = inicioComisionRestaurante(r?.aprobado_en, r?.creado_en);
  const fija = fijaDeZona(
    await comisionesFijasPorZona(db, momento.toISOString().slice(0, 19).replace('T', ' ')),
    r?.zona_id,
  );
  return { ...comisionRestaurante(desde, momento, fija), desde };
}

/** Lee la fecha de un pedido para recalcular con la comisión que regía cuando se pidió. */
export function momentoDelPedido(creadoEn: unknown): Date {
  const t = typeof creadoEn === 'string' ? creadoEn.trim() : '';
  const d = new Date(/^\d{4}-\d{2}-\d{2} /.test(t) ? `${t.replace(' ', 'T')}Z` : t);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}
