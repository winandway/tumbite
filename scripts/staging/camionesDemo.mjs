// Los pasos de Camiones en el sitio de pruebas (Venezuela), sin saber contra qué base corren: la orden
// `camiones-demo.mjs` les da la del sitio de pruebas y la prueba, el servidor en memoria.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import {
  motivosParaNoMontar,
  motivosParaNoPublicar,
  motivosParaNoPublicarATodos,
} from './camionesDemoReglas.mjs';

export const CIUDAD = { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', lat: 8.6219, lng: -71.6506 };

/** Los teléfonos y navegadores donde le sonaría un aviso a `u`. */
const DONDE_SUENA = `(SELECT COUNT(*) FROM dispositivos t WHERE t.usuario_id = u.id AND t.activo = 1)
  + (SELECT COUNT(*) FROM suscripciones_web w WHERE w.usuario_id = u.id)`;

const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
const claveCorta = () =>
  Array.from({ length: 9 }, () => LETRAS.charAt(randomInt(LETRAS.length))).join('');

/** La huella con que el servidor guarda un destino autorizado (`destinosDePruebas.ts`). */
const huella = (tipo, destino) =>
  createHash('sha256').update(`${tipo}:${destino.trim()}`).digest('hex');

/**
 * pedir(metodo, ruta, cuerpo, token) da la respuesta o falla; sql(consulta) da las filas; q escapa;
 * equipo es la sesión del equipo y correoEquipo su cuenta; leer() y guardar(d) son el archivo privado; decir(texto) lo enseña;
 * salud() es la salud del sitio.
 */
export function demoCamiones({
  pedir,
  sql,
  q,
  equipo,
  correoEquipo,
  leer,
  guardar,
  decir,
  url,
  salud,
}) {
  /**
   * A quién le llegaría la carga dirigida al camión `camion`: las mismas condiciones del servidor
   * (`destinos` en camiones/anillos.ts), con los aparatos donde le suena a cada uno.
   */
  const destinatarios = (camion) =>
    sql(
      `SELECT u.id, ${DONDE_SUENA} AS telefonos,
              (SELECT GROUP_CONCAT(COALESCE(t.fabricante, '') || ' ' || COALESCE(t.modelo, ''))
                 FROM dispositivos t WHERE t.usuario_id = u.id AND t.activo = 1) AS aparatos
         FROM vehiculos v JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
         JOIN repartidores d ON d.usuario_id = u.id
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
         LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.id = ${q(camion ?? '')} AND v.tipo = 'carro' AND v.estado = 'aprobado'
          AND COALESCE(f.visible, 1) = 1
        GROUP BY u.id`,
    );
  /**
   * Todos los que podrían recibir una carga para todos: cualquier conductor con camión a la vista en
   * Venezuela (de más, nunca de menos), con cuántos aparatos tiene y cuántos están autorizados a sonar.
   */
  async function todosLosCamiones(lista) {
    const filas = await sql(
      `SELECT u.id, COUNT(*) OVER () AS total,
              CASE WHEN u.correo_confirmado_en IS NULL THEN NULL ELSE u.correo END AS correo,
              (SELECT json_group_array(t.token) FROM dispositivos t WHERE t.usuario_id = u.id) AS telefonos,
              (SELECT json_group_array(w.endpoint) FROM suscripciones_web w WHERE w.usuario_id = u.id) AS navegadores
         FROM usuarios u JOIN repartidores d ON d.usuario_id = u.id
         JOIN zonas z ON z.id = d.zona_id AND z.pais = 'VE'
         JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
        WHERE u.activo = 1 AND EXISTS (
          SELECT 1 FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
           WHERE v.conductor_id = u.id AND v.tipo = 'carro' AND v.estado = 'aprobado'
             AND v.carroceria IS NOT NULL AND COALESCE(f.visible, 1) = 1)`,
    );
    if (!filas.length || filas.some((f) => f.total !== filas.length))
      throw new Error('PARADA: la base no dio la lista entera de camiones');
    return filas.map((f) => {
      const suyos = [
        ...JSON.parse(f.telefonos).map((t) => huella('expo', t)),
        ...JSON.parse(f.navegadores).map((w) => huella('web', w)),
      ];
      const autorizados = suyos.filter((h) => lista.includes(h)).length;
      return { id: f.id, correo: f.correo, aparatos: suyos.length, autorizados };
    });
  }
  const autorizados = async () => {
    const [f] = await sql("SELECT valor FROM config WHERE clave = 'avisos_autorizados_pruebas'");
    return JSON.parse(f?.valor ?? '[]');
  };
  const general = async () =>
    (await pedir('GET', '/datos/admin/servicios', undefined, equipo)).servicios.find(
      (s) => s.id === 'camiones',
    )?.estado;
  const ciudades = async () =>
    (await pedir('GET', '/datos/admin/camiones', undefined, equipo)).zonas;
  const ciudadAhora = async () => (await ciudades()).find((z) => z.id === CIUDAD.id);

  /** Las cuentas que usa el guion, con sus teléfonos. No cambia nada. */
  async function revisar() {
    const { config } = await pedir('GET', '/datos/admin/camiones', undefined, equipo);
    const ciudad = await ciudadAhora();
    const d = leer();
    const suena = async (correo) =>
      (
        await sql(
          `SELECT ${DONDE_SUENA} AS n, u.telefono FROM usuarios u WHERE u.correo = ${q(correo)}`,
        )
      )[0];
    // Al cliente le suena cada precio y cada mensaje: ni teléfono, ni navegador, ni celular en su cuenta.
    const cliente = d?.cliente?.id ? await suena(d.cliente.correo) : { n: 0, telefono: null };
    const propias = {
      equipo: (await suena(correoEquipo))?.n,
      cliente: cliente?.n,
      celularCliente: cliente ? cliente.telefono : undefined,
      conductor: d?.conductor?.id ? (await suena(d.conductor.correo))?.n : 0,
    };
    const motivos = motivosParaNoMontar({ smsActivo: config?.smsActivo, propias });
    decir(`${CIUDAD.nombre}: ${ciudad?.estado}; cargas abiertas: ${ciudad?.cargasAbiertas}`);
    decir(
      `suenan: equipo ${propias.equipo}, cliente ${propias.cliente}, conductor ${propias.conductor}`,
    );
    decir(motivos.length ? `NO se puede: ${motivos.join('; ')}` : 'se puede');
    return motivos;
  }
  async function exigirSoloLasMias() {
    const motivos = await revisar();
    if (motivos.length) throw new Error(`PARADA: ${motivos.join('; ')}`);
  }

  const entrar = async ({ correo, clave }) =>
    (await pedir('POST', '/datos/cuentas/entrar', { correo, clave })).token;
  const idDe = async ({ correo }) =>
    (await sql(`SELECT id FROM usuarios WHERE correo = ${q(correo)}`))[0]?.id;
  const camionDe = async (id) =>
    (await sql(`SELECT id FROM vehiculos WHERE conductor_id = ${q(id)}`))[0]?.id;

  /**
   * Correo de un dominio que no existe; celular, solo el conductor y de una serie imposible (0400). El correo
   * y la clave se guardan ANTES de registrar: si algo se corta, se retoma y se puede retirar.
   */
  async function cuenta(d, papel, nombre, rol) {
    let c = papel === 'conductor' ? d.conductor : d.cliente;
    if (!c) {
      c = {
        correo: `camion.${papel}.${randomInt(1e4, 1e5)}@prueba.invalid`,
        // La del conductor se escribe a mano en un teléfono: corta y sin letras que se confundan.
        clave: papel === 'conductor' ? claveCorta() : randomBytes(18).toString('base64url'),
      };
      Object.assign(d, { [papel]: c });
      guardar(d);
    }
    c.id = await idDe(c);
    if (!c.id)
      c.id = (
        await pedir('POST', '/datos/cuentas/registro', {
          nombre,
          ...c,
          id: undefined,
          rol,
          idioma: 'es',
        })
      ).usuario.id;
    guardar(d);
    const celular = rol === 'repartidor' ? `+58400${randomInt(1e6, 1e7)}` : null;
    await sql(
      `UPDATE usuarios SET es_prueba = 1, telefono = ${q(celular)},
         telefono_verificado_en = ${celular ? "datetime('now')" : 'NULL'}, zona_id = ${q(CIUDAD.id)}, lugar_pais = 'VE',
         lugar_estado = 'Mérida', lugar_ciudad = ${q(CIUDAD.nombre)}, lugar_id = 've-mer-el-vigia',
         lugar_lat = ${CIUDAD.lat}, lugar_lng = ${CIUDAD.lng}, lugar_en = datetime('now')
       WHERE id = ${q(c.id)}`,
    );
    return c;
  }

  async function conductor(d) {
    const c = await cuenta(d, 'conductor', 'Ramón Conductor', 'repartidor');
    if (c.listo) return;
    const token = await entrar(c);
    await sql(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (${q(c.id)}, ${q(CIUDAD.id)})
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    );
    c.camion = await camionDe(c.id);
    if (!c.camion)
      c.camion = (
        await pedir(
          'POST',
          '/datos/conductor/vehiculos',
          {
            ...{ tipo: 'carro', carroceria: 'camion_mudanza', marca: 'Ford', modelo: 'Cargo 815' },
            ...{ anio: 2016, color: 'Blanco', plazas: 2, placa: `ZZ${randomInt(1e4, 1e5)}` },
          },
          token,
        )
      ).id;
    guardar(d);
    for (const tipo of ['registro', 'seguro', 'foto_frente'])
      await sql(
        `INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado)
         VALUES (${q(`cam-${tipo}-${c.camion}`)}, ${q(c.camion)}, ${q(tipo)}, 'doc', 'aprobado')`,
      );
    // La base solo deja aprobar lo que pasó por revisión.
    await sql(
      `UPDATE vehiculos SET estado = 'en_revision' WHERE id = ${q(c.camion)} AND estado = 'registrado'`,
    );
    await sql(
      `UPDATE vehiculos SET estado = 'aprobado' WHERE id = ${q(c.camion)} AND estado = 'en_revision'`,
    );
    await sql(
      `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en)
       VALUES (${q(c.id)}, 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'))
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', revisado_en = datetime('now')`,
    );
    // El aviso de la revisión de documentos, ya visto: si no, tapa el inicio de Driver.
    await sql(
      `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version)
       VALUES (${q(c.id)}, 0, 'aviso-2026-12-10/web')
       ON CONFLICT(conductor_id) DO UPDATE SET texto_version = excluded.texto_version`,
    );
    const { terminosPorAceptar } = await pedir('GET', '/datos/repartidor/estado', undefined, token);
    if (terminosPorAceptar)
      await pedir('POST', '/datos/repartidor/terminos', { version: terminosPorAceptar }, token);
    c.listo = true;
    guardar(d);
  }
  const mostrar = async (c, visible) =>
    pedir(
      'PUT',
      '/datos/conductor/camiones/ficha',
      {
        ...{ vehiculoId: c.camion, capacidadKg: 6000, volumenM3: 27 },
        ...{ nota: 'Ayudante y lona.', visible },
      },
      await entrar(c),
    );
  const encender = (activo) =>
    pedir('PUT', `/datos/admin/camiones/zonas/${CIUDAD.id}`, { activo }, equipo);

  async function montar() {
    await exigirSoloLasMias();
    const d = leer() ?? { url, ciudad: CIUDAD };
    // Antes de tocar nada: encender la ciudad también enciende el servicio general, y hay que devolverlo.
    if (!d.montado) {
      const antes = await general();
      // Con el servicio general apagado, una ciudad marcada no se ve; al encenderlo, se abriría también.
      const otras = (await ciudades()).filter(
        (z) => z.id !== CIUDAD.id && z.estado === 'disponible',
      ).length;
      if (antes !== 'disponible' && otras)
        throw new Error(`PARADA: también se abriría Camiones en ${otras} ciudad(es) más`);
      Object.assign(d, { montado: true, general: antes });
    }
    guardar(d);
    await conductor(d);
    await cuenta(d, 'cliente', 'Paula Cliente', 'cliente');
    await mostrar(d.conductor, true);
    await encender(true);
    decir(
      `montado en ${url}, ${CIUDAD.nombre}. Entra en el teléfono AHORA, no antes: hay una sola sesión`,
    );
  }

  /** Los conductores que pueden recibir la carga; para la dirigida, solo el de ejemplo. */
  async function previstos(d, paraTodos) {
    if (!paraTodos) {
      const van = await destinatarios(d.conductor.camion);
      const motivos = motivosParaNoPublicar(van, d.conductor.id);
      if (motivos.length) throw new Error(`PARADA: ${motivos.join('; ')}`);
      decir(`le llegará solo al conductor de ejemplo, en: ${van[0].aparatos ?? 'un navegador'}`);
      return [d.conductor.id];
    }
    const { avisosPruebas: filtro } = await salud();
    const lista = await autorizados();
    const camiones = await todosLosCamiones(lista);
    const motivos = motivosParaNoPublicarATodos({
      ...{ filtro, lista, camiones, conductorId: d.conductor.id },
    });
    if (motivos.length) throw new Error(`PARADA: ${motivos.join('; ')}`);
    decir(`puede llegarle a ${camiones.length} camiones; solo suena el de ejemplo`);
    return camiones.map((c) => c.id);
  }

  async function publicar(paraTodos) {
    const d = leer();
    if (!d?.montado || !d.conductor?.listo || !d.cliente?.id) throw new Error('primero: montar');
    await exigirSoloLasMias();
    const dia = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const token = await entrar(d.cliente);
    // Lo último antes de publicar: a quién le llegaría.
    const esperados = await previstos(d, paraTodos);
    const r = await pedir(
      'POST',
      '/datos/camiones/cargas',
      {
        ...{ zonaId: CIUDAD.id, dia, quienCarga: 'conductor', pisoRecoger: 0, pisoEntregar: 2 },
        // Dirigida a ESE camión, el servidor no se la avisa a ningún otro; sin él, es para todos.
        ...(paraTodos ? {} : { camionId: d.conductor.camion }),
        queLleva: 'Una nevera, un juego de sala y diez cajas',
        ...{ recoger: 'Avenida Principal, casa 10', entregar: 'Calle 2, edificio 5' },
      },
      token,
    );
    // Lo que de verdad salió: el registro de Camiones y la campana de cada cuenta.
    const avisos = await sql(
      `SELECT canal, conductor_id AS id FROM camiones_avisos WHERE carga_id = ${q(r.id)}
       UNION ALL SELECT 'campana', usuario_id FROM avisos_enviados
         WHERE instr(COALESCE(datos_json, ''), ${q(r.id)}) > 0`,
    );
    const ajenos = avisos.filter((a) => !esperados.includes(a.id)).length;
    const aCuantos = new Set(avisos.filter((a) => a.canal === 'aviso').map((a) => a.id));
    decir(`carga ${r.id}; avisos: ${avisos.map((a) => a.canal).join(', ') || 'ninguno'}`);
    decir(`avisada a ${aCuantos.size} camión(es)`);
    if (ajenos) throw new Error(`PARADA: ${ajenos} aviso(s) a otra cuenta. Avisa a Gerencia`);
    // Para todos y solo le llegó a uno: salió, pero no mide el reparto entre varios.
    return aCuantos.has(d.conductor.id) && (!paraTodos || aCuantos.size > 1);
  }
  const carga = () => publicar(false);
  const publica = () => publicar(true);

  /** Retira lo que haya, también lo que quedó a medias. Un paso que falla no frena a los demás. */
  async function desmontar() {
    const d = leer();
    if (!d) {
      decir('no hay nada montado');
      return true;
    }
    const fallos = [];
    const intentar = async (que, hacer) => {
      try {
        await hacer();
      } catch (e) {
        fallos.push(`${que}: ${e.message}`);
      }
    };
    await intentar('apagar la ciudad', async () => {
      await encender(false);
      if (d.general && d.general !== 'disponible')
        await pedir('PUT', '/datos/admin/servicios/camiones', { estado: d.general }, equipo);
    });
    await intentar('cerrar las cargas', async () => {
      const id = d.cliente && (await idDe(d.cliente));
      if (!id) return;
      const abiertas = await sql(
        `SELECT id FROM camiones_cargas WHERE cliente_id = ${q(id)} AND estado = 'abierta'`,
      );
      if (!abiertas.length) return;
      const token = await entrar(d.cliente);
      for (const g of abiertas)
        await pedir('POST', `/datos/camiones/cargas/${g.id}/cerrar`, {}, token);
    });
    await intentar('esconder el camión', async () => {
      const id = d.conductor && (await idDe(d.conductor));
      if (!id) return;
      await sql(`UPDATE repartidores SET conectado = 0 WHERE usuario_id = ${q(id)}`);
      const camion = await camionDe(id);
      if (camion) await mostrar({ ...d.conductor, camion }, false);
    });
    await intentar('comprobar', async () => {
      const ciudad = await ciudadAhora();
      if (ciudad?.estado !== 'suspendido') throw new Error(`la ciudad quedó ${ciudad?.estado}`);
      const id = d.cliente && (await idDe(d.cliente));
      const [mias] = await sql(
        `SELECT COUNT(*) AS n FROM camiones_cargas WHERE cliente_id = ${q(id ?? '')} AND estado = 'abierta'`,
      );
      if (mias?.n !== 0) throw new Error(`quedan ${mias?.n} cargas abiertas`);
      const ahora = await general();
      if (d.general && ahora !== d.general) throw new Error(`el servicio general quedó ${ahora}`);
    });
    for (const f of fallos) decir(`FALTA ${f}`);
    if (fallos.length) return false;
    guardar({ ...d, montado: false });
    decir(`desmontado: ${CIUDAD.nombre} apagada, sin cargas y con el camión escondido`);
    return true;
  }
  return { revisar, montar, carga, publica, desmontar };
}
