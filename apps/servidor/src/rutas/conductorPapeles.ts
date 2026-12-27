import { fotoPedida, guardarMiniDoc, pideMini } from '../miniDocumento';
import { asegurarMarcaIphone } from '../rastro';
import { revisarSubida } from '../revisarSubida';
import { traerSaldoAlPaisActual } from '../saldoSigueAlConductor';
import { avisarSiQuedoActivo } from '../activacion';
import {
  PAIS_CONDUCTOR_SQL,
  ZONA_CONDUCTOR_SQL,
  asegurarCodigoRepartidor,
  zonaRealSql,
} from '../cuentaPais';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  DOCUMENTOS_CONDUCTOR,
  DOCUMENTOS_VEHICULO_PASAJEROS,
  perfilPasajeros,
  requisitosQueCumple,
  carroceriaHaceCarga,
  motocargaPermite,
  carroceriaRecibePasajeros,
  paisUnicoDelCelular,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { heredarResponsablesPanico } from '../panicoZona';
import { MAX_DOC_BYTES, estadoDelConductor } from './servicios';
import { paisDelConductor } from '../paisConductor';
import { filasDeLoPedido, nombresDeFila } from '../pedidoSeSube';
import { anotarDecisionHumana } from './verificacionConductor';
import { codigoCiudad } from './superadmin';
import { porCobrarRegalos } from '../regalosDivoox';
import { entornoDeHost } from '@tumbite/compartido';
import { ALTA_REPARTIDOR } from '../zonaConductor';
import { alSaberseLaCiudad, asignarCiudadElegida, fijarZonaPorUbicacion } from '../ciudadConductor';
import { MENSAJE_ZONA_SIN_CONDUCTORES, zonaRecibeConductores } from '../zonaRecibeConductores';
import { accesoDe, alcanceObjetoSql, dentroDelAlcance } from '../accesoInterno';
import { listaEncendidaDelConductor } from '../papelesPais';
import { respuestaLugar } from '../lugarEspera';
import {
  CLAVE_EDADES,
  EDAD_MAXIMA_PERMITIDA,
  EDAD_MINIMA_PERMITIDA,
  PAISES_CON_EDAD,
  SERVICIOS_CON_EDAD,
  edadMinimaDe,
  edadPorServicio,
  edadesConfiguradas,
  serviciosQuePidenEdad,
  sincronizarEdad,
  tablaEdades,
} from '../edadYDocumento';
import { crucesDocumento, fechaNacimientoValida } from '@tumbite/compartido';
import { documentosDeLista, nombresDeLista } from '@tumbite/compartido';
import { cumplirPedidos, cumplirPorAprobacion } from '../pedidosReemplazo';

/**
 * C-PAPELES-CONDUCTOR (13 nov 2026) — Venezuela y todos los países. Los papeles del CONDUCTOR (no de
 * la moto) que pide su país para llevar pasajeros, según el perfil del país (`perfilPasajeros`):
 *
 * - En Venezuela no hay proveedor automático de antecedentes: el conductor sube su licencia de moto
 *   y su certificado de antecedentes penales, y una persona del equipo los aprueba o los rechaza con
 *   motivo. Al aprobarlos se cumplen los requisitos que el perfil dice (licencia e historial de
 *   manejo; antecedentes para pasajeros). En EE. UU. los antecedentes siguen siendo de Checkr: un
 *   papel aprobado allí no cumple ningún requisito de antecedentes.
 * - La ciudad del conductor sale de su ubicación al conectarse; antes de conectarse la elige él.
 * - Los archivos son privados: solo el panel los abre, por su ruta.
 */
export const conductorPapeles = new Hono<{ Bindings: Env; Variables: Variables }>();

function tipoDeArchivo(b: Uint8Array): [string, string] | null {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return ['image/png', 'png'];
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return ['image/webp', 'webp'];
  if (ascii(0, 5) === '%PDF-') return ['application/pdf', 'pdf'];
  return null;
}

conductorPapeles.get('/conductor/papeles', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const donde = await paisDelConductor(db, u.id);
  const perfil = perfilPasajeros(donde.pais);
  const eleccion = await eleccionCiudad(db, u.id);
  // C-CIUDAD-CONDUCTOR: ya elegida, solo se muestran las de su país.
  const soloPais = eleccion?.ciudad_elegida_en ? eleccion.pais : null;
  const [{ results: docs }, { results: ciudades }, encendida] = await Promise.all([
    db
      .prepare(
        `SELECT id, tipo, estado, motivo, vence_en AS venceEn, creado_en AS creadoEn FROM conductor_documentos
          WHERE conductor_id = ? AND estado != 'reemplazado' ORDER BY creado_en DESC`,
      )
      .bind(u.id)
      .all<{ tipo: string }>(),
    db
      .prepare(
        'SELECT id, nombre, pais FROM zonas WHERE activa = 1 AND (?1 IS NULL OR pais = ?1) ORDER BY pais, nombre LIMIT 100',
      )
      .bind(soloPais)
      .all<{ id: string; nombre: string; pais: string }>(),
    listaEncendidaDelConductor(db, u.id),
  ]);
  // C-REGISTRO-TODO-EL-PAIS: quien espera su ciudad ve SU ciudad («Maracaibo, Zulia»), no Miami.
  const lugar = await respuestaLugar(db, u.id, enProduccion(c));
  // C-PAPELES-POR-PAIS: con la lista de su país ENCENDIDA, lo que se pide y cómo se llama lo manda el
  // servidor (Driver pinta esos nombres). Apagada, la respuesta es exactamente la de siempre.
  const deLista = encendida
    ? {
        ...documentosDeLista(encendida.lista),
        documentos: documentosDeLista(encendida.lista).documentosPorServicio.moto,
        nombres: nombresDeLista(encendida.lista),
        papelesPais: encendida.lista.papeles,
      }
    : null;
  // C-PEDIDO-SE-SUBE: lo que se le pidió de nuevo de su vehículo siempre tiene su fila donde subirlo,
  // aunque la lista de su país no lo nombre (el cajón de un camión, el equipo de frío…).
  const pedidas = await filasDeLoPedido(db, u.id);
  const base0 = { documentosVehiculo: DOCUMENTOS_VEHICULO_PASAJEROS, ...(deLista ?? {}) };
  const conPedidas = pedidas.length ? conFilasPedidas(base0, pedidas) : base0;
  return c.json({
    ciudad: lugar.enEspera
      ? { id: '', nombre: lugar.lugarEscrito ?? donde.nombre, pais: donde.pais }
      : { id: donde.zona_id, nombre: donde.nombre, pais: donde.pais },
    lugar: lugar.lugar,
    lugarEscrito: lugar.lugarEscrito,
    enEspera: lugar.enEspera,
    ciudades,
    cambioCiudad: {
      elegida: Boolean(eleccion?.ciudad_elegida_en),
      puedeCambiar: !eleccion?.ciudad_elegida_en || eleccion.puede === 1,
      soloPais,
      horas: HORAS_ENTRE_CAMBIOS_CIUDAD,
    },
    perfil: {
      pais: perfil.pais,
      antecedentes: perfil.antecedentes,
      // C-EDAD-POR-PAIS: la de Moto en su país (la del equipo o la de por defecto).
      edadMinima: edadMinimaDe(await edadesConfiguradas(db), {
        pais: perfil.pais,
        servicio: 'moto',
      }),
      placaNacional: perfil.placaNacional,
      // C-MOTOCARRO: si su país ofrece «Motocarro» al registrar el vehículo.
      motocarro: perfil.motocarro === true,
      // C-MOTOCARGA: si su país ofrece «Motocarga» al registrar el vehículo.
      motocarga: perfil.motocarga === true,
      documentos: perfil.documentosConductor,
      // C-CARRO-PAPELES-PAIS: lo que pide su país para cada servicio de pasajeros.
      documentosPorServicio: { moto: perfil.documentosConductor, carro: perfil.documentosCarro },
      ...conPedidas,
    },
    documentos: docs,
  });
});

