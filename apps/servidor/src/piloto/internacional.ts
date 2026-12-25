// Exclusivo del ensayo. Global acepta referencias sintéticas del servidor, nunca tokens nacionales.
type Pais = 'CO' | 'VE';
type Origen = {
  globalId: string;
  revision: number;
  pais: Pais;
  vence: number;
};
const invalida = () => new Error('Operación de ensayo no disponible');

export function validarOrigenEnsayo(global: D1Database, ahora: () => number = Date.now) {
  return async (referencia: string) => {
    if (typeof referencia !== 'string' || !/^[a-f0-9]{64}$/.test(referencia)) return null;
    const u = await global
      .prepare(
        `SELECT d.identidad AS globalId, d.pais, d.revision, s.vence
        FROM piloto_sesiones_origen s
        JOIN piloto_directorio d ON d.identidad=s.identidad AND d.revision=s.revision
        JOIN piloto_residencias r ON r.identidad=d.identidad
        WHERE s.referencia=? AND s.revocada=0 AND d.activo=1
          AND ((d.pais='VE' AND r.territorio='VE-CAR') OR (d.pais='CO' AND r.territorio='CO-MAG'))
          AND (SELECT MAX(version) FROM piloto_versiones WHERE destino='divoox-global-pruebas')=1
          AND (SELECT COUNT(*) FROM piloto_servicios WHERE pais<>d.pais AND activo=1)=2`,
      )
      .bind(referencia)
      .first<Origen>();
    const t = ahora();
    if (
      !u?.globalId ||
      !Number.isSafeInteger(u.revision) ||
      u.revision < 1 ||
      !Number.isSafeInteger(t) ||
      !Number.isSafeInteger(u.vence) ||
      u.vence <= t
    )
      return null;
    return { ...u, rol: 'cliente' as const };
  };
}

// La sesión local se confirma en el país de operación. La visita se verifica por el
// canal del piloto. Ningún adaptador recibe la base de un país ajeno.
type Acceso = { globalId: string; paisServicio: Pais; rol: 'cliente' };
type Consultar = (token: string) => Promise<Acceso>;
export function destinoEnsayo(
  pais: Pais,
  consultar: Consultar,
  regionDisponible: () => Promise<boolean>,
  habilitado = false,
) {
  if (pais !== 'VE' && pais !== 'CO') throw invalida();
  const territorio = pais === 'VE' ? 'VE-CAR' : 'CO-MAG';
  const moneda = pais === 'VE' ? 'USD' : 'COP';
  return async (token: string, region: string) => {
    if (!habilitado || region !== territorio || !token) throw invalida();
    const validar = async () => {
      const u = await consultar(token);
      if (!u.globalId || u.rol !== 'cliente' || u.paisServicio !== pais) throw invalida();
      return u.globalId;
    };
    try {
      const globalId = await validar();
      if (!(await regionDisponible()) || (await validar()) !== globalId) throw invalida();
      return { globalId, paisServicio: pais, territorio, moneda, comercial: false as const };
    } catch {
      throw invalida();
    }
  };
}
