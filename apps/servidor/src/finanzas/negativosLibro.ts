import { sqlTopeFlota } from '../flotaRegimen';
import { LIMITE_CREDITO_FABRICA } from '../senalesCredito';

/**
 * C-LIBRO-NEGATIVO-CON-CREDITO (27 dic 2026, autorizado por Richard; solo la alarma) — todos los países.
 * La ÚNICA regla de qué saldo bajo cero es un error del libro. La usan la conciliación del reloj
 * (`conciliarFinanzas`) y la pieza «libro» de la salud (`saludLibro`). No toca saldos, límites, comisiones
 * ni reservas: solo lee.
 *
 * El prepago de un conductor puede quedar bajo cero hasta su crédito (C-CREDITO-CONDUCTOR): es error solo
 * lo que pasa de ahí. Todo lo demás sigue siendo error desde el primer centavo: «reservado» y «punto», y el
 * prepago de quien no es conductor, de quien nunca tuvo saldo o de una moneda o un país sin crédito suyo.
 *
 * El tope NO es `sqlLimiteCredito`: ese dice si puede endeudarse HOY y baja a cero por un retiro pendiente,
 * una señal grave, un regalo en revisión, la pausa de la flota o al cambiar de ciudad, aunque la deuda se haya
 * hecho bien ayer. Aquí se pregunta hasta dónde se le PUDO prestar:
 * - Ciudad: el mayor límite entre las suyas (donde está, su base, donde se registró y donde ha hecho viajes) de
 *   ese país y esa moneda. Si el equipo lo bajó DESPUÉS de su último cargo, vale al menos el de fábrica: el
 *   límite viejo no se guarda.
 * - Flota: el tope por carro si está en una, o si salió de ella después de su último cargo.
 */
const CONDUCTOR = 'EXISTS (SELECT 1 FROM repartidores nd WHERE nd.usuario_id = n.cuenta_id)';
const deFabrica = () => `CASE WHEN n.moneda = 'USD' THEN ${LIMITE_CREDITO_FABRICA} ELSE 0 END`;
/** Cuándo se endeudó por última vez: el último cargo a ese saldo. */
const ULTIMO_CARGO = `(SELECT MAX(nu.creado_en) FROM libro nu WHERE nu.cuenta_id = n.cuenta_id
    AND nu.bolsillo = 'prepago' AND nu.pais = n.pais AND nu.moneda = n.moneda AND nu.monto < 0)`;

/** El límite de la ciudad donde está hoy: lo barato, y alcanza para casi todos. */
const topeHoy = () => `COALESCE((SELECT COALESCE(hc.limite, ${deFabrica()})
      FROM repartidores hd JOIN zonas z ON z.id = hd.zona_id AND z.pais = n.pais AND z.moneda = n.moneda
      LEFT JOIN credito_conductor_ciudad hc ON hc.zona_id = z.id
     WHERE hd.usuario_id = n.cuenta_id AND EXISTS (SELECT 1 FROM libro hp WHERE hp.cuenta_id = n.cuenta_id
       AND hp.bolsillo = 'prepago' AND hp.monto > 0)), 0)`;

const topeCiudad = () => `CASE WHEN EXISTS (SELECT 1 FROM libro np WHERE np.cuenta_id = n.cuenta_id
      AND np.bolsillo = 'prepago' AND np.monto > 0) THEN COALESCE((
    SELECT MAX(CASE WHEN nc.limite IS NULL THEN ${deFabrica()}
                    WHEN nc.actualizado_en >= ${ULTIMO_CARGO} THEN MAX(nc.limite, ${deFabrica()})
                    ELSE nc.limite END)
      FROM (SELECT zona_id FROM repartidores WHERE usuario_id = n.cuenta_id
            UNION SELECT zona_base_id FROM repartidores WHERE usuario_id = n.cuenta_id
            UNION SELECT zona_id FROM usuarios WHERE id = n.cuenta_id
            UNION SELECT zona_id FROM operaciones WHERE conductor_id = n.cuenta_id) nz
      CROSS JOIN zonas z ON z.id = nz.zona_id AND z.pais = n.pais AND z.moneda = n.moneda
      LEFT JOIN credito_conductor_ciudad nc ON nc.zona_id = z.id), 0) ELSE 0 END`;

// Se arman al usarlas, no al cargar: `flotaRegimen` importa el libro y el libro importa esta pieza.
const topeDeFlota = () => `CASE WHEN EXISTS (
      SELECT 1 FROM (SELECT socio_id FROM flota_socio WHERE usuario_id = n.cuenta_id
                     UNION SELECT socio_id FROM flota_altas WHERE usuario_id = n.cuenta_id AND accion = 'baja'
                       AND creado_en >= ${ULTIMO_CARGO}) nf
      CROSS JOIN socios_flota ns ON ns.id = nf.socio_id
      CROSS JOIN zonas z ON z.id = ns.zona_id AND z.pais = n.pais AND z.moneda = n.moneda)
    THEN ${sqlTopeFlota('n.moneda')} ELSE 0 END`;

export type SaldoNegativo = {
  cuenta: string;
  bolsillo: string;
  pais: string;
  moneda: string;
  saldo: number;
  /** Hasta cuánto bajo cero está permitido (el crédito de un conductor; 0 en todo lo demás). */
  tope: number;
};

/**
 * Los saldos bajo cero de esos bolsillos, con lo que cada uno tiene permitido. UNA pasada por el libro,
 * como antes: el crédito se busca solo para los prepagos que ya salieron negativos.
 * Y sus viajes, sus cargos y su flota, solo para quien pasa del límite de su ciudad de hoy.
 */
export async function saldosNegativos(
  db: D1Database,
  bolsillos: readonly string[],
): Promise<SaldoNegativo[]> {
  const { results } = await db
    .prepare(
      `SELECT n.cuenta_id AS cuenta, n.bolsillo, n.pais, n.moneda, n.s AS saldo,
              CASE WHEN n.bolsillo <> 'prepago' OR NOT ${CONDUCTOR} THEN 0
                   WHEN n.s >= -${topeHoy()} THEN ${topeHoy()}
                   ELSE MAX(${topeCiudad()}, ${topeDeFlota()}) END AS tope
         FROM (SELECT cuenta_id, bolsillo, pais, moneda, SUM(monto) AS s FROM libro
                WHERE bolsillo IN (${bolsillos.map(() => '?').join(', ')})
                GROUP BY cuenta_id, bolsillo, pais, moneda HAVING s < 0) n`,
    )
    .bind(...bolsillos)
    .all<SaldoNegativo>();
  return results.map((r) => ({ ...r, saldo: Number(r.saldo), tope: Number(r.tope ?? 0) }));
}

/** Los que mira la pieza «libro» de la salud. */
export const BOLSILLOS_LIBRO = ['prepago', 'punto', 'reservado'] as const;

/** Los que de verdad son un error: pasan de lo permitido. */
export const erroresDelLibro = (negativos: readonly SaldoNegativo[]) =>
  negativos.filter(
    (n) => (BOLSILLOS_LIBRO as readonly string[]).includes(n.bolsillo) && n.saldo < -n.tope,
  );
