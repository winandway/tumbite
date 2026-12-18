/**
 * C-SALDO-CENTIMO (18 dic 2026, Gerencia): COPIA CONGELADA del cálculo de «/repartidor/saldo-prepago»
 * tal como estaba antes de juntar sus lecturas. Solo la usa saldoCentimo.test.ts para comparar, céntimo
 * a céntimo, la ruta de hoy contra esta. Nunca se cambia para que una prueba pase.
 */
import {
  CARRERAS_SALDO_BAJO,
  carrerasQueAlcanzan,
  esPagoACelular,
  perfilPasajeros,
} from '@tumbite/compartido';
import { agrupador } from '../agrupador';
import { estadoCredito } from '../creditoConductor';
import { comisionTipicaComida as comisionTipicaComidaDe } from '../internacional/cobroDirecto';
import { saldoLibro } from '../internacional/libro';
import { leerConfigPais } from '../internacional/paises';
import { minimoRecargaTarjeta } from '../internacional/recargas';

import { avisoVenceDeCuenta } from '../promoVenceZona';
import {
  regaloVigenteConductor,
  sentenciaHayRegaloPorVencer,
  vencerRegaloConductor,
} from '../regaloConductorVence';
import { porCobrarRegalos, regalosEnRevision } from '../regalosDivoox';
import { paisDelRepartidor } from '../rutas/internacional';
import { comisionTipicaMoto } from '../rutas/viajesPasajero';
import { saldoEnRevisionDeConductor } from '../saldoCliente';
import { cargasDeConductor } from '../saldoConductores';

