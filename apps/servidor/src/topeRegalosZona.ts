import type { Env } from './env';
import { esDueno } from './accesoInterno';
import { alerta } from './regalosDivoox';
import { leerRegalosComercio } from './regaloComercio';
import { leerRegalosConductorNuevo } from './saldoConductores';
import { listarReglas } from './saldoRegalos';
import { TIPOS_CUPO, leerCupos } from './cuposCampana';
import { ErrorDatos } from './validar';

/**
 * C-REGALOS-TOPE-ZONA (9 dic 2026, orden de Richard por Gerencia, tras la bola de nieve de los 5 USD
 * de Guayana) — todos los países, por zona. Los programas de regalo de una zona (bienvenida y
 * fidelidad de los clientes, arranque de los conductores, bienvenida de los comercios y los cupos de
 * campaña) NO se encienden, ni suben su presupuesto, su tope del día o su monto, sin la firma del
 * superadmin DUEÑO (los correos de `ADMIN_CORREOS`), con su motivo en la auditoría. Tampoco una zona
 * en dólares puede quedar por encima de 100 USD de presupuesto, sumando sus programas encendidos, ni
 * de 25 USD al día sin esa firma. Apagar o bajar nunca pide firma. Al llegar al 80 % de su
 * presupuesto, cada programa avisa una vez en la campana del superadmin.
 */
export const TOPE_REGALOS_ZONA = { moneda: 'USD', presupuesto: 10_000, diario: 2_500 } as const;
/** Desde qué parte del presupuesto gastado avisa la campana (en tantos por ciento). */
export const AVISO_REGALO_PCT = 80;

export const PROGRAMAS_REGALO = [
  'clientes_bienvenida',
  'clientes_fidelidad',
  'conductor_nuevo',
  'comercio_nuevo',
  'campana_clientes',
  'campana_motos',
  'campana_autos',
] as const;
export type ProgramaRegalo = (typeof PROGRAMAS_REGALO)[number];

/** Cómo queda un programa: lo que decide cuánto puede regalar. */
export type EstadoPrograma = {
  activo: boolean;
  monto: number;
  presupuesto: number;
  /** El tope de 24 horas. null = no tiene: en el peor día puede regalar todo su presupuesto. */
  diario: number | null;
  moneda: string;
};

export type ProgramaZona = EstadoPrograma & {
  programa: ProgramaRegalo;
  zonaId: string;
  gastado: number;
  gastado24h: number | null;
};

/** Lo más que un programa puede regalar en un día: su tope, o todo su presupuesto si no lo tiene. */
export const diarioEfectivo = (e: EstadoPrograma) =>
  e.diario == null ? e.presupuesto : Math.min(e.diario, e.presupuesto);

export type DecisionTope = { firma: boolean; motivos: string[] };

/**
 * ¿Este cambio pide la firma del dueño? Pura: recibe cómo estaba el programa (null si nace), cómo
 * queda y los OTROS programas de la misma zona. Apagar, o dejarlo apagado, nunca pide firma.
 */
export function decidirTope(
  antes: EstadoPrograma | null,
  despues: EstadoPrograma,
  otros: readonly EstadoPrograma[],
): DecisionTope {
  if (!despues.activo) return { firma: false, motivos: [] };
  const motivos: string[] = [];
  if (!antes?.activo) motivos.push('enciende');
  else {
    if (despues.presupuesto > antes.presupuesto) motivos.push('sube_presupuesto');
    if (diarioEfectivo(despues) > diarioEfectivo(antes)) motivos.push('sube_diario');
    if (despues.monto > antes.monto) motivos.push('sube_monto');
  }
  if (despues.moneda.toUpperCase() === TOPE_REGALOS_ZONA.moneda) {
    const activos = [...otros.filter((o) => o.activo), despues].filter(
      (o) => o.moneda.toUpperCase() === TOPE_REGALOS_ZONA.moneda,
    );
    const total = activos.reduce((s, o) => s + o.presupuesto, 0);
    const dia = activos.reduce((s, o) => s + diarioEfectivo(o), 0);
    if (total > TOPE_REGALOS_ZONA.presupuesto) motivos.push('zona_presupuesto');
    if (dia > TOPE_REGALOS_ZONA.diario) motivos.push('zona_diario');
  }
  return { firma: motivos.length > 0, motivos };
}