type ListaVehiculo = {
  documentosVehiculo: { moto: readonly string[]; carro: readonly string[] };
  nombres?: Record<'moto' | 'carro', Record<string, { es: string; en: string }>>;
};
/** Suma las filas pedidas a la lista de su familia, con su nombre si la app no lo trae. */
function conFilasPedidas<L extends ListaVehiculo>(
  l: L,
  pedidas: Awaited<ReturnType<typeof filasDeLoPedido>>,
): L {
  const de = (familia: 'moto' | 'carro', ya: readonly string[]) => {
    const suyas = pedidas.filter(
      (p) => (p.vehiculo.tipo === 'carro' ? 'carro' : 'moto') === familia && !ya.includes(p.tipo),
    );
    return {
      tipos: [...new Set([...ya, ...suyas.map((p) => p.tipo)])],
      nombres: Object.assign(
        {},
        ...suyas.map((p) => nombresDeFila([p.tipo], p.vehiculo)),
      ) as Record<string, { es: string; en: string }>,
    };
  };
  const moto = de('moto', l.documentosVehiculo.moto);
  const carro = de('carro', l.documentosVehiculo.carro);
  return {
    ...l,
    documentosVehiculo: { moto: moto.tipos, carro: carro.tipos },
    nombres: {
      moto: { ...l.nombres?.moto, ...moto.nombres },
      carro: { ...l.nombres?.carro, ...carro.nombres },
    },
  };
}

/**
 * C-CIUDAD-CONDUCTOR (13 nov 2026, como Uber y DoorDash: la ciudad se elige al registrarse y
 * después solo se cambia dentro del mismo país; cambiar de país lo hace soporte):
 * - la primera vez (todavía no eligió) puede elegir cualquier ciudad abierta;
 * - después, solo una ciudad del MISMO país de su cuenta, una vez cada 24 horas;
 * - nunca conectado ni con un viaje o pedido en curso (no cambia el despacho a mitad de algo);
 * - el equipo la cambia a cualquiera desde el panel (`PUT /admin/conductores/:id/ciudad`).
 */
export const HORAS_ENTRE_CAMBIOS_CIUDAD = 24;

type Eleccion = {
  zona_id: string;
  pais: string;
  conectado: number;
  ciudad_elegida_en: string | null;
  puede: number;
};
async function eleccionCiudad(db: D1Database, conductorId: string): Promise<Eleccion | null> {
  return db
    .prepare(
      `SELECT r.zona_id, z.pais, r.conectado, r.ciudad_elegida_en,
              (r.ciudad_elegida_en IS NULL OR r.ciudad_elegida_en <= datetime('now', '-${HORAS_ENTRE_CAMBIOS_CIUDAD} hours')) AS puede
         FROM repartidores r JOIN zonas z ON z.id = r.zona_id WHERE r.usuario_id = ?`,
    )
    .bind(conductorId)
    .first<Eleccion>();
}

/**
 * C-ZONA-CONDUCTOR-NUEVO (robot, 18 nov 2026; todos los países): el conductor nuevo que todavía no
 * se conectó ni eligió ciudad (y no vino invitado) quedaba en Miami y veía los servicios de Miami.
 * Al abrir Driver, su ubicación (la del mapa del inicio) fija su ciudad UNA vez: solo si está dentro
 * de una zona de Divoox y su ciudad todavía no salió de una ubicación real ni de su elección.
 */
conductorPapeles.post('/conductor/zona-por-ubicacion', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { lat, lng } = await leerCuerpo(
    c,
    z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  );
  const zona = await fijarZonaPorUbicacion(db, u.id, lat, lng);
  // C-PAIS-DE-LA-CUENTA: con la ciudad ya real, su ID de su país y su plazo de papeles si le toca.
  await alSaberseLaCiudad(c.env, db, u.id);
  if (!zona) {
    const f = await db
      .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
      .bind(u.id)
      .first<{ zona_id: string }>();
    return c.json({ zonaId: f?.zona_id ?? null, cambio: false });
  }
  return c.json({ zonaId: zona, cambio: true });
});

