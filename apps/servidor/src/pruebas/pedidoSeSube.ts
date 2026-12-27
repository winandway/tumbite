import { expect, it } from 'vitest';
import { DOCUMENTOS_VEHICULO_PASAJEROS } from '@tumbite/compartido';
import { mundo } from './ayuda';
import { conductorDeMoto } from './conductorMoto';
import { subirA } from './motoVe';
import type { Env } from '../env';

/**
 * C-PEDIDO-SE-SUBE (26 dic 2026, Richard: «cuando a una persona se le pide un documento nuevamente,
 * queda atascada y no puede subir el otro documento») — todos los países. Con la app YA instalada, cada
 * pieza del vehículo que se pide de nuevo tiene que verse en el inicio y llevar a su botón «Tomar foto».
 * `tocar` repite lo que hace Driver 0.1.197 y 0.1.200 con lo que contesta el servidor.
 */
type Doc = { tipo: string; estado: string; motivo: string };
type Veh = { id: string; tipo: string; carroceria?: string; estado: string; documentos: Doc[] };
type Falta = {
  clave: string;
  quien: string;
  motivo?: string;
  noFrena?: boolean;
  vehiculoId?: string;
  vehiculoTipo?: string;
  pedido?: { clave: string; claves: string[] };
};
const PIEZAS = [
  'seguro',
  'registro',
  'vehiculo',
  'foto_frente',
  'foto_placa',
  'foto_interior',
  'foto_equipo_frio',
  'permiso_sanitario',
] as const;
export const VEHICULOS = {
  moto: { tipo: 'moto', carroceria: null },
  carro: { tipo: 'carro', carroceria: 'auto' },
  camion: { tipo: 'carro', carroceria: 'camion_mudanza' },
  motocarro: { tipo: 'moto', carroceria: 'motocarro' },
  motocarga: { tipo: 'moto', carroceria: 'motocarga' },
  scooter: { tipo: 'scooter', carroceria: null },
} as const;
const documentoDe = (clave: string) => (clave === 'vehiculo' ? 'foto_frente' : clave);