export async function saldoPrepagoReferencia(
  db: D1Database,
  usuarioId: string,
  idioma: 'es' | 'en',
) {
  const u = { id: usuarioId };
  // C-BASE-CARGA (18 dic 2026): eran 20 llamadas a la base una detrás de otra; lo que no depende de
  // otra cosa se pide a la vez y sale junto (agrupador.ts). Mismas piezas, misma respuesta.
  const lote = agrupador(db);
  const [{ pais, moneda }, zona, porVencer] = await Promise.all([
    paisDelRepartidor(lote, u.id),
    lote
      .prepare(
        'SELECT COALESCE(r.zona_id, u.zona_id) AS id FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?',
      )
      .bind(u.id)
      .first<{ id: string | null }>(),
    sentenciaHayRegaloPorVencer(lote, u.id).first<{ hay: number }>(),
  ]);
  // C-REGALO-CONDUCTOR-TOPE-VENCE: el regalo de arranque vencido sale antes de mostrar el saldo
  // (la escritura va sola y primero: todo lo que sigue ya la ve). C-ESCUDO-BASE: solo si hay uno por
  // vencer; mirar el saldo de siempre no escribe nada.
  if (Number(porVencer?.hay) === 1) await vencerRegaloConductor(db, u.id);
  const [
    cfg,
    { results },
    disponible,
    credito,
    reservado,
    regaloArranque,
    avisoVence,
    cargas,
    porCobrar,
    enRevision,
    saldoDivoox,
  ] = await Promise.all([
    leerConfigPais(lote, pais),
    lote
      .prepare(
        'SELECT monto, canal, estado, creado_en FROM recargas WHERE usuario_id = ? ORDER BY creado_en DESC LIMIT 20',
      )
      .bind(u.id)
      .all<Record<string, unknown>>(),
    saldoLibro(lote, u.id, 'prepago', pais, moneda),
    // C-CREDITO-CONDUCTOR: lo que debe a Divoox, su límite y lo que puede usar para una comisión.
    estadoCredito(lote, u.id, pais, moneda),
    saldoLibro(lote, u.id, 'reservado', pais, moneda),
    regaloVigenteConductor(lote, u.id),
    avisoVenceDeCuenta(lote, { id: u.id, rol: 'repartidor' }, idioma),
    cargasDeConductor(lote, u.id),
    porCobrarRegalos(lote, u.id),
    regalosEnRevision(lote, u.id),
    saldoEnRevisionDeConductor(lote, u.id),
  ]);
  // C-SALDO-CARRERAS: «te alcanza para unas N carreras» (saldo ÷ comisión de un viaje típico).
  const [comisionTipica, comisionTipicaComida] = await Promise.all([
    zona?.id ? comisionTipicaMoto(lote, { id: zona.id, pais, moneda }) : 0,
    cfg.efectivoActivo || cfg.transferenciaRepartidorActiva
      ? comisionTipicaComidaDe(lote, pais, moneda)
      : 0,
  ]);
  const carreras = carrerasQueAlcanzan(disponible, comisionTipica);
  // «Sin saldo» solo cuando ni con saldo, ganancias y crédito le alcanza.
  const puede = Math.max(0, disponible) + credito.ganancias + credito.disponible;
  return {
    credito,
    pais,
    moneda,
    decimales: cfg.decimales,
    disponible,
    reservado,
    // C-REGALO-CONDUCTOR-TOPE-VENCE: cuánto del saldo es regalo de arranque y cuándo vence.
    regaloArranque,
    // C-PROMO-VENCE-ZONA: el aviso de que su regalo de promoción vence (con los días que faltan).
    avisoVence,
    comisionTipica,
    carrerasAlcanzan: carreras,
    saldoBajo: carreras != null && carreras < CARRERAS_SALDO_BAJO,
    sinSaldo: comisionTipica > 0 && puede < comisionTipica,
    // C-COMIDA-VE-CIRCUITO: lo mismo para los pedidos de comida en mano (efectivo o pago móvil).
    comisionTipicaComida,
    pedidosAlcanzan: carrerasQueAlcanzan(disponible, comisionTipicaComida),
    sinSaldoComida: comisionTipicaComida > 0 && puede < comisionTipicaComida,
    // C-COMIDA-VE-QUIEN-PAGA: con pago directo y 0 % sobre el envío, la comida no le cobra nada del saldo.
    comidaEnvioEntero:
      cfg.comidaPagoRestaurante === true &&
      (cfg.efectivoActivo || cfg.transferenciaRepartidorActiva) &&
      (cfg.comidaComisionEnvioPb ?? 0) === 0,
    efectivoActivo: cfg.efectivoActivo,
    transferenciaActiva: cfg.transferenciaRepartidorActiva,
    recargasPuntoVenta: cfg.recargasPuntoVentaActivas,
    recargasStripe: cfg.recargasStripeActivas,
    // C-RECARGA-TARJETA-MINIMO: lo que la app ofrece y exige al recargar con tarjeta.
    recargaTarjetaMin: minimoRecargaTarjeta(cfg),
    recargaTarjetaMax: cfg.recargaMax,
    // C-CUENTA-COBRO-CONDUCTOR: las billeteras a celular del país (Venezuela: pago móvil; Perú: Yape y
    // Plin). Con alguna, la app le deja cargar al conductor el número donde le pagan los pasajeros.
    cuentasACelular: perfilPasajeros(pais).metodosPago.filter((m) => esPagoACelular(m)),
    recargas: results.map((r) => ({
      monto: Number(r.monto),
      canal: String(r.canal),
      estado: String(r.estado),
      creadoEn: String(r.creado_en),
    })),
    // C-SALDO-CONDUCTOR: las cargas del equipo y los regalos de saldo; y lo que Divoox le debe por
    // los regalos de sus pasajeros (en ganancias), que puede pasar a su saldo con un toque.
    cargas,
    regalosPorCobrar: porCobrar?.monto ?? 0,
    // C-REGALO-VIAJE-REAL: lo que Divoox todavía está revisando (no se puede cobrar ni pasar al saldo).
    regalosEnRevision: enRevision,
    // C-REGALO-EN-REVISION-VISIBLE: el Saldo Divoox de sus pasajeros que el equipo está revisando,
    // carrera por carrera y con el motivo (Ganancias lo muestra con «Te avisamos al aprobarlo»).
    saldoDivooxEnRevision: saldoDivoox,
  };
}
