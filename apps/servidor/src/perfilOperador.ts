import { z } from 'zod';
import {
  bancoVenezuela,
  documentoVenezuela,
  errorDireccion,
  errorNombre,
  leerTelefono,
  nombrePropio,
  usaPagoMovil,
  zCorreoNuevo,
} from '@tumbite/compartido';
import { anotarAccion } from './agentes';
import type { Env } from './env';
import { guardarFoto } from './fotoLimpia';
import type { QuienOpera } from './gerentesOperaciones';
import { MAX_FOTO_BYTES, tipoReal } from './rutas/fotos';
import { nuevoId } from './cripto';
import { ErrorDatos } from './validar';

/**
 * C-OPERACIONES-PERFIL (8 dic 2026, Richard por la sesión del panel de gerentes) — todos los países;
 * el RIF y el pago móvil, solo donde el país usa pago móvil (Venezuela).
 *
 * - El alta del Gerente de Operaciones pide SOLO nombre y apellido, su WhatsApp de siempre y la ciudad.
 * - Lo demás lo llena él mismo en «Mi perfil», con la tarjeta «Completa tu perfil» y su avance
 *   (3 de 7): foto, foto de la cédula, foto del RIF, correo, dirección donde atiende, horario y su pago
 *   móvil para cobrar el saldo que vende.
 * - Nada de eso le impide entrar ni trabajar. Lo único que frena: VENDER SALDO sin pago móvil cargado,
 *   donde el país lo usa. Pagar efectivo, retiros, promos y registrar conductores siguen igual.
 * - El Gerente de Zona (lista y ficha) y el superadmin ven qué le falta a cada uno.
 */

export const PIEZAS_PERFIL = [
  'foto',
  'cedula',
  'rif',
  'correo',
  'direccion',
  'horario',
  'pagoMovil',
] as const;
export type PiezaPerfil = (typeof PIEZAS_PERFIL)[number];
export const FOTOS_PERFIL = ['foto', 'cedula', 'rif'] as const;
export type FotoPerfil = (typeof FOTOS_PERFIL)[number];

export const MENSAJE_VENDER_SIN_PAGO_MOVIL =
  'Para vender saldo, carga tu pago móvil en «Mi perfil». Lo demás lo puedes seguir haciendo.';

type FilaPerfil = {
  operador_id: string;
  agente_id: string;
  zona_id: string;
  foto: string | null;
  cedula_foto: string | null;
  rif_foto: string | null;
  correo: string | null;
  direccion: string | null;
  lat: number | null;
  lng: number | null;
  horario: string | null;
  pm_banco: string | null;
  pm_telefono: string | null;
  pm_documento: string | null;
  pm_titular: string | null;
  actualizado_en: string | null;
};

const columnaFoto = (tipo: FotoPerfil) =>
  tipo === 'foto' ? 'foto' : tipo === 'cedula' ? 'cedula_foto' : 'rif_foto';

/** La clave guardada de una de sus fotos. */
function claveFoto(f: FilaPerfil | null, tipo: FotoPerfil): string | null {
  if (!f) return null;
  return tipo === 'foto' ? f.foto : tipo === 'cedula' ? f.cedula_foto : f.rif_foto;
}

/** Lo que se le pide en su país (el RIF y el pago móvil, solo donde se usa pago móvil). */
export const piezasDelPais = (pais: string): PiezaPerfil[] =>
  PIEZAS_PERFIL.filter((p) => usaPagoMovil(pais) || (p !== 'rif' && p !== 'pagoMovil'));

function tiene(f: FilaPerfil | null, p: PiezaPerfil): boolean {
  if (!f) return false;
  switch (p) {
    case 'foto':
      return Boolean(f.foto);
    case 'cedula':
      return Boolean(f.cedula_foto);
    case 'rif':
      return Boolean(f.rif_foto);
    case 'correo':
      return Boolean(f.correo);
    case 'direccion':
      return Boolean(f.direccion);
    case 'horario':
      return Boolean(f.horario);
    case 'pagoMovil':
      return Boolean(f.pm_banco && f.pm_telefono && f.pm_documento && f.pm_titular);
  }
}

export type AvancePerfil = { hechos: number; total: number; faltan: PiezaPerfil[] };

/** «3 de 7» y lo que falta, en el orden en que se le pide. */
export function avancePerfil(f: FilaPerfil | null, pais: string): AvancePerfil {
  const piezas = piezasDelPais(pais);
  const faltan = piezas.filter((p) => !tiene(f, p));
  return { hechos: piezas.length - faltan.length, total: piezas.length, faltan };
}

export const filaPerfil = (db: D1Database, operadorId: string) =>
  db
    .prepare('SELECT * FROM operaciones_perfil WHERE operador_id = ?')
    .bind(operadorId)
    .first<FilaPerfil>();