conductorPapeles.put('/conductor/ciudad', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { zonaId } = await leerCuerpo(c, z.object({ zonaId: z.string().trim().min(5).max(40) }));
  const zona = await db
    .prepare('SELECT id, pais FROM zonas WHERE id = ? AND activa = 1')
    .bind(zonaId)
    .first<{ id: string; pais: string }>();
  if (!zona) throw new ErrorDatos('Esa ciudad no está disponible.', 'zonaId', 404);
  const ahora = await eleccionCiudad(db, u.id);
  if (ahora?.zona_id === zona.id && ahora.ciudad_elegida_en) return c.json({ zonaId: zona.id });
  if (ahora?.conectado === 1)
    throw new ErrorDatos('Desconéctate antes de cambiar de ciudad.', undefined, 409);
  const ocupado = await db
    .prepare('SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?')
    .bind(u.id)
    .first();
  if (ocupado)
    throw new ErrorDatos('Termina tu viaje en curso antes de cambiar de ciudad.', undefined, 409);
  if (!ahora?.ciudad_elegida_en) {
    // C-CIUDAD-PRIMERA-APROBADO: la primera elección es libre solo para quien todavía no fue
    // aprobado. Con la identidad o un papel ya aprobados, también exige el país de su cuenta: el de su
    // ciudad real y, sin ella, el de donde vive (C-REGISTRO-TODO-EL-PAIS), nunca el del Miami por
    // defecto. Sin ningún dato, el de siempre (el de su ficha).
    const cuenta = await db
      .prepare(
        `SELECT ${PAIS_CONDUCTOR_SQL} AS pais,
           (EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = u.id AND k.estado = 'aprobado')
            OR EXISTS (SELECT 1 FROM cumplimientos cu WHERE cu.conductor_id = u.id AND cu.estado = 'aprobado')) AS aprobado
          FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
          JOIN zonas z ON z.id = ${ZONA_CONDUCTOR_SQL}
         WHERE u.id = ?`,
      )
      .bind(u.id)
      .first<{ pais: string; aprobado: number }>();
    if (cuenta?.aprobado && cuenta.pais !== zona.pais)
      throw new ErrorDatos(
        'Solo puedes elegir una ciudad de tu país. Para cambiar de país, escribe a soporte.',
        'zonaId',
        409,
      );
  }
  if (ahora?.ciudad_elegida_en) {
    if (zona.pais !== ahora.pais)
      throw new ErrorDatos(
        'Solo puedes elegir una ciudad de tu país. Para cambiar de país, escribe a soporte.',
        'zonaId',
        409,
      );
    if (ahora.puede !== 1)
      throw new ErrorDatos(
        'Ya cambiaste de ciudad hoy. Podrás cambiarla otra vez dentro de 24 horas.',
        'zonaId',
        429,
      );
  }
  // C-ZONA-SIN-PANICO-SIN-CONDUCTORES: una ciudad que todavía no recibe conductores no se elige.
  if (!(await zonaRecibeConductores(db, zona.id)))
    throw new ErrorDatos(MENSAJE_ZONA_SIN_CONDUCTORES, 'zonaId', 409, 'zona_sin_conductores');
  await asignarCiudadElegida(c.env, db, u.id, zona.id);
  await traerSaldoAlPaisActual(db, u.id); // C-SALDO-SIGUE-AL-CONDUCTOR
  return c.json({ zonaId: zona.id });
});

/**
 * C-CAMBIAR-CIUDAD-ADMIN (piloto, 18 nov 2026; todos los países): el equipo cambia la ciudad de un
 * conductor desde su ficha. Revisión del 18 nov:
 * - ATÓMICO: el código nuevo se calcula antes (contador de su ciudad) y cuenta, fila de repartidor
 *   (ciudad, código, `ciudad_elegida_en`, área en blanco) y auditoría van en UN solo lote. Si algo
 *   falla, nada cambia y se ve el error. Sin código nuevo posible, no se cambia nada.
 * - Nunca conectado ni con trabajo en curso: la condición va en el mismo UPDATE (sin carrera) y
 *   sin filas cambiadas responde 409.
 * - Misma ciudad: se rechaza (no regenera el código).
 * - País nuevo: pide `cambioPais: true` y se niega si queda dinero del país viejo (billetera, libro,
 *   cuenta de cobro, regalos por cobrar, recargas o retiros pendientes) o si tiene papeles, vehículo
 *   o habilitaciones del país viejo (no valen en el nuevo: el equipo decide primero). Lo más seguro.
 * - En producción no se ofrecen ni aceptan zonas internas de prueba (C-DISPONIBLE-MUNDO).
 */
const ZONA_DE_PRUEBA = /\((pruebas|test)\)/i;
const enProduccion = (c: { req: { url: string } }) =>
  entornoDeHost(new URL(c.req.url).host) === 'produccion';

/** Las ciudades a las que el equipo puede pasar a este conductor (activas, de su alcance). */
conductorPapeles.get('/admin/conductores/:id/ciudades-destino', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const actual = await paisDelConductor(db, id);
  // C-CONDUCTOR-PRUEBA-ZONA-PRUEBA: las zonas internas de pruebas solo se ofrecen para una cuenta MARCADA
  // como de prueba (el equipo la pasa ahí para grabar el video que pide Apple).
  const esPrueba = Number(
    (
      await db
        .prepare("SELECT es_prueba FROM usuarios WHERE id = ? AND rol = 'repartidor'")
        .bind(id)
        .first<{ es_prueba: number }>()
    )?.es_prueba ?? 0,
  );
  const { results } = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre')
    .all<{
      id: string;
      nombre: string;
      pais: string | null;
    }>();
  const acceso = accesoDe(c);
  const ciudades = results
    .filter((z) => z.id !== actual.zona_id)
    .filter((z) => !(enProduccion(c) && ZONA_DE_PRUEBA.test(z.nombre) && esPrueba !== 1))
    .filter(
      (z) =>
        !acceso ||
        dentroDelAlcance(
          { alcance: { ...acceso.alcance, servicios: null } },
          { zona: z.id, pais: z.pais, servicio: null },
        ),
    )
    .map((z) => ({
      id: z.id,
      nombre: z.nombre,
      pais: z.pais ?? 'US',
    }));
  return c.json({ actual: { zonaId: actual.zona_id, pais: actual.pais }, ciudades });
});

// C-PANICO-ANTES-DE-ACTIVAR retirado (15 dic 2026, orden de Richard): la ficha del conductor ya no
// avisa de una zona sin responsable de pánico (C-SIN-AVISO-PANICO-SIN-RESPONSABLE).

