import { ErrorDatos } from './validar';
import { FIN_BONO_BIENVENIDA_SQL } from '@tumbite/compartido';
import { bienvenidasAbiertas } from './bienvenidaZona';
import { CLAVES_FIN_BONO, CLAVE_GRACIA_BONO, type TipoBono, corteBono } from './finBono';
import { listarReglas } from './saldoRegalos';
import { leerRegalosConductorNuevo } from './saldoConductores';
import { leerRegalosComercio } from './regaloComercio';
import { estadoPromo } from './promoCarreras';
import { listarProgramasClientes } from './clientesConductor';
import { leerTodosLosCupos } from './cuposCampana';

/**
 * C-PROMOCIONES-PANEL (8 dic 2026, orden de Richard: «ya hay demasiados usuarios con 5 dólares…
 * quiero manejar las promociones yo mismo») — todos los países, Venezuela primero.
 *
 * Una sola pantalla en Dinero → Regalos con TODO lo que regala Divoox, para decidir sin tocar código:
 * - El fin del regalo de bienvenida por tipo de cuenta (clientes, conductores, comercios): la fecha de
 *   corte, «Apagar ahora» y el plazo de gracia de lo prometido a las cuentas de antes. Vive en `config`
 *   (las mismas claves que lee el servidor al entregar, C-FIN-BONO-12DIC), y la web y Camila leen la
 *   MISMA fecha (nunca una constante).
 * - El regalo de cada ciudad (monto, encendido, presupuesto): las reglas que ya existían, juntas.
 * - La promo por carreras completa y el programa «Clientes de conductores».
 * Todo cambio queda en la auditoría con quien lo hizo.
 */
const FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
export const ahoraSql = (ahora = new Date()) => ahora.toISOString().replace('T', ' ').slice(0, 19);

export async function estadoPromociones(db: D1Database) {
  const [clientes, conductores, comercios] = await Promise.all([
    corteBono(db, 'clientes'),
    corteBono(db, 'conductores'),
    corteBono(db, 'comercios'),
  ]);
  const { results: zonas } = await db
    .prepare(
      'SELECT id, nombre, pais, moneda FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 300',
    )
    .all<{ id: string; nombre: string; pais: string; moneda: string }>();
  const nombre = (id: string) => zonas.find((z) => z.id === id)?.nombre ?? id;
  const ahora = ahoraSql();
  const vigente = (fin: string | null) => !fin || ahora < fin;
  return {
    ahora,
    cortes: {
      clientes: { ...clientes, vigente: vigente(clientes.fin) },
      conductores: { ...conductores, vigente: vigente(conductores.fin) },
      comercios: { ...comercios, vigente: vigente(comercios.fin) },
    },
    bienvenida: {
      clientes: (await listarReglas(db)).filter((r) => r.tipo === 'bienvenida'),
      conductores: (await leerRegalosConductorNuevo(db)).map((r) => ({
        ...r,
        zona: nombre(r.zonaId),
      })),
      comercios: await leerRegalosComercio(db),
    },
    promo: await estadoPromo(db),
    clientesConductor: await listarProgramasClientes(db),
    // C-BONO-CUPO-CIUDAD: los cupos de campaña de cada ciudad (los paga el aporte de su Gerente de Zona),
    // aparte del regalo general y de su corte.
    cupos: await leerTodosLosCupos(db),
    zonas,
  };
}

/**
 * Cambia la fecha de fin del regalo de bienvenida de un tipo de cuenta (UTC, «AAAA-MM-DD HH:MM:SS»).
 * `fin: null` = sin corte (se sigue dando). `gracia` (si viene) es el plazo, para todos los tipos, en
 * que se respeta lo prometido a las cuentas de ANTES del corte: null = sin límite.
 */
export async function guardarCorte(
  db: D1Database,
  autorId: string,
  tipo: TipoBono,
  d: { fin: string | null; gracia?: string | null },
) {
  if (d.fin !== null && !FECHA.test(d.fin))
    throw new ErrorDatos('Escribe la fecha y la hora completas.', 'fin', 422);
  if (d.gracia != null && !FECHA.test(d.gracia))
    throw new ErrorDatos('Escribe la fecha y la hora completas.', 'gracia', 422);
  if (d.gracia != null && d.fin !== null && d.gracia < d.fin)
    throw new ErrorDatos(
      'El plazo para lo prometido no puede terminar antes del corte.',
      'gracia',
      422,
    );
  // eslint-disable-next-line security/detect-object-injection -- tipo es una unión cerrada (TipoBono)
  const clave = CLAVES_FIN_BONO[tipo];
  const antes = await corteBono(db, tipo);
  const lote = [
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      )
      // Vacío = sin corte (con la fila puesta, la fecha de fábrica ya no aplica).
      .bind(clave, d.fin ?? ''),
  ];
  if (d.gracia !== undefined)
    lote.push(
      db
        .prepare(
          `INSERT INTO config (clave, valor) VALUES (?1, ?2)
           ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
        )
        .bind(CLAVE_GRACIA_BONO, d.gracia ?? ''),
    );
  lote.push(
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'fin_bono_bienvenida', ?, ?, ?)`,
      )
      .bind(autorId, `config:${clave}`, JSON.stringify(antes), JSON.stringify(d)),
  );
  await db.batch(lote);
  return corteBono(db, tipo);
}

/** Lo que la web y las apps leen sin sesión: si el regalo de bienvenida de clientes sigue y hasta cuándo. */
export async function bonoClientesPublico(db: D1Database, ahora = new Date()) {
  const { fin } = await corteBono(db, 'clientes');
  // C-REGALO-ANUNCIO-VIVO: lo que este dato enciende en la web es la campaña de 5 US$ (portada, videos y
  // condiciones). Con otro monto encendido, o sin corte y sin ninguna ciudad de 5 US$, ya terminó.
  const abiertas = await bienvenidasAbiertas(db, ahora);
  const cinco = abiertas.some((a) => a.moneda === 'USD' && a.monto === 500);
  const pasado = !!fin && fin <= ahoraSql(ahora);
  if (!pasado && (cinco || (!!fin && abiertas.length === 0))) return { vigente: true, fin };
  return { vigente: false, fin: pasado ? fin : FIN_BONO_BIENVENIDA_SQL };
}