/** La fila del alta (va en el mismo lote que la persona: la ciudad queda guardada desde el primer día). */
export const crearPerfil = (db: D1Database, operadorId: string, agenteId: string, zonaId: string) =>
  db
    .prepare(
      'INSERT OR IGNORE INTO operaciones_perfil (operador_id, agente_id, zona_id) VALUES (?, ?, ?)',
    )
    .bind(operadorId, agenteId, zonaId);

async function zonaDe(db: D1Database, zonaId: string) {
  const z = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ id: string; nombre: string; pais: string }>();
  if (!z) throw new ErrorDatos('Una de las ciudades no existe.', 'zonaId', 422);
  return z;
}

/** Los datos del perfil, sin las claves del almacén (solo si cada foto está o no). */
function datosDe(f: FilaPerfil | null, pais: string) {
  return {
    fotos: {
      foto: Boolean(f?.foto),
      cedula: Boolean(f?.cedula_foto),
      rif: Boolean(f?.rif_foto),
    },
    correo: f?.correo ?? null,
    direccion: f?.direccion ?? null,
    lat: f?.lat ?? null,
    lng: f?.lng ?? null,
    horario: f?.horario ?? null,
    pagoMovil:
      usaPagoMovil(pais) && f?.pm_banco
        ? {
            banco: f.pm_banco,
            bancoNombre: bancoVenezuela(f.pm_banco)?.nombre ?? f.pm_banco,
            telefono: f.pm_telefono,
            documento: f.pm_documento,
            titular: f.pm_titular,
          }
        : null,
    actualizadoEn: f?.actualizado_en ?? null,
  };
}

/** Lo que ve una persona de su perfil (el Gerente de Operaciones, en «Mi perfil»; el Gerente, en su ficha). */
export async function vistaPerfil(db: D1Database, operadorId: string, zonaGerente: string) {
  const f = await filaPerfil(db, operadorId);
  const zona = await zonaDe(db, f?.zona_id ?? zonaGerente);
  return {
    ciudad: { id: zona.id, nombre: zona.nombre },
    pais: zona.pais,
    pagoMovilDelPais: usaPagoMovil(zona.pais),
    datos: datosDe(f, zona.pais),
    avance: avancePerfil(f, zona.pais),
  };
}

/** Solo el Gerente de Operaciones llena «Mi perfil» (el Gerente de Zona tiene «Datos para mi equipo»). */
export function exigirOperador(a: QuienOpera): asserts a is QuienOpera & {
  operador: NonNullable<QuienOpera['operador']>;
} {
  if (!a.operador)
    throw new ErrorDatos(
      '«Mi perfil» es del Gerente de Operaciones. Tus datos van en «Datos para mi equipo».',
      undefined,
      403,
    );
}

export const esquemaPerfil = z.object({
  correo: z.union([zCorreoNuevo(), z.literal('')]).nullish(),
  direccion: z.string().trim().max(200).nullish(),
  lat: z.number().min(-90).max(90).nullish(),
  lng: z.number().min(-180).max(180).nullish(),
  horario: z.string().trim().max(120).nullish(),
  pagoMovil: z
    .object({
      banco: z.string().trim().max(10),
      telefono: z.string().trim().max(30),
      documento: z.string().trim().max(20),
      titular: z.string().trim().max(80),
    })
    .nullish(),
});
export type DatosPerfil = z.infer<typeof esquemaPerfil>;

const vacio = (t: string | null | undefined) => (t && t.trim() ? t.trim() : null);

/** Guarda lo que mandó (lo que no viene, no se toca). Cada casilla se valida con su tipo. */
export async function guardarPerfil(db: D1Database, a: QuienOpera, d: DatosPerfil): Promise<void> {
  exigirOperador(a);
  const op = a.operador;
  const actual = await filaPerfil(db, op.id);
  const zona = await zonaDe(db, actual?.zona_id ?? a.zona_id);
  const cambios = new Map<string, string | number | null>();
  if (d.correo !== undefined) cambios.set('correo', vacio(d.correo));
  if (d.direccion !== undefined) {
    const dir = vacio(d.direccion);
    if (dir) {
      const error = errorDireccion(dir, 'es');
      if (error) throw new ErrorDatos(error, 'direccion', 422);
    }
    cambios.set('direccion', dir ? dir.replace(/\s+/g, ' ') : null);
    cambios.set('lat', dir ? (d.lat ?? null) : null);
    cambios.set('lng', dir ? (d.lng ?? null) : null);
  }
  if (d.horario !== undefined) {
    const h = vacio(d.horario);
    if (h && h.replace(/[^\p{L}\p{N}]/gu, '').length < 3)
      throw new ErrorDatos('Escribe tu horario, por ejemplo los días y las horas.', 'horario', 422);
    cambios.set('horario', h);
  }
  if (d.pagoMovil !== undefined) {
    const pm = d.pagoMovil;
    if (pm && !usaPagoMovil(zona.pais))
      throw new ErrorDatos('En tu país no se cobra por pago móvil.', 'pagoMovil', 422);
    if (pm) {
      if (!bancoVenezuela(pm.banco)) throw new ErrorDatos('Elige tu banco.', 'pmBanco', 422);
      if (!leerTelefono(pm.telefono, zona.pais).ok)
        throw new ErrorDatos('Ese número no parece un teléfono válido.', 'pmTelefono', 422);
      const documento = documentoVenezuela(pm.documento);
      if (!documento)
        throw new ErrorDatos(
          'Escribe la cédula con su letra, por ejemplo V-12345678.',
          'pmDocumento',
          422,
        );
      const errorTitular = errorNombre(pm.titular, 'es', true);
      if (errorTitular) throw new ErrorDatos(errorTitular, 'pmTitular', 422);
      cambios.set('pm_banco', pm.banco);
      cambios.set('pm_telefono', pm.telefono.replace(/[^\d+]/g, ''));
      cambios.set('pm_documento', documento);
      cambios.set('pm_titular', nombrePropio(pm.titular));
    } else {
      for (const c of ['pm_banco', 'pm_telefono', 'pm_documento', 'pm_titular'])
        cambios.set(c, null);
    }
  }
  const columnas = [...cambios.keys()];
  if (!columnas.length) return;
  await db.batch([
    crearPerfil(db, op.id, a.id, zona.id),
    db
      .prepare(
        `UPDATE operaciones_perfil SET ${columnas.map((c) => `${c} = ?`).join(', ')},
           actualizado_en = datetime('now') WHERE operador_id = ?`,
      )
      .bind(...columnas.map((c) => cambios.get(c) ?? null), op.id),
  ]);
  await anotarAccion(db, a.id, 'operaciones_perfil', op.id, columnas.join(','));
}

