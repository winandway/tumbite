import { zonaDeLaFichaSql } from './cuentaPais';
/**
 * C-TICKET-CUENTA (2 dic 2026) — todos los países. Arriba de cada ticket, la cuenta de Divoox que
 * coincide con quien escribió: primero la cuenta enlazada al ticket, después por correo y después por
 * celular. Se calcula AL LEER (nada se escribe al mirar), así que se pone al día sola: si la persona
 * se registra después de escribir, el ticket lo muestra en la próxima lectura y lo marca con
 * «Ya creó su cuenta el …». El ticket nunca se cierra solo: eso lo decide Soporte.
 */
import { MONEDA_SALDO_DIVOOX } from '@tumbite/compartido';
import { saldoLibro } from './internacional/libro';
import { paisDelRepartidor } from './rutas/internacional';
import { saldoDeCliente } from './saldoCliente';

export type TipoCuenta = 'cliente' | 'conductor' | 'comercio' | 'gerente' | 'equipo';

export type CuentaDelTicket = {
  id: string;
  nombre: string;
  /** Lo que es la persona en Divoox (un Gerente de Zona también puede ser conductor o cliente). */
  tipos: TipoCuenta[];
  coincide: 'cuenta' | 'correo' | 'celular';
  correoConfirmado: boolean;
  telefonoVerificado: boolean;
  creado: string;
  ciudad: string | null;
  saldo: { monto: number; moneda: string } | null;
  /** La ficha en el panel, relativa a la dirección del superadmin (por ejemplo «/customers/<id>»). */
  ficha: string;
  /** Verdadero si la cuenta se creó DESPUÉS de que escribió: «Ya creó su cuenta el …». */
  creadaDespues: boolean;
};

type FilaCuenta = {
  id: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  rol: string;
  creado_en: string;
  correo_ok: string | null;
  telefono_ok: string | null;
  ciudad: string | null;
  gerente: number;
  restaurante_id: string | null;
};

const COLUMNAS = `u.id, u.nombre, u.correo, u.telefono, u.rol, u.creado_en,
  u.correo_confirmado_en AS correo_ok, u.telefono_verificado_en AS telefono_ok,
  (SELECT z.nombre FROM zonas z WHERE z.id = COALESCE(
     (SELECT ${zonaDeLaFichaSql('r', 'u')} FROM repartidores r WHERE r.usuario_id = u.id), u.zona_id)) AS ciudad,
  EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.usuario_id = u.id AND g.fin_en IS NULL) AS gerente,
  (SELECT re.id FROM restaurantes re WHERE re.dueno_id = u.id) AS restaurante_id
  FROM usuarios u`;

/** Los dígitos de un celular, para comparar «+58 412-865 0807» con «04128650807». */
export const digitosCelular = (x: string | null | undefined) => String(x ?? '').replace(/\D/g, '');

/** Mismo celular: las dos terminan igual en sus últimos diez dígitos (o siete, si son cortos). */
export function mismoCelular(a: string | null | undefined, b: string | null | undefined) {
  const x = digitosCelular(a);
  const y = digitosCelular(b);
  if (x.length < 7 || y.length < 7) return false;
  const n = Math.min(10, x.length, y.length);
  return x.slice(-n) === y.slice(-n);
}

export function tiposDeCuenta(f: { rol: string; gerente: number | boolean }): TipoCuenta[] {
  const base: TipoCuenta =
    f.rol === 'repartidor'
      ? 'conductor'
      : f.rol === 'restaurante'
        ? 'comercio'
        : f.rol === 'admin'
          ? 'equipo'
          : 'cliente';
  return Number(f.gerente) ? ['gerente', base] : [base];
}

function fichaDe(f: FilaCuenta, tipos: TipoCuenta[]): string {
  if (f.rol === 'repartidor') return `/verifications/${f.id}`;
  if (f.rol === 'restaurante' && f.restaurante_id) return `/restaurants/${f.restaurante_id}`;
  if (f.rol === 'admin') return `/team/${f.id}`;
  if (tipos.includes('gerente') && f.rol !== 'cliente') return '/zone-managers';
  return `/customers/${f.id}`;
}

async function saldoDe(db: D1Database, f: FilaCuenta) {
  if (f.rol === 'repartidor') {
    const { pais, moneda } = await paisDelRepartidor(db, f.id);
    return { monto: await saldoLibro(db, f.id, 'prepago', pais, moneda), moneda };
  }
  if (f.rol === 'cliente')
    return { monto: await saldoDeCliente(db, f.id), moneda: MONEDA_SALDO_DIVOOX };
  return null;
}

/** La cuenta que coincide con el ticket, o null si la persona todavía no tiene cuenta. */
export async function cuentaDelTicket(
  db: D1Database,
  t: { usuario_id?: string | null; correo: string; telefono: string; creado_en: string },
): Promise<CuentaDelTicket | null> {
  let fila: FilaCuenta | null = null;
  let coincide: CuentaDelTicket['coincide'] = 'cuenta';
  if (t.usuario_id)
    fila = await db.prepare(`SELECT ${COLUMNAS} WHERE u.id = ?`).bind(t.usuario_id).first();
  if (!fila && t.correo.trim()) {
    coincide = 'correo';
    fila = await db
      .prepare(`SELECT ${COLUMNAS} WHERE u.correo = ? COLLATE NOCASE`)
      .bind(t.correo.trim())
      .first();
  }
  const cel = digitosCelular(t.telefono);
  if (!fila && cel.length >= 7) {
    coincide = 'celular';
    // Primero se acota por los últimos cuatro dígitos y después se compara en serio.
    const { results } = await db
      .prepare(`SELECT ${COLUMNAS} WHERE u.telefono LIKE ? ORDER BY u.creado_en LIMIT 20`)
      .bind(`%${cel.slice(-4)}`)
      .all<FilaCuenta>();
    fila = results.find((r) => mismoCelular(r.telefono, cel)) ?? null;
  }
  if (!fila) return null;
  const tipos = tiposDeCuenta(fila);
  return {
    id: fila.id,
    nombre: fila.nombre,
    tipos,
    coincide,
    correoConfirmado: Boolean(fila.correo_ok),
    telefonoVerificado: Boolean(fila.telefono_ok),
    creado: fila.creado_en,
    ciudad: fila.ciudad,
    saldo: await saldoDe(db, fila).catch(() => null),
    ficha: fichaDe(fila, tipos),
    creadaDespues: fila.creado_en > t.creado_en,
  };
}
