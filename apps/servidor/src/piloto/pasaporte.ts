import { nuevoToken, sha256 } from '../cripto';

// Prototipo interno sin rutas HTTP. El emisor consulta al servidor de origen, nunca
// acepta una identidad, un rol o un país de residencia declarados por el cliente.
type Pais = 'VE' | 'CO';
type Identidad = { revision: number; globalId: string; rol: string; pais: Pais; vence: number };
type ValidarOrigen = (referencia: string) => Promise<Identidad | null>;
export const esquemaPasaporte = `CREATE TABLE IF NOT EXISTS piloto_pases (
 huella TEXT PRIMARY KEY NOT NULL,
 identidad TEXT NOT NULL, revision INTEGER NOT NULL,
 referencia TEXT NOT NULL,
 origen TEXT NOT NULL CHECK(origen IN ('VE','CO')),
 destino TEXT NOT NULL CHECK(destino IN ('VE','CO') AND destino<>origen),
 vence INTEGER NOT NULL,
 usado INTEGER NOT NULL DEFAULT 0 CHECK(usado IN (0,1))
)`;
const invalido = () => new Error('Pase no disponible');
const paisValido = (p: string) => p === 'VE' || p === 'CO';

export function pasaportePiloto(
  global: D1Database,
  validar: ValidarOrigen,
  ahora: () => number = Date.now,
) {
  return {
    async emitir(referencia: string, destino: Pais) {
      // Referencia interna opaca a una sesión. Nunca guardar el token de acceso original.
      if (!/^[a-f0-9]{64}$/.test(referencia) || !paisValido(destino)) throw invalido();
      const u = await validar(referencia);
      const t = ahora();
      if (
        !u ||
        !u.globalId ||
        !Number.isSafeInteger(u.revision) ||
        u.revision < 1 ||
        u.rol !== 'cliente' ||
        !paisValido(u.pais) ||
        u.pais === destino ||
        !Number.isSafeInteger(u.vence) ||
        u.vence <= t
      )
        throw invalido();
      const pase = nuevoToken();
      const emitido = await global
        .prepare(
          `INSERT INTO piloto_pases(huella,identidad,referencia,origen,destino,vence,revision)
          SELECT ?1,?2,?3,?4,?5,?6,?8 WHERE
          (SELECT COUNT(*) FROM piloto_pases WHERE identidad=?2 AND vence>?7)<3`,
        )
        .bind(
          await sha256(pase),
          u.globalId,
          referencia,
          u.pais,
          destino,
          Math.min(t + 60000, u.vence),
          t,
          u.revision,
        )
        .run();
      if (emitido.meta.changes !== 1) throw invalido();
      return pase;
    },
    async canjear(pase: string, destino: Pais, referencia?: string) {
      if (!paisValido(destino) || !/^[a-zA-Z0-9_-]{43}$/.test(pase)) throw invalido();
      // Una sola modificación condicional evita aceptar el mismo pase dos veces.
      const fila = await global
        .prepare(
          'UPDATE piloto_pases SET usado=1 WHERE huella=? AND destino=? AND usado=0 AND vence>? AND (?4 IS NULL OR referencia=?4) RETURNING revision,identidad,referencia,origen,vence',
        )
        .bind(await sha256(pase), destino, ahora(), referencia ?? null)
        .first<{
          revision: number;
          identidad: string;
          referencia: string;
          origen: string;
          vence: number;
        }>();
      if (!fila) throw invalido();
      const u = await validar(fila.referencia);
      const t = ahora();
      if (
        !u ||
        u.globalId !== fila.identidad ||
        u.revision !== fila.revision ||
        u.pais !== fila.origen ||
        u.rol !== 'cliente' ||
        !Number.isSafeInteger(u.vence) ||
        u.vence <= t ||
        fila.vence <= t
      )
        throw invalido();
      return { globalId: u.globalId, paisServicio: destino, rol: 'cliente' as const };
    },
  };
}

// La base de destino solo conoce la huella del pase y su propia sesión.
// La referencia de origen permanece en el registro global.
export const esquemaVisitas = `CREATE TABLE IF NOT EXISTS piloto_sesiones (
 huella TEXT PRIMARY KEY NOT NULL,
 pase TEXT UNIQUE NOT NULL,
 destino TEXT NOT NULL CHECK(destino IN ('VE','CO')),
 vence INTEGER NOT NULL
)`;