/** Sube una de sus fotos (la suya, la de su cédula o la de su RIF). Privada: nunca va a un enlace público. */
export async function subirFotoPerfil(
  env: Env,
  db: D1Database,
  a: QuienOpera,
  tipo: FotoPerfil,
  bytes: Uint8Array,
) {
  exigirOperador(a);
  const op = a.operador;
  const actual = await filaPerfil(db, op.id);
  const zona = await zonaDe(db, actual?.zona_id ?? a.zona_id);
  if (tipo === 'rif' && !usaPagoMovil(zona.pais))
    throw new ErrorDatos('En tu país no se pide el RIF.', 'foto', 422);
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const formato = tipoReal(bytes);
  if (!formato) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  if (!env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const clave = `operaciones-perfil/${op.id}/${tipo}-${nuevoId()}`;
  await guardarFoto(env.BUCKET, clave, bytes, formato, { cacheControl: 'private, no-store' });
  const columna = columnaFoto(tipo);
  await db.batch([
    crearPerfil(db, op.id, a.id, zona.id),
    db
      .prepare(
        `UPDATE operaciones_perfil SET ${columna} = ?, actualizado_en = datetime('now') WHERE operador_id = ?`,
      )
      .bind(clave, op.id),
  ]);
  // La foto anterior no se deja suelta en el almacén.
  const anterior = claveFoto(actual, tipo);
  if (anterior && anterior !== clave) await env.BUCKET.delete(anterior).catch(() => undefined);
  await anotarAccion(db, a.id, 'operaciones_perfil', op.id, tipo);
}

/** La foto para quien puede verla (la persona misma o su Gerente de Zona): 404 si no hay. */
export async function servirFotoPerfil(
  env: Env,
  db: D1Database,
  operadorId: string,
  tipo: FotoPerfil,
) {
  const f = await filaPerfil(db, operadorId);
  const clave = claveFoto(f, tipo);
  const archivo = clave && env.BUCKET ? await env.BUCKET.get(clave) : null;
  if (!archivo) throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
}

/**
 * Lo único que el perfil frena: vender saldo sin pago móvil cargado, donde el país lo usa (el
 * conductor o el comercio le paga a su pago móvil). El Gerente de Zona no pasa por aquí.
 */
export async function exigirPagoMovilParaVender(db: D1Database, a: QuienOpera) {
  if (!a.operador) return;
  const f = await filaPerfil(db, a.operador.id);
  const zona = await zonaDe(db, f?.zona_id ?? a.zona_id);
  if (!usaPagoMovil(zona.pais) || tiene(f, 'pagoMovil')) return;
  throw new ErrorDatos(MENSAJE_VENDER_SIN_PAGO_MOVIL, 'pagoMovil', 409);
}

/** Avance de varios a la vez (la lista del Gerente y el superadmin). */
export async function avancesDe(db: D1Database, operadores: { id: string }[], pais: string) {
  const mapa = new Map<string, AvancePerfil>();
  if (!operadores.length) return mapa;
  const { results } = await db
    .prepare(
      `SELECT * FROM operaciones_perfil WHERE operador_id IN (${operadores.map(() => '?').join(',')})`,
    )
    .bind(...operadores.map((o) => o.id))
    .all<FilaPerfil>();
  const filas = new Map(results.map((f) => [f.operador_id, f]));
  for (const o of operadores) mapa.set(o.id, avancePerfil(filas.get(o.id) ?? null, pais));
  return mapa;
}
