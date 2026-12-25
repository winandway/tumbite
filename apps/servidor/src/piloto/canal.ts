// Prototipo de ensayo sin HTTP ni credenciales. La identidad y el remitente
// los entrega un adaptador de transporte confiable, nunca el cuerpo del cliente.
// No habilitar hasta disponer de autenticación externa del canal.
import { sha256 } from '../cripto';
import type { pasaportePiloto } from './pasaporte';

export const esquemaCanal = `CREATE TABLE IF NOT EXISTS piloto_intentos (
 actor TEXT NOT NULL, ventana INTEGER NOT NULL, total INTEGER NOT NULL,
 PRIMARY KEY(actor,ventana)
);
CREATE TABLE IF NOT EXISTS piloto_auditoria (
 ventana INTEGER NOT NULL, servicio TEXT NOT NULL, resultado TEXT NOT NULL, total INTEGER NOT NULL,
 PRIMARY KEY(ventana,servicio,resultado)
)`;
type Pais = 'VE' | 'CO';
type Servicio = { pais: Pais; sesion: string };
const denegado = () => new Error('Canal no disponible');

export function canalPiloto(
  global: D1Database,
  flujo: ReturnType<typeof pasaportePiloto>,
  destino: Pais,
  autenticar: () => Promise<Servicio | null>,
  reloj: () => number = Date.now,
) {
  return async (pase: string) => {
    const minuto = Math.floor(reloj() / 60000);
    const anotar = async (servicio: string, resultado: string) => {
      await global
        .prepare(
          `INSERT INTO piloto_auditoria(ventana,servicio,resultado,total) VALUES(?,?,?,1)
 ON CONFLICT(ventana,servicio,resultado) DO UPDATE SET total=total+1`,
        )
        .bind(minuto, servicio, resultado)
        .run();
    };
    const s = await autenticar().catch(() => null);
    if (!s || s.pais !== destino || !/^[a-f0-9]{64}$/.test(s.sesion)) {
      await anotar('desconocido', 'rechazado');
      throw denegado();
    }
    // El cupo de ensayo es por sesión autenticada y país, incluso si el pase es inválido.
    const actor = await sha256(destino + '-' + s.sesion);
    const intento = await global
      .prepare(
        `INSERT INTO piloto_intentos(actor,ventana,total) VALUES(?,?,1)
 ON CONFLICT(actor,ventana) DO UPDATE SET total=total+1 WHERE total<8 RETURNING total`,
      )
      .bind(actor, minuto)
      .first();
    if (!intento) {
      await anotar(destino, 'limite');
      throw denegado();
    }
    const acceso = await flujo.canjear(pase, destino, s.sesion).catch(() => null);
    await anotar(destino, acceso ? 'aceptado' : 'rechazado');
    if (!acceso) throw denegado();
    return acceso;
  };
}