export function visitasPiloto(
  global: D1Database,
  local: D1Database,
  pais: Pais,
  validar: ValidarOrigen,
  ahora: () => number = Date.now,
  canal?: (pase: string) => ReturnType<ReturnType<typeof pasaportePiloto>['canjear']>,
) {
  if (global === local) throw invalido();
  const flujo = pasaportePiloto(global, validar, ahora);
  return visitasEnDestino(
    local,
    pais,
    canal ?? ((pase) => flujo.canjear(pase, pais)),
    estadoEnGlobal(global, pais, validar, ahora),
    ahora,
  );
}

// La referencia del origen se queda en Global. El destino recibe solo el resultado.
export function estadoEnGlobal(
  global: D1Database,
  pais: Pais,
  validar: ValidarOrigen,
  ahora: () => number = Date.now,
) {
  return async (paseHash: string, referencia?: string) => {
    const pase = await global
      .prepare(
        'SELECT revision,referencia,identidad,origen FROM piloto_pases WHERE huella=? AND destino=? AND usado=1 AND vence>?',
      )
      .bind(paseHash, pais, ahora() - 15 * 60000)
      .first<{ revision: number; referencia: string; identidad: string; origen: string }>();
    if (!pase) throw invalido();
    const u = await validar(pase.referencia);
    const t = ahora();
    if (
      !u ||
      u.globalId !== pase.identidad ||
      u.revision !== pase.revision ||
      u.pais !== pase.origen ||
      u.rol !== 'cliente' ||
      !Number.isSafeInteger(u.vence) ||
      u.vence <= t ||
      (referencia !== undefined && referencia !== pase.referencia)
    )
      throw invalido();
    return { globalId: u.globalId, paisServicio: pais, rol: 'cliente' as const };
  };
}

type Consulta = (valor: string) => ReturnType<ReturnType<typeof pasaportePiloto>['canjear']>;
export function visitasEnDestino(
  local: D1Database,
  pais: Pais,
  canjear: Consulta,
  consultarGlobal: Consulta,
  ahora: () => number = Date.now,
) {
  if (!paisValido(pais)) throw invalido();
  return {
    async abrir(pase: string) {
      const inicio = ahora();
      const identidad = await canjear(pase);
      if (identidad.paisServicio !== pais || identidad.rol !== 'cliente') throw invalido();
      const token = nuevoToken();
      await local
        .prepare('INSERT INTO piloto_sesiones(huella,pase,destino,vence) VALUES(?,?,?,?)')
        .bind(await sha256(token), await sha256(pase), pais, inicio + 15 * 60000)
        .run();
      return token;
    },
    async consultar(token: string) {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) throw invalido();
      const huella = await sha256(token);
      const sesion = await local
        .prepare('SELECT pase,vence FROM piloto_sesiones WHERE huella=? AND destino=? AND vence>?')
        .bind(huella, pais, ahora())
        .first<{ pase: string; vence: number }>();
      if (!sesion) throw invalido();
      const u = await consultarGlobal(sesion.pase);
      if (
        u.paisServicio !== pais ||
        !u.globalId ||
        u.rol !== 'cliente' ||
        sesion.vence <= ahora() ||
        !(await local
          .prepare('SELECT 1 FROM piloto_sesiones WHERE huella=? AND destino=? AND vence>?')
          .bind(huella, pais, ahora())
          .first())
      )
        throw invalido();
      return { globalId: u.globalId, paisServicio: pais, rol: 'cliente' as const };
    },
    async cerrar(token: string) {
      await local
        .prepare('DELETE FROM piloto_sesiones WHERE huella=? AND destino=?')
        .bind(await sha256(token), pais)
        .run();
    },
  };
}

// Solo para el piloto. Una visita usa la referencia global después del canje.
// Conservarla durante toda la vida posible de la visita. Limpieza por tandas.
export async function limpiarPiloto(global: D1Database, local: D1Database, ahora = Date.now()) {
  if (!Number.isSafeInteger(ahora) || global === local) throw invalido();
  const visitas = await local
    .prepare(
      'DELETE FROM piloto_sesiones WHERE huella IN (SELECT huella FROM piloto_sesiones WHERE vence<=? LIMIT 100)',
    )
    .bind(ahora)
    .run();
  const pases = await global
    .prepare(
      'DELETE FROM piloto_pases WHERE huella IN (SELECT huella FROM piloto_pases WHERE (usado=0 AND vence<=?) OR (usado=1 AND vence<=?) LIMIT 100)',
    )
    .bind(ahora, ahora - 15 * 60000)
    .run();
  return { visitas: visitas.meta.changes, pases: pases.meta.changes };
}