/** Todos los programas de regalo de una zona (o de todas), con lo gastado. Solo lee. */
export async function programasDeRegalo(db: D1Database, zonaId?: string): Promise<ProgramaZona[]> {
  const [reglas, conductores, comercios, zonas] = await Promise.all([
    listarReglas(db),
    leerRegalosConductorNuevo(db),
    leerRegalosComercio(db),
    db
      .prepare('SELECT id, moneda FROM zonas LIMIT 500')
      .all<{ id: string; moneda: string | null }>()
      .then((r) => new Map(r.results.map((z) => [z.id, (z.moneda ?? 'USD').toUpperCase()]))),
  ]);
  const monedaDe = (z: string) => zonas.get(z) ?? 'USD';
  const lista: ProgramaZona[] = [];
  for (const r of reglas)
    lista.push({
      programa: r.tipo === 'bienvenida' ? 'clientes_bienvenida' : 'clientes_fidelidad',
      zonaId: r.zonaId,
      activo: r.encendida,
      monto: r.monto,
      presupuesto: r.presupuesto,
      diario: r.tipo === 'bienvenida' ? r.topeDiario : null,
      // El Saldo Divoox de los clientes es siempre en dólares.
      moneda: 'USD',
      gastado: r.gastado,
      gastado24h: r.tipo === 'bienvenida' ? r.entregadoHoy : null,
    });
  for (const g of conductores)
    lista.push({
      programa: 'conductor_nuevo',
      zonaId: g.zonaId,
      activo: g.activo,
      monto: g.monto,
      presupuesto: g.presupuesto,
      diario: g.topeDiario,
      moneda: monedaDe(g.zonaId),
      gastado: g.dado,
      gastado24h: g.dadoUltimas24h,
    });
  for (const g of comercios)
    lista.push({
      programa: 'comercio_nuevo',
      zonaId: g.zonaId,
      activo: g.activo,
      monto: g.monto,
      presupuesto: g.presupuesto,
      diario: g.topeDiario,
      moneda: monedaDe(g.zonaId),
      gastado: g.dado,
      gastado24h: g.dadoUltimas24h,
    });
  const conCupos = zonaId
    ? [zonaId]
    : (
        await db
          .prepare('SELECT DISTINCT zona_id FROM campana_cupos LIMIT 200')
          .all<{ zona_id: string }>()
      ).results.map((f) => f.zona_id);
  for (const z of conCupos)
    for (const k of await leerCupos(db, z))
      lista.push({
        programa: programaDeCupo(k.tipo),
        zonaId: z,
        activo: k.encendido,
        monto: k.monto,
        presupuesto: k.monto * k.cupo,
        diario: null,
        moneda: 'USD',
        gastado: k.monto * k.dados,
        gastado24h: null,
      });
  return zonaId ? lista.filter((p) => p.zonaId === zonaId) : lista;
}

/** Lo que guarda la auditoría cuando el dueño firma (nombre, motivo, qué cambió y por qué pedía firma). */
export type FirmaTope = {
  programa: ProgramaRegalo;
  zonaId: string;
  motivos: string[];
  motivo: string;
  despues: EstadoPrograma;
};

/**
 * La compuerta: antes de guardar un programa de regalo. Si el cambio no pide firma, devuelve null.
 * Si la pide y quien guarda no es el dueño, frena con 403 (`firma_dueno`). Si es el dueño, exige
 * el motivo (`motivo_dueno`) y devuelve lo que se anota en la auditoría DESPUÉS de guardar.
 */