conductorPapeles.put('/admin/conductores/:id/ciudad', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const d = await leerCuerpo(
    c,
    z.object({
      zonaId: z.string().trim().min(5).max(40),
      motivo: z.string().trim().min(3).max(200),
      cambioPais: z.boolean().optional(),
    }),
  );
  const [zona, persona] = await Promise.all([
    db
      .prepare('SELECT id, pais, nombre, codigo_ciudad FROM zonas WHERE id = ? AND activa = 1')
      .bind(d.zonaId)
      .first<{ id: string; pais: string | null; nombre: string; codigo_ciudad: string | null }>(),
    db
      .prepare(
        `SELECT u.id, u.telefono, u.lugar_pais, u.es_prueba, r.conectado, r.codigo, r.zona_id AS zona_fila,
                ${zonaRealSql('r', 'u')} AS zona_real
           FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
          WHERE u.id = ? AND u.rol = 'repartidor'`,
      )
      .bind(id)
      .first<{
        id: string;
        telefono: string | null;
        lugar_pais: string | null;
        es_prueba: number | null;
        conectado: number | null;
        codigo: string | null;
        zona_fila: string | null;
        zona_real: string | null;
      }>(),
  ]);
  if (!persona) throw new ErrorDatos('No encontramos a esa persona.', undefined, 404);
  if (!zona) throw new ErrorDatos('Esa ciudad no está disponible.', 'zonaId', 404);
  // C-CONDUCTOR-PRUEBA-ZONA-PRUEBA (18 dic 2026): una zona interna de pruebas, en producción, solo recibe
  // cuentas ya MARCADAS como de prueba (herramienta del equipo para el video de Apple: un conductor que
  // trabaja). A una cuenta real, 403; el cambio de una cuenta de prueba queda en la auditoría de abajo.
  if (enProduccion(c) && ZONA_DE_PRUEBA.test(zona.nombre) && Number(persona.es_prueba) !== 1)
    throw new ErrorDatos('Esa ciudad es solo para cuentas de prueba.', 'zonaId', 403);
  // C-PERMISOS-FINOS: nadie manda a un conductor a una ciudad fuera de su propia zona de trabajo
  // (la ficha de origen ya la comprueba el intermedio).
  const acceso = accesoDe(c);
  if (
    acceso &&
    !dentroDelAlcance(
      { alcance: { ...acceso.alcance, servicios: null } },
      { zona: zona.id, pais: zona.pais, servicio: null },
    )
  )
    throw new ErrorDatos('Esa ciudad no está en tu zona de trabajo.', 'zonaId', 403);
  const antes = await paisDelConductor(db, id);
  // C-NUNCA-MIAMI-POR-DEFECTO: sin ciudad real, su país es el de donde vive o el de su celular, nunca
  // el del Miami por defecto de la ficha (si no, sus papeles de Venezuela parecían «de otro país»).
  if (!persona.zona_real)
    antes.pais = (
      persona.lugar_pais ??
      paisUnicoDelCelular(persona.telefono) ??
      antes.pais
    ).toUpperCase();
  // C-REGISTRO-TODO-EL-PAIS: quien espera su ciudad en otro país (fila en Miami por defecto, lugar en
  // Venezuela) no «confirma» Miami: es un cambio de país y va por el camino de abajo.
  if (antes.zona_id === zona.id && antes.pais === (zona.pais ?? 'US').toUpperCase()) {
    // C-CONTADORES-DE-TAREA (23 nov 2026): un conductor «sin zona» cae en la ciudad por defecto. Si de
    // verdad vive ahí, el equipo tiene que poder CONFIRMARLA (antes decía «Ya está en esa ciudad» y el
    // número de «Repartidores» no bajaba nunca). Se confirma sin cambiarle el código.
    // C-NUNCA-MIAMI-POR-DEFECTO: la cuenta ya dice esa ciudad pero la ficha quedó en otra: se corrige.
    if (!persona.zona_fila || (persona.zona_real && persona.zona_fila === zona.id))
      throw new ErrorDatos('Ya está en esa ciudad.', 'zonaId', 409);
    await db.batch([
      db
        .prepare(
          `UPDATE repartidores SET area_id = CASE WHEN zona_id = ?1 THEN area_id END, zona_id = ?1,
             zona_base_id = ?1, ciudad_elegida_en = COALESCE(ciudad_elegida_en, datetime('now'))
           WHERE usuario_id = ?2`,
        )
        .bind(zona.id, id),
      db
        .prepare('UPDATE usuarios SET zona_id = ?1, lugar_espera = NULL WHERE id = ?2')
        .bind(zona.id, id),
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
           VALUES (?1, 'conductor.ciudad', ?2, ?3, ?4)`,
        )
        .bind(
          admin.id,
          `conductor:${id}`,
          JSON.stringify({ zonaId: null, pais: antes.pais, codigo: persona.codigo }),
          JSON.stringify({
            zonaId: zona.id,
            pais: antes.pais,
            codigo: persona.codigo,
            motivo: d.motivo,
            confirmada: true,
          }),
        ),
    ]);
    // Y su ID, si era de otro país (el anterior se sigue encontrando en el buscador).
    const codigoAhora = await asegurarCodigoRepartidor(db, id);
    await traerSaldoAlPaisActual(db, id); // C-SALDO-SIGUE-AL-CONDUCTOR
    return c.json({ ok: true, zonaId: zona.id, codigo: codigoAhora, confirmada: true });
  }
  if (Number(persona.conectado) === 1)
    throw new ErrorDatos(
      'Está conectado: tiene que desconectarse antes de cambiar de ciudad.',
      undefined,
      409,
    );
  const ocupado = await db
    .prepare('SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?')
    .bind(id)
    .first();
  if (ocupado)
    throw new ErrorDatos('Tiene un viaje en curso: cámbiala cuando termine.', undefined, 409);
  const paisNuevo = (zona.pais ?? 'US').toUpperCase();
  if (paisNuevo !== antes.pais) {
    if (!d.cambioPais)
      throw new ErrorDatos(
        `Es un cambio de país (de ${antes.pais} a ${paisNuevo}): confírmalo para seguir.`,
        'cambioPais',
        409,
      );
    const queda = await db
      .prepare(
        `SELECT
           (SELECT COALESCE(SUM(monto), 0) FROM movimientos WHERE usuario_id = ?1) AS billetera,
           (SELECT COALESCE(SUM(ABS(t.s)), 0) FROM (SELECT SUM(monto) AS s FROM libro
              WHERE cuenta_id = ?1 AND pais = ?2 GROUP BY bolsillo, moneda) t) AS libro,
           EXISTS (SELECT 1 FROM cuentas_stripe WHERE usuario_id = ?1) AS cobro,
           EXISTS (SELECT 1 FROM recargas WHERE usuario_id = ?1 AND estado = 'pendiente') AS recarga,
           EXISTS (SELECT 1 FROM retiros WHERE usuario_id = ?1
                    AND estado IN ('pendiente', 'enviando', 'reintentar', 'revision')) AS retiro,
           (EXISTS (SELECT 1 FROM conductor_documentos WHERE conductor_id = ?1 AND estado != 'reemplazado')
            OR EXISTS (SELECT 1 FROM vehiculos WHERE conductor_id = ?1 AND estado != 'retirado')
            OR EXISTS (SELECT 1 FROM habilitaciones WHERE conductor_id = ?1)) AS papeles`,
      )
      .bind(id, antes.pais)
      .first<{
        billetera: number;
        libro: number;
        cobro: number;
        recarga: number;
        retiro: number;
        papeles: number;
      }>();
    const regalos = await porCobrarRegalos(db, id);
    if (
      Number(queda?.billetera) ||
      Number(queda?.libro) ||
      Number(queda?.cobro) ||
      Number(queda?.recarga) ||
      Number(queda?.retiro) ||
      (regalos?.monto ?? 0) > 0
    )
      throw new ErrorDatos(
        `Tiene saldo o una cuenta de cobro en ${antes.pais}: ciérralos antes de cambiarlo de país.`,
        'cambioPaisDinero',
        409,
      );
    if (Number(queda?.papeles))
      throw new ErrorDatos(
        `Tiene papeles, vehículo o servicios de ${antes.pais}, que no valen en ${paisNuevo}: el equipo tiene que revisarlos antes de cambiarlo de país.`,
        'cambioPaisPapeles',
        409,
      );
  }
  // El código nuevo, ANTES del lote (el contador de la ciudad nueva sube aunque luego falle: solo
  // queda un número sin usar). Si no se puede, no se cambia nada.
  const prefijo = `${paisNuevo.slice(0, 2)}-${codigoCiudad({ codigo_ciudad: zona.codigo_ciudad, nombre: zona.nombre })}`;
  const n = await db
    .prepare(
      'INSERT INTO contadores (clave, n) VALUES (?, 1) ON CONFLICT(clave) DO UPDATE SET n = n + 1 RETURNING n',
    )
    .bind(`repartidor:${prefijo}`)
    .first<{ n: number }>();
  if (!n?.n)
    throw new ErrorDatos('No se pudo preparar su código nuevo. Intenta otra vez.', undefined, 503);
  const codigo = `${prefijo}-${String(n.n).padStart(6, '0')}`;
  // UN lote: la fila (solo si sigue desconectado y sin trabajo), y la cuenta y la auditoría SOLO si
  // la fila cambió (miran la fila ya cambiada). Un código repetido hace fallar el lote entero.
  const [fila] = await db
    .batch([
      db.prepare(ALTA_REPARTIDOR).bind(id),
      db
        .prepare(
          `UPDATE repartidores SET zona_id = ?1, codigo = ?2, area_id = NULL, ciudad_elegida_en = datetime('now'),
            zona_base_id = ?1
          WHERE usuario_id = ?3 AND conectado = 0
            AND NOT EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?3)`,
        )
        .bind(zona.id, codigo, id),
      db
        .prepare(
          'UPDATE usuarios SET zona_id = ?1, lugar_espera = NULL WHERE id = ?2 AND EXISTS (SELECT 1 FROM repartidores WHERE usuario_id = ?2 AND codigo = ?3)',
        )
        .bind(zona.id, id, codigo),
      // C-ID-DEL-PAIS: el ID viejo sigue encontrándose en el buscador.
      db
        .prepare(
          `INSERT OR IGNORE INTO codigos_repartidor_anteriores (codigo, usuario_id, motivo)
           SELECT ?1, ?2, 'cambio_ciudad' WHERE ?1 IS NOT NULL AND ?1 <> ?3
             AND EXISTS (SELECT 1 FROM repartidores WHERE usuario_id = ?2 AND codigo = ?3)`,
        )
        .bind(persona.codigo ?? null, id, codigo),
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?1, 'conductor.ciudad', ?2, ?3, ?4
          WHERE EXISTS (SELECT 1 FROM repartidores WHERE usuario_id = ?5 AND codigo = ?6)`,
        )
        .bind(
          admin.id,
          `conductor:${id}`,
          JSON.stringify({ zonaId: antes.zona_id, pais: antes.pais, codigo: persona.codigo }),
          JSON.stringify({ zonaId: zona.id, pais: paisNuevo, codigo, motivo: d.motivo }),
          id,
          codigo,
        ),
    ])
    .then((r) => [r[1]]);
  if (!Number(fila?.meta.changes))
    throw new ErrorDatos(
      'Se conectó o empezó un trabajo mientras tanto: no se cambió nada. Intenta otra vez cuando esté desconectado.',
      undefined,
      409,
    );
  // C-PANICO-ANTES-DE-ACTIVAR: cambiar de ciudad nunca se frena. C-PANICO-SIN-COPIA: si quedó sin
  // responsable, ya no se copia el de otra ciudad (su pánico va al equipo central); queda vacío.
  const heredado = (await heredarResponsablesPanico(db, zona.id)).find((h) => h.zonaId === zona.id);
  await traerSaldoAlPaisActual(db, id); // C-SALDO-SIGUE-AL-CONDUCTOR
  return c.json({ zonaId: zona.id, codigo, responsableHeredadoDe: heredado?.deNombre ?? '' });
});