export async function escenarioPedido(
  como: keyof typeof VEHICULOS = 'camion',
  extra: Record<string, unknown> = {},
) {
  const m = mundo(extra, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cond = await conductorDeMoto(m, { lat: 25.7617, lng: -80.1918 });
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  const v = VEHICULOS[como];
  await m.DB.prepare('UPDATE vehiculos SET tipo = ?, carroceria = ? WHERE id = ?')
    .bind(v.tipo, v.carroceria ?? 'auto', cond.vehiculo)
    .run();
  const q = (sql: string, ...x: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...x)
      .run();
  const uno = async (sql: string) =>
    Number((await m.DB.prepare(sql).bind(cond.id).first<{ n: number }>())?.n);
  const conDocumento = (tipo: string, estado: string) =>
    q(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en) VALUES (?, ?, ?, 'doc', ?, datetime('now', '-9 days'))",
      `d-${tipo}-${Math.random()}`,
      cond.vehiculo,
      tipo,
      estado,
    );
  const pedir = (clave: string, bloquear = false) =>
    m.llamar(
      'POST',
      `/datos/admin/conductores/${cond.id}/kyc/pedido`,
      { clave, motivo: 'La foto salió borrosa', bloquear },
      admin.token,
    );
  const yo = (ruta: string) => m.llamar('GET', ruta, undefined, cond.token);
  const faltas = async () => (await yo('/datos/conductor/que-te-falta')).datos.faltas as Falta[];
  const pausas = () =>
    uno(
      'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
    );
  const abiertos = () =>
    uno(
      'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
    );
  /** Lo que ve quien toca el botón de la primera tarjeta: las filas con «Tomar foto» de esa pantalla. */
  const tocar = async () => {
    const f = (await faltas())[0];
    if (f?.clave !== 'vehiculo_rechazado' || f.quien === 'divoox')
      return { f, pantalla: null, botones: [] as Doc[] };
    const vehiculos = (await yo('/datos/conductor/vehiculos')).datos.vehiculos as Veh[];
    const perfil = (await yo('/datos/conductor/papeles')).datos.perfil as {
      documentosVehiculo?: Record<string, string[]>;
      nombres?: Record<string, Record<string, { es: string; en: string }>>;
    };
    const deLista = new Map(
      Object.entries(perfil.documentosVehiculo ?? DOCUMENTOS_VEHICULO_PASAJEROS),
    );
    const nombres = new Map(Object.entries(perfil.nombres ?? {}));
    const conBoton = (x: Veh, tipos: readonly string[]) =>
      [...new Set(tipos)]
        .map((t) => x.documentos.find((d) => d.tipo === t))
        .filter((d): d is Doc => d?.estado === 'rechazado');
    const tres = (x: Veh) => ['motocarro', 'motocarga'].includes(x.carroceria ?? '');
    if (f.vehiculoTipo === 'moto' || f.vehiculoTipo === 'carro') {
      // `AltaPasajeros`: el primero de ese tipo que no sea de tres ruedas, con la lista del país.
      const x = vehiculos.find((y) => y.tipo === f.vehiculoTipo && !tres(y));
      return {
        f,
        pantalla: 'alta',
        botones: x ? conBoton(x, deLista.get(x.tipo) ?? []) : [],
        nombres: nombres.get(f.vehiculoTipo) ?? {},
      };
    }
    // «Mi vehículo» del perfil: la lista del país y todo lo que tenga el vehículo.
    const x = vehiculos.find((y) => y.id === f.vehiculoId);
    return {
      f,
      pantalla: 'perfil',
      botones: x
        ? conBoton(x, [...(deLista.get(x.tipo) ?? []), ...x.documentos.map((d) => d.tipo)])
        : [],
    };
  };
  /** `leFaltaDelRegistro` de la app publicada: de ahí sale «Todavía no puedes conectarte». */
  const diceQueNoPuede = async () =>
    (await faltas()).some(
      (f) => f.quien === 'conductor' && !['desconectado', 'sin_saldo'].includes(f.clave),
    );
  const avisos = async () => {
    const { results } = await m.DB.prepare(
      'SELECT * FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid',
    )
      .bind(cond.id)
      .all<Record<string, unknown>>();
    return results;
  };
  return {
    ...{ m, env, admin, cond, q, uno, conDocumento, pedir, yo, faltas },
    ...{ pausas, abiertos, tocar, avisos, diceQueNoPuede },
  };
}

export function matriz(como: keyof typeof VEHICULOS) {
  for (const clave of PIEZAS)
    it(`${como}: ${clave}`, async () => {
      const tipo = documentoDe(clave);
      const s = await escenarioPedido(como);
      // Lo de antes puede estar aprobado, en revisión (así pide el robot) o no haber llegado nunca.
      for (const antes of ['aprobado', 'pendiente', null] as const) {
        await s.q(
          'DELETE FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo = ?',
          s.cond.vehiculo,
          tipo,
        );
        if (antes) await s.conDocumento(tipo, antes);
        expect((await s.pedir(clave)).estado).toBe(200);
        const r = await s.tocar();
        expect(r.f?.clave, `${antes}`).toBe('vehiculo_rechazado');
        expect(r.f?.motivo, 'la tarjeta dice la pieza y el motivo').toContain('salió borrosa');
        expect(r.f?.noFrena, 'sin pausa no lo frena').toBe(true);
        expect(await s.diceQueNoPuede(), 'puede trabajar: la app no le dice lo contrario').toBe(
          false,
        );
        const d = r.botones.find((x) => x.tipo === tipo);
        expect(d?.motivo, `con ${antes ?? 'nada'} antes`).toBe('La foto salió borrosa');
        // Y al subirla se cierra, y la tarjeta se va.
        const sube = await subirA(
          { m: s.m } as never,
          `/datos/conductor/vehiculos/${r.f?.vehiculoId}/documentos?tipo=${tipo}`,
          s.cond.token,
        );
        expect(sube.estado).toBe(201);
        expect(await s.abiertos()).toBe(0);
        expect((await s.faltas()).some((f) => f.pedido)).toBe(false);
      }
    });
}