export async function exigirFirmaTope(
  env: Pick<Env, 'ADMIN_CORREOS'>,
  db: D1Database,
  quien: { correo: string },
  p: { programa: ProgramaRegalo; zonaId: string; despues: EstadoPrograma; motivo?: string | null },
): Promise<FirmaTope | null> {
  const todos = await programasDeRegalo(db, p.zonaId);
  const antes = todos.find((x) => x.programa === p.programa) ?? null;
  const otros = todos.filter((x) => x.programa !== p.programa);
  const d = decidirTope(antes, p.despues, otros);
  if (!d.firma) return null;
  if (!esDueno(env, quien.correo))
    throw new ErrorDatos(
      'Encender o subir un regalo, o pasar de 100 USD por zona (25 USD al día), lo firma solo el dueño de Divoox. Pídeselo.',
      undefined,
      403,
      'firma_dueno',
    );
  const motivo = (p.motivo ?? '').trim();
  if (motivo.length < 5)
    throw new ErrorDatos(
      'Escribe el motivo de este regalo: queda en la auditoría con tu nombre.',
      'motivo',
      422,
      'motivo_dueno',
    );
  return {
    programa: p.programa,
    zonaId: p.zonaId,
    motivos: d.motivos,
    motivo,
    despues: p.despues,
  };
}

/** La fila de la auditoría de la firma del dueño (después de guardar). */
export async function anotarFirmaTope(db: D1Database, actorId: string, f: FirmaTope | null) {
  if (!f) return;
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, NULL, ?)',
    )
    .bind(actorId, 'regalo_tope_firma', `${f.programa}:${f.zonaId}`, JSON.stringify(f))
    .run();
}

export const NOMBRE_PROGRAMA: Record<'es' | 'en', Record<ProgramaRegalo, string>> = {
  es: {
    clientes_bienvenida: 'Bienvenida de clientes',
    clientes_fidelidad: 'Fidelidad de clientes',
    conductor_nuevo: 'Arranque de conductores',
    comercio_nuevo: 'Bienvenida de comercios',
    campana_clientes: 'Cupos de campaña: clientes',
    campana_motos: 'Cupos de campaña: motos',
    campana_autos: 'Cupos de campaña: autos',
  },
  en: {
    clientes_bienvenida: 'Customer welcome',
    clientes_fidelidad: 'Customer loyalty',
    conductor_nuevo: 'Driver starter',
    comercio_nuevo: 'Merchant welcome',
    campana_clientes: 'Campaign spots: customers',
    campana_motos: 'Campaign spots: motorcycles',
    campana_autos: 'Campaign spots: cars',
  },
};

/** Para que el tipo de los cupos y el de los programas no se separen. */
export const programaDeCupo = (tipo: (typeof TIPOS_CUPO)[number]): ProgramaRegalo =>
  `campana_${tipo}`;

/**
 * La vuelta de cada hora: el programa encendido que ya gastó el 80 % de su presupuesto deja UN aviso
 * en la campana del superadmin (`alertas_regalo`, tipo `regalo_80`). La llave lleva el presupuesto:
 * si el dueño lo sube, al volver al 80 % avisa otra vez. Escribe solo cuando hay aviso nuevo.
 */
export async function avisarRegalosAl80(db: D1Database): Promise<number> {
  const lista = await programasDeRegalo(db);
  let nuevos = 0;
  for (const p of lista) {
    if (!p.activo || p.presupuesto <= 0) continue;
    if (p.gastado * 100 < p.presupuesto * AVISO_REGALO_PCT) continue;
    const llave = `${p.programa}:${p.zonaId}:${p.presupuesto}`;
    const ya = await db
      .prepare("SELECT 1 FROM alertas_regalo WHERE tipo = 'regalo_80' AND codigo = ? LIMIT 1")
      .bind(llave)
      .first();
    if (ya) continue;
    await alerta(db, {
      tipo: 'regalo_80',
      codigo: llave,
      detalle: `${p.zonaId} · ${NOMBRE_PROGRAMA.es[p.programa]}: gastó ${Math.round((p.gastado * 100) / p.presupuesto)} % de su presupuesto.`,
    });
    nuevos++;
  }
  return nuevos;
}