conductorPapeles.post('/conductor/papeles', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  if ((await asegurarMarcaIphone(db, u.id, c.req)) === 'fallo')
    throw new ErrorDatos('No pudimos guardar tu documento. Intenta de nuevo.', undefined, 503);
  const q = z
    .object({
      tipo: z.enum(DOCUMENTOS_CONDUCTOR),
      vence: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    })
    .safeParse(c.req.query());
  // C-PAPELES-POR-PAIS: el certificado médico solo se acepta donde la lista del país está encendida y
  // lo pide. Apagada, todo como siempre.
  const pideNuevo =
    q.success && q.data.tipo === 'certificado_medico'
      ? Boolean(
          (await listaEncendidaDelConductor(db, u.id))?.lista.papeles.some(
            (p) => p.donde === 'conductor' && p.tipo === 'certificado_medico',
          ),
        )
      : true;
  if (!q.success || !pideNuevo)
    throw new ErrorDatos(
      'Ese papel no está en la lista. Usa licencia_conducir (Carro), licencia_moto (Moto) o antecedentes_penales.',
      'tipo',
      400,
    );
  if (Number(c.req.header('content-length') ?? 0) > MAX_DOC_BYTES)
    throw new ErrorDatos('El archivo pesa demasiado. El máximo es 5 MB.', 'archivo', 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (!bytes.byteLength) throw new ErrorDatos('No llegó ningún archivo.', 'archivo', 400);
  if (bytes.byteLength > MAX_DOC_BYTES)
    throw new ErrorDatos('El archivo pesa demasiado. El máximo es 5 MB.', 'archivo', 413);
  const tipo = tipoDeArchivo(bytes);
  if (!tipo) throw new ErrorDatos('Sube el documento en JPG, PNG, WebP o PDF.', 'archivo', 415);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const id = nuevoId();
  const clave = `conductores/${u.id}/${id}.${tipo[1]}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo[0], { conservarOriginal: 'evidencia' });
  // El papel nuevo reemplaza al anterior del mismo tipo que no estaba aprobado (o que se rechazó).
  await db.batch([
    db
      .prepare(
        "UPDATE conductor_documentos SET estado = 'reemplazado' WHERE conductor_id = ? AND tipo = ? AND estado IN ('pendiente', 'rechazado')",
      )
      .bind(u.id, q.data.tipo),
    db
      .prepare(
        'INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, vence_en) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(id, u.id, q.data.tipo, clave, q.data.vence ?? null),
  ]);
  // C-PEDIDO-SE-CIERRA: si el equipo le había pedido de nuevo la licencia, aquí queda atendido.
  await cumplirPedidos(db, u.id, q.data.tipo);
  if (['licencia_moto', 'licencia_conducir'].includes(q.data.tipo))
    await revisarSubida(c, base(c), u.id);
  return c.json({ id, estado: 'pendiente' }, 201);
});

// ---------------------------------------------------------------- equipo (superadmin)

conductorPapeles.get('/admin/papeles-conductor', async (c) => {
  exigir(c, 'admin');
  const estado = z
    .enum(['pendiente', 'aprobado', 'rechazado'])
    .catch('pendiente')
    .parse(c.req.query('estado') ?? 'pendiente');
  const conductor = (c.req.query('conductor') ?? '').slice(0, 64);
  // C-PERMISOS-FINOS: los papeles de los conductores de su alcance.
  const alc = alcanceObjetoSql(accesoDe(c), 'repartidor', 'd.conductor_id');
  const { results } = await base(c)
    .prepare(
      `SELECT d.id, d.conductor_id AS conductorId, u.nombre AS conductor, d.tipo, d.estado, d.motivo,
              d.vence_en AS venceEn, d.creado_en AS creadoEn,
              COALESCE(CASE WHEN ${zonaRealSql('r', 'u')} IS NULL THEN u.lugar_pais END, (SELECT z.pais FROM zonas z WHERE z.id = ${ZONA_CONDUCTOR_SQL})) AS pais
         FROM conductor_documentos d JOIN usuarios u ON u.id = d.conductor_id
         LEFT JOIN repartidores r ON r.usuario_id = d.conductor_id
        WHERE d.estado = ? AND (? = '' OR d.conductor_id = ?)${alc.sql} ORDER BY d.creado_en LIMIT 100`,
    )
    // C-VERIFICACION-UNICA: con `conductor`, solo los de esa persona (su ficha en Verificaciones).
    .bind(estado, conductor, conductor, ...alc.valores)
    .all();
  return c.json({ documentos: results });
});

/** Todo lo de un conductor para llevar pasajeros, en una sola vista del panel. */
conductorPapeles.get('/admin/conductores/:id/pasajeros', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const persona = await db
    .prepare(
      "SELECT nombre, fecha_nacimiento, es_prueba FROM usuarios WHERE id = ? AND rol = 'repartidor'",
    )
    .bind(id)
    .first<{ nombre: string; fecha_nacimiento: string | null; es_prueba: number | null }>();
  if (!persona) throw new ErrorDatos('No encontramos a esa persona.', undefined, 404);
  const donde = await paisDelConductor(db, id);
  const [estado, { results: documentos }, kycFila, { results: guardadas }, { results: cumplidos }] =
    await Promise.all([
      estadoDelConductor(db, id, false, Number.MAX_SAFE_INTEGER),
      db
        .prepare(
          "SELECT id, tipo, estado, motivo, vence_en AS venceEn FROM conductor_documentos WHERE conductor_id = ? AND estado != 'reemplazado'",
        )
        .bind(id)
        .all(),
      db
        .prepare('SELECT estado FROM kyc WHERE usuario_id = ?')
        .bind(id)
        .first<{ estado: string }>(),
      // C-FICHA-HABILITACION-VERDAD: la habilitación que el EQUIPO guardó (sin el plazo de papeles), para
      // que «Habilitar» salga solo cuando sirve.
      db
        .prepare('SELECT servicio_id AS s, estado FROM habilitaciones WHERE conductor_id = ?')
        .bind(id)
        .all<{ s: string; estado: string }>(),
      // Lo ya aprobado (del conductor y de su vehículo): «Aprobar la edad» o «el casco» solo si falta.
      db
        .prepare(
          `SELECT requisito, vehiculo_id AS vehiculoId FROM cumplimientos
          WHERE conductor_id = ? AND estado = 'aprobado' AND (vence_en IS NULL OR vence_en > datetime('now'))`,
        )
        .bind(id)
        .all<{ requisito: string; vehiculoId: string }>(),
    ]);
  const guardada = new Map(guardadas.map((h) => [h.s, h.estado]));
  const activoId = estado.vehiculoActivo?.id ?? '';
  return c.json({
    nombre: persona.nombre,
    // C-CUENTA-PRUEBA: en una cuenta de prueba el equipo puede aprobar los antecedentes.
    esPrueba: Number(persona.es_prueba) === 1,
    fechaNacimiento: persona.fecha_nacimiento,
    ciudad: { id: donde.zona_id, nombre: donde.nombre, pais: donde.pais },
    perfil: perfilPasajeros(donde.pais),
    // C-PAPELES-POR-PAIS: la lista de su país, solo si está encendida (apagada no cambia nada).
    ...(await (async () => {
      const enc = await listaEncendidaDelConductor(db, id);
      return enc ? { papelesPais: enc.lista.papeles } : {};
    })()),
    identidad: kycFila?.estado ?? 'sin_enviar',
    // C-EDAD-POR-PAIS: la edad de cada servicio que la pide, con la fecha guardada.
    edades: [...(await edadPorServicio(db, id, await serviciosQuePidenEdad(db))).values()],
    // C-FECHA-GUARDADA y C-CRUCES-DOCUMENTO: lo leído de su documento y lo que no cuadra.
    ...(await (async () => {
      const leido = await db
        .prepare(
          'SELECT nombre, numero, vence, nacimiento, confianza_nacimiento AS confianzaNacimiento, licencia_numero AS licenciaNumero, estado FROM datos_documento WHERE usuario_id = ?',
        )
        .bind(id)
        .first<{
          nombre: string;
          numero: string;
          vence: string;
          nacimiento: string;
          confianzaNacimiento: number | null;
          licenciaNumero: string;
          estado: string;
        }>();
      const moto = (await edadPorServicio(db, id, ['moto'])).get('moto');
      return {
        datosDocumento: leido ?? null,
        cruces: crucesDocumento({
          nombreEscrito: persona.nombre,
          nombreLeido: leido?.nombre ?? '',
          numeroDocumento: leido?.numero ?? '',
          numeroLicencia: leido?.licenciaNumero ?? '',
          venceDocumento: leido?.vence ?? '',
          fechaNacimiento: persona.fecha_nacimiento || null,
          edad: moto?.edad ?? null,
          edadMinima: moto?.minima ?? null,
        }),
      };
    })()),
    documentos,
    vehiculoActivo: estado.vehiculoActivo,
    // C-BARRA-IGUAL-REPARTO: si tiene un vehículo (no retirado ni rechazado) que sirva para cada
    // servicio; sin él, el panel dice que no lo tiene en vez de «no le falta nada».
    servicios: await (async () => {
      const { results } = await db
        .prepare(
          `SELECT DISTINCT sv.servicio_id AS s, v.carroceria AS c FROM vehiculos v
             JOIN servicio_vehiculos sv ON sv.vehiculo_tipo = v.tipo
            WHERE v.conductor_id = ? AND v.estado NOT IN ('retirado', 'rechazado')`,
        )
        .bind(id)
        .all<{ s: string; c: string | null }>();
      // C-CARGA-PILOTO: un camión no es Carro y un auto no es Carga (la carrocería manda).
      const con = new Set(
        results
          .filter(
            (r) =>
              (r.s !== 'carro' || carroceriaRecibePasajeros(r.c)) &&
              (r.s !== 'carga' || carroceriaHaceCarga(r.c)) &&
              // C-MOTOCARGA: Motocarga solo con motocarga; una motocarga no es Moto de pasajeros.
              motocargaPermite(r.s, { tipo: 'moto', carroceria: r.c }),
          )
          .map((r) => r.s),
      );
      return estado.servicios
        .filter(
          (s) =>
            s.servicioId === 'moto' ||
            s.servicioId === 'carro' ||
            // Carga solo sale en la ficha de quien tiene pick-up, van o camión.
            (s.servicioId === 'carga' && con.has('carga')) ||
            // C-MOTOCARGA: Motocarga solo en la ficha de quien tiene una motocarga (o un motocarro).
            (s.servicioId === 'motocarga' && con.has('motocarga')) ||
            // C-MOTOCARRO: Motocarro solo en la ficha de quien tiene un motocarro.
            (s.servicioId === 'motocarro' && con.has('motocarro')),
        )
        .map((s) => ({
          ...s,
          tieneVehiculo: con.has(s.servicioId),
          habilitacionGuardada: guardada.get(s.servicioId) ?? null,
        }));
    })(),
    cumplidos: [
      ...new Set(
        cumplidos
          .filter((x) => x.vehiculoId === '' || (activoId && x.vehiculoId === activoId))
          .map((x) => x.requisito),
      ),
    ],
  });
});

/**
 * C-FECHA-GUARDADA: sin fecha de nacimiento (no se leyó bien en su documento), el equipo la escribe a
 * mano mirando la foto. Queda en la auditoría con quién, cuándo y el motivo, y la edad se pone al día.
 */
conductorPapeles.put('/admin/conductores/:id/fecha-nacimiento', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  // Tres formas: escrita a mano (fecha + motivo), «Usar esta fecha» (la leída de su documento, un
  // toque, solo si no tenía) o «Usar la fecha leída» (C-LECTURA-SIN-CASILLA: corrige la guardada que
  // no coincide con su documento).
  const d = await leerCuerpo(
    c,
    z.union([
      z.object({
        fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        motivo: z.string().trim().min(3).max(200),
      }),
      z.object({ usarLeida: z.literal(true) }),
      z.object({ corregirConLeida: z.literal(true) }),
    ]),
  );
  const antes = await db
    .prepare("SELECT fecha_nacimiento FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first<{ fecha_nacimiento: string | null }>();
  if (!antes) throw new ErrorDatos('No encontramos a esa persona.', undefined, 404);
  let fecha: string;
  let despues: Record<string, unknown>;
  const corrige = 'corregirConLeida' in d;
  if ('usarLeida' in d || corrige) {
    // La fecha sale de lo que se leyó en su documento (nunca del navegador) y nunca pisa una escrita.
    const leida = await db
      .prepare(
        'SELECT nacimiento, confianza_nacimiento AS confianza FROM datos_documento WHERE usuario_id = ?',
      )
      .bind(id)
      .first<{ nacimiento: string; confianza: number | null }>();
    if (!leida?.nacimiento || !fechaNacimientoValida(leida.nacimiento))
      throw new ErrorDatos('No hay una fecha leída de su documento para usar.', 'fecha', 422);
    if (antes.fecha_nacimiento && !corrige)
      throw new ErrorDatos('Esta persona ya tiene una fecha de nacimiento guardada.', 'fecha', 409);
    fecha = leida.nacimiento;
    despues = {
      fecha_nacimiento: fecha,
      fuente: corrige ? 'documento_corrige' : 'documento_un_toque',
      confianza: leida.confianza,
    };
  } else {
    if (!fechaNacimientoValida(d.fecha))
      throw new ErrorDatos('Esa fecha no es válida para una persona que trabaja.', 'fecha', 422);
    fecha = d.fecha;
    despues = { fecha_nacimiento: fecha, fuente: 'a_mano', motivo: d.motivo };
  }
  const r = await db.batch([
    db
      .prepare(
        'usarLeida' in d
          ? "UPDATE usuarios SET fecha_nacimiento = ? WHERE id = ? AND (fecha_nacimiento IS NULL OR fecha_nacimiento = '')"
          : 'UPDATE usuarios SET fecha_nacimiento = ? WHERE id = ?',
      )
      .bind(fecha, id),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) SELECT ?, ?, ?, ?, ? WHERE changes() > 0',
      )
      .bind(
        admin.id,
        'conductor.fecha_nacimiento',
        `usuario:${id}`,
        JSON.stringify({ fecha_nacimiento: antes.fecha_nacimiento }),
        JSON.stringify(despues),
      ),
  ]);
  if (!r[0]?.meta.changes)
    throw new ErrorDatos('Esta persona ya tiene una fecha de nacimiento guardada.', 'fecha', 409);
  await sincronizarEdad(db, id);
  return c.json({ fechaNacimiento: fecha });
});

/** C-EDAD-POR-PAIS: la edad mínima de cada servicio en cada país (Sistema y configuración). */
conductorPapeles.get('/admin/edades-pais', async (c) => {
  exigir(c, 'admin');
  return c.json({
    paises: tablaEdades(await edadesConfiguradas(base(c))),
    limites: { minima: EDAD_MINIMA_PERMITIDA, maxima: EDAD_MAXIMA_PERMITIDA },
  });
});

conductorPapeles.put('/admin/edades-pais', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      pais: z.enum(PAISES_CON_EDAD),
      servicio: z.enum(SERVICIOS_CON_EDAD),
      edad: z.number().int().min(EDAD_MINIMA_PERMITIDA).max(EDAD_MAXIMA_PERMITIDA),
      motivo: z.string().trim().min(3).max(200),
    }),
  );
  const antes = await edadesConfiguradas(db);
  const despues = {
    ...antes,
    [d.pais]: { ...(new Map(Object.entries(antes)).get(d.pais) ?? {}), [d.servicio]: d.edad },
  };
  await db.batch([
    db
      .prepare(
        "INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')",
      )
      .bind(CLAVE_EDADES, JSON.stringify(despues)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'config.edad_minima',
        `config:${CLAVE_EDADES}:${d.pais}:${d.servicio}`,
        JSON.stringify(antes),
        JSON.stringify({ ...despues, motivo: d.motivo }),
      ),
  ]);
  return c.json({ paises: tablaEdades(despues) });
});

conductorPapeles.get('/admin/papeles-conductor/:id/archivo', async (c) => {
  exigir(c, 'admin');
  const d = await base(c)
    .prepare('SELECT clave FROM conductor_documentos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ clave: string }>();
  // C-FICHA-MINIATURAS: «?mini=1» entrega la copia de tarjeta, si ya existe.
  const obj = await fotoPedida(c.env.BUCKET, d?.clave, pideMini(c));
  if (!obj) throw new ErrorDatos('No encontramos ese documento.', undefined, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'private, no-store',
    },
  });
});

/** C-FICHA-MINIATURAS: el navegador del equipo deja la copia de tarjeta de ese papel (una vez). */
conductorPapeles.post('/admin/papeles-conductor/:id/miniatura', async (c) => {
  exigir(c, 'admin');
  const d = await base(c)
    .prepare('SELECT clave FROM conductor_documentos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ clave: string }>();
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  return c.json(await guardarMiniDoc(c.env.BUCKET, d?.clave, bytes), 201);
});

conductorPapeles.put('/admin/papeles-conductor/:id', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['aprobado', 'rechazado']),
      motivo: z.string().trim().max(200).default(''),
      venceEn: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
    }),
  );
  return c.json(await decidirPapelConductor(c.env, base(c), admin.id, c.req.param('id'), d));
});

/**
 * La decisión sobre un papel del conductor (la licencia). Una sola pieza para el botón de la ficha y
 * para la verificación automática (C-KYC-AUTO): mismo requisito cumplido, misma auditoría, la misma
 * marca de quién decidió junto a lo que leyó la IA y el mismo aviso de cuenta activa.
 */
export async function decidirPapelConductor(
  env: Env,
  db: D1Database,
  adminId: string,
  id: string,
  d: { estado: 'aprobado' | 'rechazado'; motivo: string; venceEn?: string | null | undefined },
): Promise<{ estado: 'aprobado' | 'rechazado'; requisitos: string[] }> {
  const admin = { id: adminId };
  if (d.estado === 'rechazado' && !d.motivo)
    throw new ErrorDatos('Escribe el motivo para que la persona sepa qué corregir.', 'motivo', 422);
  const doc = await db
    .prepare(
      "SELECT id, conductor_id, tipo, estado, vence_en FROM conductor_documentos WHERE id = ? AND estado IN ('pendiente', 'aprobado', 'rechazado')",
    )
    .bind(id)
    // `estado` queda en la bitácora: el auditor de Camila necesita saber que antes no estaba aprobado.
    .first<{
      id: string;
      conductor_id: string;
      tipo: string;
      estado: string;
      vence_en: string | null;
    }>();
  if (!doc) throw new ErrorDatos('No encontramos ese documento.', undefined, 404);
  const vence = d.venceEn ?? doc.vence_en;
  const donde = await paisDelConductor(db, doc.conductor_id);
  const perfil = perfilPasajeros(donde.pais);
  // Solo donde el país verifica con documentos el papel cumple requisitos de pasajeros.
  // C-PAPELES-SOLO-PASAJEROS: solo los de pasajeros, salvo que el perfil diga otros explícito.
  const requisitos =
    perfil.antecedentes === 'documentos' ? requisitosQueCumple(perfil, doc.tipo) : [];
  await db.batch([
    db
      .prepare(
        "UPDATE conductor_documentos SET estado = ?, motivo = ?, vence_en = ?, revisado_por = ?, revisado_en = datetime('now') WHERE id = ?",
      )
      .bind(d.estado, d.motivo, vence, admin.id, id),
    ...requisitos.map((r) =>
      db
        .prepare(
          `INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, fuente_id, vence_en, aprobado_por)
           VALUES (?, '', ?, ?, 'documento_conductor', ?, ?, ?)
           ON CONFLICT(conductor_id, vehiculo_id, requisito) DO UPDATE SET estado = excluded.estado,
             fuente = excluded.fuente, fuente_id = excluded.fuente_id, vence_en = excluded.vence_en,
             aprobado_por = excluded.aprobado_por, actualizado_en = datetime('now')`,
        )
        .bind(doc.conductor_id, r, d.estado, id, vence, admin.id),
    ),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'conductor.documento',
        `conductor:${doc.conductor_id}:${id}`,
        JSON.stringify(doc),
        JSON.stringify({ ...d, venceEn: vence, requisitos }),
      ),
  ]);
  // C-PEDIDO-SE-CIERRA: aprobado el papel, lo pedido de nuevo queda cerrado y su pausa levantada.
  if (d.estado === 'aprobado') await cumplirPorAprobacion(db, doc.conductor_id, doc.tipo, adminId);
  // C-VERIFICACION-IA: la decisión de la persona queda al lado de lo que dijo la IA.
  if (doc.tipo === 'licencia_moto' || doc.tipo === 'licencia_conducir')
    await anotarDecisionHumana(env, db, {
      conductorId: doc.conductor_id,
      papel: ['licencia'],
      decision: d.estado,
      por: admin.id,
    });
  // C-BARRA-ACTIVACION: si esta decisión lo dejó listo para recibir carreras, se le avisa (una vez).
  if (d.estado === 'aprobado') await avisarSiQuedoActivo(env, db, doc.conductor_id);
  return { estado: d.estado, requisitos };
}
