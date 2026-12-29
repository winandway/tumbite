import { correoCanonico } from '@tumbite/compartido';
import { baseCentral } from './celdas';
import type { Env } from './env';
import { PREFIJO_CAPTURA as PREFIJO_CAPTURA_RECARGA } from './recargasPagoMovil';
import { borrarCarpeta } from './archivosPorBorrar';
import { borrarPuertasDeUsuario } from './rutas/fotoPuerta';
import { SQL_FLETE_VIVO } from './camiones/comun';
import { ErrorDatos } from './validar';
import { PERSONAS_DE_CUENTA } from './casosSoporte/codigos';
import { capturasDeCamila, sentenciasBorrarDeCamila } from './camila/memoria';
import { liberarSaldoViaje, saldoLibroCliente, sentenciasCierreSaldo } from './saldoCliente';
import { vencerLotes } from './saldoLotes';
import { MARCAS_RETIRADAS } from './recorridoGps';

/**
 * C-CAMILA-AUDITOR: los asuntos de esa persona y su historial. Va antes de borrar sus conversaciones,
 * porque el asunto se reconoce también por el mensaje del que salió (dos fichas pudieron unirse).
 */
function sentenciasBorrarDelAuditor(
  db: D1Database,
  ...persona: [usuarioId: string, correo: string, canonico: string, telefono: string]
) {
  const suyos = `SELECT id FROM auditor_asuntos WHERE persona_id IN (SELECT id FROM camila_personas
      WHERE usuario_id = ?1 OR correo = ?2 OR correo = ?3 OR telefono = ?4)
    UNION SELECT id FROM camila_mensajes WHERE persona_id IN (SELECT id FROM camila_personas
      WHERE usuario_id = ?1 OR correo = ?2 OR correo = ?3 OR telefono = ?4)`;
  return [
    db.prepare(`DELETE FROM auditor_historial WHERE asunto_id IN (${suyos})`).bind(...persona),
    db.prepare(`DELETE FROM auditor_asuntos WHERE id IN (${suyos})`).bind(...persona),
  ];
}

/**
 * C-BORRAR-DESDE-SUPERADMIN (4 nov 2026): el borrado de una cuenta, en UNA sola pieza. Lo usan la app
 * (DELETE /datos/cuentas/yo, la persona borra la suya) y el superadmin (soporte borra una cuenta
 * creada con un correo equivocado). Lo que prometen la política de privacidad y /delete-account:
 * datos personales fuera, importes guardados sin nombre (C-BORRADO-COMPLETO). Con un pedido en
 * curso no se borra (409).
 */
export async function borrarCuenta(
  env: Pick<Env, 'BUCKET' | 'DB' | 'DB_CENTRAL'>,
  db: D1Database,
  u: { id: string; correo: string },
  /**
   * C-SALDO-CLIENTE (I4): la persona ya vio el aviso «Tienes X $ de Saldo Divoox; si borras tu cuenta lo
   * pierdes» y lo confirmó. El superadmin (que borra por un correo equivocado) pasa true.
   */
  opciones: { saldoAceptado?: boolean } = {},
): Promise<void> {
  const activo = await db
    .prepare(
      "SELECT 1 FROM pedidos WHERE (cliente_id = ? OR repartidor_id = ?) AND estado IN ('pagado','aceptado','listo','en_camino')",
    )
    .bind(u.id, u.id)
    .first();
  if (activo)
    throw new ErrorDatos(
      'Tienes un pedido en curso. Espera a que termine para borrar tu cuenta.',
      undefined,
      409,
    );
  // C-RETIRO-PAGO-MOVIL: tampoco con un retiro que su Gerente de Zona todavía tiene que pagarle (el
  // Gerente necesita sus datos para transferir; si borra la cuenta, quedaría sin a dónde mandarlo).
  const retiroPorPagar = await db
    .prepare("SELECT 1 FROM retiros_pago_movil WHERE conductor_id = ? AND estado = 'pendiente'")
    .bind(u.id)
    .first();
  if (retiroPorPagar)
    throw new ErrorDatos(
      'Tienes un retiro esperando a tu Gerente de Zona. Espera a que te lo pague para borrar tu cuenta.',
      undefined,
      409,
    );
  // C-BORRADO-RECARGAS: tampoco con una compra de saldo que todavía no confirman. Si ya pagó, ese saldo
  // es suyo: primero se confirma o se rechaza, y después puede borrar la cuenta.
  const recargaPorConfirmar = await db
    .prepare("SELECT 1 FROM recargas_pago_movil WHERE conductor_id = ? AND estado = 'pendiente'")
    .bind(u.id)
    .first();
  if (recargaPorConfirmar)
    throw new ErrorDatos(
      'Tienes una compra de saldo esperando a que la confirmen. Si ya pagaste, ese saldo es tuyo: espera la respuesta y después podrás borrar tu cuenta.',
      undefined,
      409,
    );
  // C-BORRADO-SERVICIOS (16 nov 2026): tampoco con un viaje o un envío en curso, como pasajero o
  // como conductor. Antes el 409 solo miraba los pedidos de comida.
  const viajeActivo = await db
    .prepare(
      "SELECT 1 FROM operaciones WHERE (cliente_id = ?1 OR conductor_id = ?1) AND estado_general IN ('buscando','asignada','en_curso')",
    )
    .bind(u.id)
    .first();
  if (viajeActivo)
    throw new ErrorDatos(
      'Tienes un viaje o un envío en curso. Espera a que termine para borrar tu cuenta.',
      undefined,
      409,
    );
  // C-CAMIONES-CLASIFICADOS (26 dic 2026): tampoco con un flete de camión contratado sin terminar, como
  // cliente o como conductor, ni con uno que el equipo está revisando: el otro se quedaría solo.
  const fleteVivo = await db
    .prepare(
      `SELECT 1 FROM camiones_acuerdos a WHERE (a.cliente_id = ?1 OR a.conductor_id = ?1) AND ${SQL_FLETE_VIVO} LIMIT 1`,
    )
    .bind(u.id)
    .first();
  if (fleteVivo)
    throw new ErrorDatos(
      'Tienes un flete de camión en curso. Termínalo o cancélalo antes de borrar tu cuenta.',
      undefined,
      409,
    );
  // C-CUENTA-UNICA-RESTAURANTE: el dueño de un restaurante activo no borra su cuenta personal sin
  // antes cerrarlo o traspasarlo (el restaurante es un negocio aparte, con su dinero y su equipo).
  const negocio = await db
    .prepare(
      'SELECT 1 FROM duenos_negocio d JOIN usuarios n ON n.id = d.negocio_id WHERE d.persona_id = ? AND n.activo = 1',
    )
    .bind(u.id)
    .first();
  if (negocio)
    throw new ErrorDatos(
      'Eres dueño de un restaurante en Divoox. Escríbenos a soporte para cerrarlo o traspasarlo antes de borrar tu cuenta.',
      undefined,
      409,
    );
  // C-SALDO-CLIENTE (revisión del 25 nov): un uso del Saldo Divoox que quedó abierto de un viaje que
  // ya no está en curso. Si el viaje no se hizo, el saldo vuelve ahora (y se cierra con la cuenta); si
  // se hizo y su cierre se cortó (o el equipo lo revisa), se espera: nunca se borra con dinero colgado.
  const { results: usosAbiertos } = await db
    .prepare(
      `SELECT u.operacion_id, u.estado, o.estado_general FROM operaciones o
         JOIN usos_saldo_divoox u ON u.operacion_id = o.id
        WHERE o.cliente_id = ? AND u.estado IN ('apartado', 'en_revision') LIMIT 20`,
    )
    .bind(u.id)
    .all<{ operacion_id: string; estado: string; estado_general: string }>();
  for (const x of usosAbiertos) {
    if (x.estado === 'apartado' && ['cancelada', 'sin_conductor'].includes(x.estado_general))
      await liberarSaldoViaje(db, x.operacion_id, 'cuenta_borrada');
    else
      throw new ErrorDatos(
        'Tienes un pago con tu Saldo Divoox de un viaje que todavía estamos cerrando. Inténtalo de nuevo en unos minutos; si sigue igual, escríbenos a soporte.',
        'saldoDivoox',
        409,
      );
  }
  // C-SALDO-CLIENTE (I4): con Saldo Divoox, el borrado NO se frena (las tiendas exigen poder borrar),
  // pero solo después del aviso con el monto y su confirmación explícita.
  // C-SALDO-LOTES: lo vencido deja antes su movimiento; así el saldo que se cierra es el del libro.
  await vencerLotes(db, { clienteId: u.id });
  const saldoDivoox = await saldoLibroCliente(db, u.id);
  if (saldoDivoox > 0 && !opciones.saldoAceptado)
    throw new ErrorDatos(
      'Tienes Saldo Divoox y, si borras tu cuenta, lo pierdes. Para borrar tu cuenta con Saldo Divoox, actualiza la app o hazlo desde divoox.com/es/delete-account.',
      'saldoDivoox',
      409,
    );
  // C-BORRADO-SERVICIOS: las claves de las fotos de recogida y de entrega de sus pedidos (como
  // cliente o como repartidor) y de sus envíos, y de su selfie con casco, para borrar los archivos.
  const misPedidos = 'SELECT id FROM pedidos WHERE cliente_id = ?1 OR repartidor_id = ?1';
  const misOperaciones = 'SELECT id FROM operaciones WHERE cliente_id = ?1 OR conductor_id = ?1';
  const fotosServicios = (
    await db
      .prepare(
        `SELECT clave FROM evidencias WHERE clave != '' AND pedido_id IN (${misPedidos})
         UNION SELECT foto_recogida FROM envios_persona WHERE foto_recogida IS NOT NULL AND operacion_id IN (${misOperaciones})
         UNION SELECT foto_entrega FROM envios_persona WHERE foto_entrega IS NOT NULL AND operacion_id IN (${misOperaciones})
         UNION SELECT clave FROM selfies_casco WHERE usuario_id = ?1
         UNION SELECT clave FROM selfies_control WHERE usuario_id = ?1 AND clave != ''`,
      )
      .bind(u.id)
      .all<{ clave: string }>()
  ).results.map((f) => f.clave);
  // C-UNIONES-D1: la base real no admite más de cinco consultas unidas; el comprobante del pago de
  // la comida (C-COMIDA-PAGO-RESTAURANTE) va en su propia consulta.
  fotosServicios.push(
    ...(
      await db
        .prepare(
          'SELECT comprobante_clave AS clave FROM pagos_comida WHERE cliente_id = ? AND comprobante_clave IS NOT NULL',
        )
        .bind(u.id)
        .all<{ clave: string }>()
    ).results.map((f) => f.clave),
  );
  // C-AGUA-RECARGA: las fotos de los botellones vacíos (recogidos y devueltos) de sus recargas.
  fotosServicios.push(
    ...(
      await db
        .prepare(
          `SELECT foto_vacios AS clave FROM recargas_pedido WHERE foto_vacios IS NOT NULL AND pedido_id IN (${misPedidos})
           UNION SELECT foto_devueltos FROM recargas_pedido WHERE foto_devueltos IS NOT NULL AND pedido_id IN (${misPedidos})`,
        )
        .bind(u.id)
        .all<{ clave: string }>()
    ).results.map((f) => f.clave),
  );
  const comoPasajero = 'SELECT id FROM operaciones WHERE cliente_id = ?1';
  // C-BORRADO-SERVICIOS, tercera vuelta: el correo y el teléfono canónicos, para encontrar las
  // invitaciones de empresas y restaurantes que lo nombran aunque no las haya aceptado.
  const canon = await db
    .prepare('SELECT correo_canonico, telefono_canonico, telefono FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{
      correo_canonico: string | null;
      telefono_canonico: string | null;
      telefono: string | null;
    }>();
  // C-BORRADO-SERVICIOS, cuarta vuelta: sus casos de soporte (por usuario o por su correo) se listan
  // ANTES del lote, porque el lote les cambia el correo y les vacía datos_json, donde la queja guarda
  // su foto (datos_json.foto, archivo quejas/<ticket>/…). Con esta lista se borran adjuntos y archivos.
  const misTickets = (
    await db
      .prepare('SELECT id, datos_json FROM tickets WHERE usuario_id = ?1 OR correo = ?2')
      .bind(u.id, u.correo)
      .all<{ id: string; datos_json: string }>()
  ).results;
  const idsTickets = JSON.stringify(misTickets.map((t) => t.id));
  const fotosQueja = [
    ...(
      await db
        .prepare(
          'SELECT clave FROM ticket_adjuntos WHERE ticket_id IN (SELECT value FROM json_each(?))',
        )
        .bind(idsTickets)
        .all<{ clave: string }>()
    ).results.map((f) => f.clave),
    ...misTickets
      .map((t) => {
        try {
          return (JSON.parse(t.datos_json || '{}') as { foto?: unknown }).foto;
        } catch {
          return undefined; // datos_json dañado: igual se borra la carpeta quejas/<ticket>/ abajo
        }
      })
      .filter((f): f is string => typeof f === 'string' && f !== ''),
  ];
  // C-BORRADO-CHAT (16 nov 2026): las claves de las fotos que mandó en los chats, para borrar los
  // archivos después de vaciar las filas.
  const fotosChat = (
    await db
      .prepare(
        'SELECT foto_clave FROM mensajes_pedido WHERE de_usuario_id = ? AND foto_clave IS NOT NULL',
      )
      .bind(u.id)
      .all<{ foto_clave: string }>()
  ).results.map((f) => f.foto_clave);
  // C-CAMILA-FALLOS: las capturas de sus reportes de fallo se listan antes del lote (que borra las filas).
  const capturasCamila = await capturasDeCamila(
    db,
    u.id,
    u.correo,
    canon?.telefono_canonico ?? null,
  );
  // Primero los archivos y después las filas: si el almacén falla, el borrado se corta aquí y las
  // claves siguen en la base para reintentar (nunca queda una captura sin fila que la apunte).
  if (env.BUCKET && capturasCamila.length) await env.BUCKET.delete(capturasCamila);
  // C-CASOS-SOPORTE-CAPTURAS: una captura de un caso se borra cuando borra su cuenta la afectada
  // (suelen ser sus comprobantes de pago) O la gerencia que pidió el caso y la mandó, lo que pase
  // primero. Ninguna queda para siempre; el texto del caso se conserva sin la imagen. Primero los
  // archivos, después las filas.
  const CASOS_CON_SUS_CAPTURAS = `SELECT c.id FROM casos_soporte c
    WHERE c.afectado_id = ?1 OR c.persona_id IN (${PERSONAS_DE_CUENTA})`;
  // Por tandas, y de cada tanda se borran solo las filas cuyos archivos ya se borraron: con muchas
  // capturas no queda un archivo sin fila que lo apunte.
  for (let tanda = 0; tanda < 50; tanda++) {
    const capturasCasos = (
      await db
        .prepare(
          `SELECT a.id, a.clave FROM casos_soporte_adjuntos a
            WHERE a.caso_id IN (${CASOS_CON_SUS_CAPTURAS}) LIMIT 500`,
        )
        .bind(u.id)
        .all<{ id: string; clave: string }>()
    ).results;
    if (!capturasCasos.length) break;
    // Sin almacén no se borran las filas: quedan apuntando a sus archivos para el próximo intento.
    if (!env.BUCKET) break;
    await env.BUCKET.delete(capturasCasos.map((f) => f.clave));
    await db
      .prepare('DELETE FROM casos_soporte_adjuntos WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(capturasCasos.map((f) => f.id)))
      .run();
  }
  // C-SALDO-CLIENTE (I4): el saldo se cierra a cero con su movimiento propio y, si había prepago real,
  // queda un caso en la bandeja de dinero para devolverlo.
  // En el MISMO lote que el borrado (atómico): si el borrado falla, el saldo no queda en cero.
  const cierreSaldo = saldoDivoox > 0 ? (await sentenciasCierreSaldo(db, u.id)).sentencias : [];
  // Si el saldo cambió entre la lectura y el lote (una carga del equipo, un viaje), el lote entero se
  // cae (un movimiento de 0 no pasa la regla de la tabla) y se dice en palabras: nunca un 500, nunca
  // una cuenta borrada con saldo vivo.
  const guardaSaldo = db
    .prepare(
      `INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, concepto, referencia, motivo)
       SELECT ?1, ?2, 0, 'ajuste', ?1, 'El saldo cambió durante el borrado'
        WHERE (SELECT COALESCE(SUM(monto), 0) FROM saldo_cliente_movimientos WHERE cliente_id = ?2) <> ?3`,
    )
    .bind(`guarda-borrado:${crypto.randomUUID()}`, u.id, saldoDivoox);
  const lote: D1PreparedStatement[] = [
    guardaSaldo,
    ...cierreSaldo,
    // C-CAMILA-BORRADO: sus conversaciones con soporte (Camila) se borran enteras.
    // Antes de eliminar la conversación, incluir las fichas que se unieron desde la revisión.
    db
      .prepare(
        `DELETE FROM revision_gerencia WHERE cuenta=?1 OR destino=?2 COLLATE NOCASE
      OR persona IN (SELECT id FROM camila_personas WHERE usuario_id=?1 OR correo=?2 OR correo=?3 OR telefono=?4)
      OR pregunta_id IN (SELECT id FROM camila_mensajes WHERE persona_id IN
      (SELECT id FROM camila_personas WHERE usuario_id=?1 OR correo=?2 OR correo=?3 OR telefono=?4))`,
      )
      .bind(u.id, u.correo, correoCanonico(u.correo), canon?.telefono_canonico ?? '-'),
    // C-CAMILA-AUDITOR: sus asuntos y su historial, antes que los mensajes de los que salen.
    ...sentenciasBorrarDelAuditor(
      db,
      u.id,
      u.correo,
      correoCanonico(u.correo),
      canon?.telefono_canonico ?? '-',
    ),
    ...sentenciasBorrarDeCamila(db, u.id, u.correo, canon?.telefono_canonico ?? null),
    db
      .prepare(
        // C-REGISTRO-TODO-EL-PAIS: también dónde vivía (país, estado, ciudad, punto y su espera).
        `UPDATE usuarios SET correo = ?, nombre = 'Cuenta borrada', telefono = NULL, fecha_nacimiento = NULL, clave_hash = 'borrada', activo = 0, correo_canonico = NULL, telefono_canonico = NULL,
           lugar_pais = NULL, lugar_estado = NULL, lugar_municipio = NULL, lugar_ciudad = NULL, lugar_id = NULL,
           lugar_lat = NULL, lugar_lng = NULL, lugar_en = NULL, lugar_espera = NULL, lugar_paso_en = NULL WHERE id = ?`,
      )
      .bind(`borrada-${u.id}@tumbite.invalid`, u.id),
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(u.id),
    // C-SALDO-BIENVENIDA: la bienvenida que esperaba su primera cotización ya no hace falta.
    db.prepare('DELETE FROM saldo_bienvenida_pendiente WHERE cliente_id = ?').bind(u.id),
    // C-ID-DEL-PAIS: los ID viejos del conductor se van con su cuenta.
    db.prepare('DELETE FROM codigos_repartidor_anteriores WHERE usuario_id = ?').bind(u.id),
    // C-KYC-AUTO: la huella de la cara se borra con la cuenta (la de mala conducta se queda).
    db.prepare('DELETE FROM huellas_caras WHERE usuario_id = ? AND mala_conducta = 0').bind(u.id),
    db
      .prepare('UPDATE repartidores SET conectado = 0, lat = NULL, lng = NULL WHERE usuario_id = ?')
      .bind(u.id),
    // Lo que prometen la política de privacidad y la página /delete-account: se quitan direcciones,
    // indicaciones y ubicación de sus pedidos y el texto de sus calificaciones. Los importes se
    // guardan (impuestos y contabilidad). Candado C-BORRADO-COMPLETO.
    db
      .prepare(
        "UPDATE pedidos SET direccion = 'Dirección borrada', notas = '', lat = NULL, lng = NULL, direccion_id = NULL WHERE cliente_id = ?",
      )
      .bind(u.id),
    db
      .prepare(
        "UPDATE calificaciones SET comentario = '' WHERE pedido_id IN (SELECT id FROM pedidos WHERE cliente_id = ?)",
      )
      .bind(u.id),
    // C-BORRADO-DIRECCIONES (15 nov 2026): las direcciones guardadas y las fotos de la puerta se
    // van con la cuenta. Antes se quedaban: la casa de la persona seguía en la base.
    db
      .prepare(
        'DELETE FROM direcciones_fotos WHERE direccion_id IN (SELECT id FROM direcciones_cliente WHERE usuario_id = ?)',
      )
      .bind(u.id),
    db.prepare('DELETE FROM direcciones_cliente WHERE usuario_id = ?').bind(u.id),
    // C-DIVOOX-ONE: lo que la persona le dijo a Divoox One y las tarjetas con sus lugares.
    db.prepare('DELETE FROM one_frases WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM one_propuestas WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM dispositivos WHERE usuario_id = ?').bind(u.id),
    // C-VERSION-SOLA: con qué versión de la app pidió (por persona).
    db.prepare('DELETE FROM version_usuario WHERE usuario_id = ?').bind(u.id),
    // C-PRACTICA-SIN-ATAJOS: dónde estaba el repartidor al aceptar una práctica (su ubicación).
    db.prepare('DELETE FROM practica_ancla WHERE repartidor_id = ?').bind(u.id),
    // C-CUENTA-UNICA: sus papeles y el vínculo con restaurantes ya cerrados se van con la persona.
    db.prepare('DELETE FROM usuario_papeles WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM duenos_negocio WHERE persona_id = ?').bind(u.id),
    // C-CAMPANA-SE-VACIA: hasta cuándo vio cada campana.
    db.prepare('DELETE FROM campana_vista WHERE usuario_id = ?').bind(u.id),
    // C-VOZ-BIENVENIDA: si apagó la voz de bienvenida.
    db.prepare('DELETE FROM voz_viaje_conductor WHERE conductor_id = ?').bind(u.id),
    // C-GERENTE-CONTACTO: los datos que el Gerente dejó para su equipo (teléfono, pago móvil, dónde vende).
    db.prepare('DELETE FROM gerente_contacto WHERE usuario_id = ?').bind(u.id),
    // C-BIENVENIDA-GRUPO-ZONA: si ya vio la bienvenida con el grupo de su zona.
    db.prepare('DELETE FROM bienvenida_grupo_vista WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM bienvenida_grupo_publico_vista WHERE usuario_id = ?').bind(u.id),
    // C-CUENTAS-TRABADAS y C-OFERTAS-SIN-RESPUESTA: su fila en la lista, sus alertas y sus desconexiones.
    db
      .prepare(
        'DELETE FROM contactos_seguimiento_zona WHERE incidente_id IN (SELECT id FROM cuentas_trabadas WHERE conductor_id = ?)',
      )
      .bind(u.id),
    db.prepare('DELETE FROM cuentas_trabadas WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM cuentas_trabadas_alertas WHERE conductor_id = ?').bind(u.id),
    // C-TRABADAS-AUTO: el seguimiento automático de su caso.
    db.prepare('DELETE FROM trabadas_seguimiento WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM conductor_desconexiones WHERE conductor_id = ?').bind(u.id),
    // C-HISTORIAL-DESCONEXIONES: después de pasarlo a desconectado (el disparador anota esa fila).
    db.prepare('DELETE FROM historial_conexion WHERE conductor_id = ?').bind(u.id),
    // C-CONEXION-INTENTOS: cuándo se conectó y por qué no pudo.
    db.prepare('DELETE FROM conexion_intentos WHERE conductor_id = ?').bind(u.id),
    // C-VERIFICACIONES-EN-VIVO: el aviso al equipo de su verificación.
    db.prepare('DELETE FROM avisos_verificacion WHERE usuario_id = ?').bind(u.id),
    // C-AVISOS-GUARDADOS: lo que llegó a su campana se va con la cuenta.
    db.prepare('DELETE FROM avisos_enviados WHERE usuario_id = ?').bind(u.id),
    // C-AVISOS-GENERALES: su bandeja de avisos generales (lo que le llegó y lo que abrió).
    db.prepare('DELETE FROM avisos_generales_destinos WHERE usuario_id = ?').bind(u.id),
    // C-RECIBOS-AVISOS: los tickets de sus avisos de campaña (llevan el token de su teléfono).
    db.prepare('DELETE FROM avisos_recibos WHERE usuario_id = ?').bind(u.id),
    // C-AVISOS-PARA-TODOS: el permiso de avisos de su teléfono se va con la cuenta.
    db.prepare('DELETE FROM avisos_permiso WHERE usuario_id = ?').bind(u.id),
    // C-MARKETING-AVISOS: las plantillas y el historial de avisos son de la empresa; se les quita
    // quién los escribió o los mandó, pero no se borran (el equipo los sigue usando).
    db.prepare('UPDATE plantillas_aviso SET creado_por = NULL WHERE creado_por = ?').bind(u.id),
    db.prepare('UPDATE avisos_masivos SET enviado_por = NULL WHERE enviado_por = ?').bind(u.id),
    // C-HISTORIAL-COMUNICACIONES: los correos que se le mandaron y el texto de sus SMS se van con la
    // cuenta. La fila del SMS queda sin texto (tipo, estado y proveedor: cuenta el gasto y los topes
    // del día), así que `sms_enviados` ya no figura entre las que se conservan en borradoEsquema.ts.
    db.prepare('DELETE FROM comunicaciones WHERE usuario_id = ?').bind(u.id),
    db.prepare('UPDATE sms_enviados SET texto = NULL WHERE usuario_id = ?').bind(u.id),
    // C-RASTRO: de dónde entró (app, plataforma, red aproximada) y sus pasos del registro se van con la cuenta.
    db.prepare('DELETE FROM rastro_cuenta WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM embudo_cuenta WHERE usuario_id = ?').bind(u.id),
    // C-INTENTOS-ACCESO: los intentos fallidos de entrar o crear cuenta con su correo.
    db.prepare('DELETE FROM intentos_acceso WHERE correo = ?').bind(u.correo.toLowerCase()),
    // C-FOTO-CARA-A-LA-VISTA: sus hitos (vio la tarjeta, abrió la cámara, la subida falló…).
    db.prepare('DELETE FROM hitos_cuenta WHERE usuario_id = ?').bind(u.id),
    // C-REZAGADOS: los recordatorios de registro que recibió y su baja.
    db.prepare('DELETE FROM rezagados_mensajes WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM rezagados_bajas WHERE usuario_id = ?').bind(u.id),
    // 0.5b-2: sus llamados a conectarse y su baja de esos avisos.
    db.prepare('DELETE FROM llamados_conectarse WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM llamados_bajas WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM llamados_cliente_cerca WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM agente_oferta_avisos WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM avisame_conductor WHERE cliente_id = ?').bind(u.id),
    // C-OCHO-ICONOS-SIEMPRE: sus «Avísame cuando llegue» (llevan su zona y su punto aproximado).
    db.prepare('DELETE FROM avisos_servicio WHERE usuario_id = ?').bind(u.id),
    // C-CUPON-DIVOOX: los códigos de regalo que agregó. Los usos quedan (son contabilidad) y solo
    // guardan huellas del teléfono y del aparato, nunca el número.
    db.prepare('DELETE FROM cupones_divoox_guardados WHERE cliente_id = ?').bind(u.id),
    // C-ESTOY-AQUI: sus tareas de medición asignadas, sus mediciones y sus fotos (llevan su GPS; las
    // públicas dejan de verse en «Así se ve el lugar»). Las aprobadas ya movieron el lugar; queda el
    // registro del equipo en auditoria_admin.
    db.prepare('DELETE FROM mediciones_tarea_asignados WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM mediciones_fotos WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM mediciones_lugar WHERE conductor_id = ?').bind(u.id),
    // C-VIAJES-FIJOS (16 nov 2026): sus conductores de confianza (y si es conductor, sus clientes
    // fijos) y sus viajes fijos: direcciones de casa, escuela y trabajo, el nombre y el PIN del menor.
    db
      .prepare('DELETE FROM conductores_confianza WHERE cliente_id = ?1 OR conductor_id = ?1')
      .bind(u.id),
    // C-VIAJE-DIRECTO (17 dic 2026): con quién pidió directo con el código (solo sirve para los topes).
    db.prepare('DELETE FROM viajes_directos WHERE cliente_id = ?1').bind(u.id),
    db.prepare('DELETE FROM viajes_directos WHERE conductor_id = ?1').bind(u.id),
    // C-PRUEBA-TIMBRE: las pruebas de timbre de un conductor se van con su cuenta.
    db.prepare('DELETE FROM pruebas_timbre WHERE conductor_id = ?1').bind(u.id),
    // C-AMBULANCIA (17 dic 2026): el celular de contacto del dueño y las solicitudes de un cliente
    // (su ubicación y su nota) se van con la cuenta; las del dueño también, no tienen otro uso.
    db
      .prepare('DELETE FROM ambulancia_solicitudes WHERE cliente_id = ?1 OR conductor_id = ?1')
      .bind(u.id),
    db.prepare('DELETE FROM ambulancias WHERE conductor_id = ?1').bind(u.id),
    // C-CAMIONES-CLASIFICADOS (26 dic 2026): su aviso de camión, sus respuestas, sus chats, los avisos
    // que disparó o recibió y las calificaciones que le pusieron se van con la cuenta. Las cargas y los
    // acuerdos quedan sin texto (qué llevaba, de dónde a dónde, notas y foto): la fila se conserva por
    // la comisión cobrada y por el precio de referencia de la ruta, que no nombra a nadie.
    db.prepare('DELETE FROM camiones_fichas WHERE conductor_id = ?1').bind(u.id),
    db.prepare('DELETE FROM camiones_permisos WHERE conductor_id = ?1').bind(u.id),
    db.prepare('DELETE FROM camiones_respuestas WHERE conductor_id = ?1').bind(u.id),
    db
      .prepare('DELETE FROM camiones_mensajes WHERE cliente_id = ?1 OR conductor_id = ?1')
      .bind(u.id),
    db.prepare('DELETE FROM camiones_avisos WHERE cliente_id = ?1 OR conductor_id = ?1').bind(u.id),
    db.prepare('DELETE FROM camiones_calificaciones WHERE para_id = ?1').bind(u.id),
    db
      .prepare(
        `UPDATE camiones_problemas SET texto = '' WHERE id IN (SELECT p.id FROM camiones_acuerdos a
           JOIN camiones_problemas p ON p.acuerdo_id = a.id
          WHERE (a.cliente_id = ?1 AND p.de = 'cliente') OR (a.conductor_id = ?1 AND p.de = 'conductor'))`,
      )
      .bind(u.id),
    db
      .prepare(
        'DELETE FROM camiones_documentos WHERE acuerdo_id IN (SELECT id FROM camiones_acuerdos WHERE cliente_id = ?1)',
      )
      .bind(u.id),
    db.prepare("UPDATE camiones_calificaciones SET comentario = '' WHERE autor_id = ?1").bind(u.id),
    db
      .prepare(
        `UPDATE camiones_cargas SET que_lleva = '', recoger = '', entregar = '', recoger_lat = NULL,
         recoger_lng = NULL, entregar_lat = NULL, entregar_lng = NULL,
         estado = CASE WHEN estado = 'abierta' THEN 'cerrada' ELSE estado END WHERE cliente_id = ?1`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE camiones_acuerdos SET que_lleva = '', recoger = '', entregar = '', cambio_nota = '',
         cancelado_motivo = '', foto_recogida = '',
         estado = CASE WHEN estado IN ('propuesto', 'cambio_pedido') THEN 'retirado' ELSE estado END
         WHERE cliente_id = ?1 OR conductor_id = ?1`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE rutinas_viaje SET estado = 'borrada', nombre = '', origen_direccion = '', destino_direccion = '',
         origen_lat = 0, origen_lng = 0, destino_lat = 0, destino_lng = 0, menor_nombre = NULL,
         pin_menor = NULL, paquete_json = NULL, proxima_revision_en = NULL WHERE cliente_id = ?`,
      )
      .bind(u.id),
    db
      .prepare(
        "UPDATE rutinas_viaje SET conductor_id = NULL WHERE conductor_id = ? AND estado != 'borrada'",
      )
      .bind(u.id),
    db
      .prepare(
        "UPDATE viajes_programados SET estado = 'cancelado', motivo = 'cuenta_borrada', resuelto_en = datetime('now') WHERE cliente_id = ? AND estado = 'programado'",
      )
      .bind(u.id),
    db
      .prepare(
        'UPDATE viajes SET menor_nombre = NULL WHERE menor_nombre IS NOT NULL AND operacion_id IN (SELECT id FROM operaciones WHERE cliente_id = ?)',
      )
      .bind(u.id),
    // C-VIAJE-TERCERO: el nombre y el celular de la persona para quien pidió un viaje se van con la cuenta.
    db
      .prepare(
        `UPDATE viajes SET pasajero_nombre = NULL, pasajero_telefono = NULL
          WHERE (pasajero_nombre IS NOT NULL OR pasajero_telefono IS NOT NULL)
            AND operacion_id IN (SELECT id FROM operaciones WHERE cliente_id = ?)`,
      )
      .bind(u.id),
    db.prepare('DELETE FROM suscripciones_web WHERE usuario_id = ?').bind(u.id),
    // C-MODERACION: sus bloqueos (los que hizo y los que le hicieron) y la nota de sus reportes.
    db.prepare('DELETE FROM bloqueos_usuario WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM bloqueos_usuario WHERE bloqueado_id = ?').bind(u.id),
    db.prepare("UPDATE reportes_contenido SET nota = '' WHERE reporta_id = ?").bind(u.id),
    // C-BORRADO-CHAT (16 nov 2026): el texto y las fotos de sus mensajes del chat (pedidos y viajes)
    // y la copia de lo que escribió guardada en los reportes de otros. La fila queda vacía para que
    // el chat de la otra persona no se desordene. Antes se quedaban: Google Play lo dio NO APTO.
    db
      .prepare("UPDATE mensajes_pedido SET texto = '', foto_clave = NULL WHERE de_usuario_id = ?")
      .bind(u.id),
    db.prepare("UPDATE mensajes_viaje SET texto = '' WHERE de_usuario_id = ?").bind(u.id),
    // C-FLEX-COMPRADOR: lo que escribió en el chat de un paquete (la fila queda vacía, como arriba).
    db.prepare("UPDATE flex_mensajes SET texto = '' WHERE de_usuario_id = ?").bind(u.id),
    db.prepare("UPDATE reportes_contenido SET texto = '' WHERE autor_id = ?").bind(u.id),
    // C-BORRADO-SERVICIOS (16 nov 2026): lo que dejan los viajes, los envíos y las fotos de entrega.
    // Origen, destino y paradas de sus viajes como pasajero, el enlace en vivo que compartió y sus
    // contactos de confianza. Los importes se guardan (contabilidad), sin lugares.
    db
      .prepare(
        `UPDATE viajes SET origen_direccion = 'Dirección borrada', destino_direccion = 'Dirección borrada',
         origen_lat = 0, origen_lng = 0, destino_lat = 0, destino_lng = 0, sectores_json = NULL WHERE operacion_id IN (${comoPasajero})`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE paradas_viaje SET direccion = 'Dirección borrada', lat = 0, lng = 0 WHERE operacion_id IN (${comoPasajero})`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE cambios_viaje SET paradas_json = '[]', destino_json = NULL WHERE operacion_id IN (${comoPasajero})`,
      )
      .bind(u.id),
    // C-KILOMETROS-UNICOS: se retira la referencia temporal de ambos participantes. La marca
    // vacía impide que un lote de camino al servidor vuelva a guardar una posición tras el borrado.
    db
      .prepare(
        `UPDATE viajes SET recorrido_marcas = ?2
        WHERE estado = 'terminado' AND (recorrido_marcas IS NOT NULL OR terminado_en > datetime('now', '-1 day'))
          AND operacion_id IN (${comoPasajero} UNION SELECT id FROM operaciones WHERE conductor_id = ?1)`,
      )
      .bind(u.id, MARCAS_RETIRADAS),
    // C-PIN-MATA-MAPA: dónde empezó de verdad cada viaje suyo (se guardan la distancia y el precio).
    db
      .prepare(
        `UPDATE inicios_viaje SET lat = NULL, lng = NULL, propuesta_lat = NULL, propuesta_lng = NULL
          WHERE operacion_id IN (${comoPasajero})`,
      )
      .bind(u.id),
    // C-LLEGUE-LEJOS: dónde tocó «Llegué» el conductor (su posición; se guardan distancia y cobro).
    db
      .prepare(
        `UPDATE llegadas_viaje SET lat = NULL, lng = NULL
          WHERE operacion_id IN (SELECT id FROM operaciones WHERE conductor_id = ?)`,
      )
      .bind(u.id),
    // C-ESPERA-ACREDITADA: retirar marcas de ambas cuentas.
    db
      .prepare(
        `DELETE FROM proteccion_llegada WHERE conductor_id=?1 OR operacion_id IN (${comoPasajero})`,
      )
      .bind(u.id),
    // C-VIAJE-SIN-SENAL: las lecturas guardadas de sus pasos sin conexión (queda la distancia).
    db
      .prepare('UPDATE pasos_sin_senal SET lat = NULL, lng = NULL WHERE conductor_id = ?')
      .bind(u.id),
    db.prepare('DELETE FROM viajes_compartidos WHERE creado_por = ?').bind(u.id),
    // C-RECIBO-VIAJE: su elección del recibo, los enlaces públicos de los recibos de sus viajes y la
    // marca de los que se le enviaron.
    db.prepare('DELETE FROM recibos_preferencia WHERE usuario_id = ?').bind(u.id),
    db
      .prepare(
        'DELETE FROM recibos_enlaces WHERE operacion_id IN (SELECT id FROM operaciones WHERE cliente_id = ?)',
      )
      .bind(u.id),
    db
      .prepare(
        'DELETE FROM recibos_envios WHERE operacion_id IN (SELECT id FROM operaciones WHERE cliente_id = ?)',
      )
      .bind(u.id),
    db.prepare('DELETE FROM contactos_confianza WHERE cliente_id = ?').bind(u.id),
    // C-VIAJE-SIN-PIN: su preferencia del código de viaje.
    db.prepare('DELETE FROM codigo_viaje_cliente WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM ubicaciones_recientes WHERE usuario_id = ?').bind(u.id),
    // C-BITACORA-CORTES: la historia de cortes y de conexiones de su teléfono se va con la cuenta.
    db.prepare('DELETE FROM ubicacion_cortes WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM conexion_sesiones WHERE usuario_id = ?').bind(u.id),
    // Envíos de persona a persona que mandó: qué era, quién lo recibía (nombre y teléfono) y a nombre de quién estaba la compra.
    db
      .prepare(
        `UPDATE envios_persona SET descripcion = '', destinatario_nombre = '', destinatario_telefono = '', a_nombre_de = ''
       WHERE operacion_id IN (${comoPasajero})`,
      )
      .bind(u.id),
    // Fotos de recogida y de entrega (de sus pedidos y envíos, como cliente o como quien las tomó):
    // primero la ubicación sacada de cada foto, después la referencia y el punto de entrega.
    db
      .prepare(
        `DELETE FROM fotos_gps WHERE clave IN (SELECT clave FROM evidencias WHERE pedido_id IN (${misPedidos}))
         OR clave IN (SELECT foto_recogida FROM envios_persona WHERE operacion_id IN (${misOperaciones}))
         OR clave IN (SELECT foto_entrega FROM envios_persona WHERE operacion_id IN (${misOperaciones}))`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE evidencias SET clave = '', lat = NULL, lng = NULL, nota = '' WHERE pedido_id IN (${misPedidos})`,
      )
      .bind(u.id),
    // C-AGUA-RECARGA: la recarga queda como historial por número (sin fotos ni código).
    db
      .prepare(
        `UPDATE recargas_pedido SET foto_vacios = NULL, foto_devueltos = NULL, codigo = '' WHERE pedido_id IN (${misPedidos})`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE envios_persona SET foto_recogida = NULL, foto_entrega = NULL WHERE operacion_id IN (${misOperaciones})`,
      )
      .bind(u.id),
    db
      .prepare(
        'DELETE FROM fotos_entrega_publicas WHERE pedido_id IN (SELECT id FROM pedidos WHERE cliente_id = ?)',
      )
      .bind(u.id),
    // C-COMIDA-PAGO-RESTAURANTE: la foto del pago móvil que el cliente le mandó al restaurante (el
    // importe y la referencia se quedan, sin nombre, como dinero) y la cuenta de cobro del restaurante
    // de un dueño que se va (banco, teléfono, documento y titular).
    db
      .prepare(
        "UPDATE pagos_comida SET comprobante_clave = NULL, banco_emisor = '' WHERE cliente_id = ?",
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE cuentas_cobro_restaurante SET banco = '', telefono = '', documento = '', titular = 'Cuenta borrada', activa = 0
        WHERE restaurante_id IN (SELECT id FROM restaurantes WHERE dueno_id = ?)`,
      )
      .bind(u.id),
    // Conductor: su cuenta de cobro (banco, titular, pago móvil) y sus selfies con casco y de control.
    db
      .prepare(
        "UPDATE cuentas_cobro SET banco = '', titular = 'Cuenta borrada', identificador = '', activa = 0 WHERE usuario_id = ?",
      )
      .bind(u.id),
    // C-RETIRO-PAGO-MOVIL: el banco, la cédula y el celular de sus retiros (el importe se queda, sin nombre).
    db
      .prepare(
        "UPDATE retiros_pago_movil SET banco = '', cedula = '', telefono = '' WHERE conductor_id = ?",
      )
      .bind(u.id),
    // C-RETIRO-CORREGIR-DATOS: lo de antes y lo nuevo de cada corrección, y el motivo que escribió su
    // Gerente (texto libre, también en el retiro devuelto); queda quién lo hizo y cuándo.
    db
      .prepare(
        `UPDATE retiros_pago_movil SET motivo = '' WHERE conductor_id = ?1 AND id IN
          (SELECT retiro_id FROM retiros_pago_movil_cambios WHERE conductor_id = ?1 AND accion = 'devuelto')`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE retiros_pago_movil_cambios SET banco_antes = '', cedula_antes = '', telefono_antes = '',
                banco = '', cedula = '', telefono = '', motivo = '' WHERE conductor_id = ?`,
      )
      .bind(u.id),
    // C-BORRADO-RECARGAS: el banco, la captura y el motivo escrito por quien la revisó (texto libre) de
    // sus compras de saldo; los datos contables y el estado se quedan, sin nombre.
    db
      .prepare(
        "UPDATE recargas_pago_movil SET banco_origen = '', captura = '', motivo = NULL WHERE conductor_id = ?",
      )
      .bind(u.id),
    db.prepare('DELETE FROM selfies_casco WHERE usuario_id = ?').bind(u.id),
    db.prepare("UPDATE selfies_control SET clave = '' WHERE usuario_id = ?").bind(u.id),
    // Restaurante: sus respuestas públicas a las reseñas (la reseña es del cliente y se queda).
    db
      .prepare(
        `UPDATE calificaciones SET respuesta = NULL, respondida_en = NULL WHERE pedido_id IN
         (SELECT p.id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id WHERE r.dueno_id = ?)`,
      )
      .bind(u.id),
    // C-BORRADO-SERVICIOS, segunda vuelta (16 nov 2026, auditor de tiendas): cotizaciones de viaje,
    // pedido como regalo, calificaciones escritas de viajes y de clientes, papeles del conductor,
    // modo destino, historial de la cuenta de cobro, contactos del dueño y del manager, y tickets.
    db
      .prepare(
        `UPDATE cotizaciones_viaje SET origen_direccion = 'Dirección borrada', destino_direccion = 'Dirección borrada',
         origen_lat = 0, origen_lng = 0, destino_lat = 0, destino_lng = 0, paradas_json = '[]' WHERE cliente_id = ?`,
      )
      .bind(u.id),
    db
      .prepare(
        "UPDATE pedidos SET para_nombre = '', para_telefono = '', para_mensaje = '' WHERE cliente_id = ?",
      )
      .bind(u.id),
    db.prepare("UPDATE calificaciones_viaje SET comentario = '' WHERE autor_id = ?").bind(u.id),
    db
      .prepare("UPDATE calificaciones_cliente SET comentario = '' WHERE repartidor_id = ?")
      .bind(u.id),
    db.prepare("UPDATE conductor_documentos SET clave = '' WHERE conductor_id = ?").bind(u.id),
    db.prepare('DELETE FROM modo_destino WHERE repartidor_id = ?').bind(u.id),
    // C-LEGALES-COHERENTES: su código de invitación (lleva parte de su nombre). Los vínculos de quién
    // invitó a quién quedan por id, sin nombre, para el antifraude de los premios.
    db.prepare('DELETE FROM codigos_referido WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM usos_modo_destino WHERE repartidor_id = ?').bind(u.id),
    // C-REGRESO-PASAJERO: sus usos del regreso por día.
    db.prepare('DELETE FROM usos_regreso WHERE repartidor_id = ?').bind(u.id),
    db.prepare("UPDATE cuentas_cobro_historial SET cambio = '' WHERE usuario_id = ?").bind(u.id),
    db
      .prepare(
        `UPDATE restaurante_empresa SET dueno_nombre = '', dueno_telefono = '', dueno_correo = '',
         manager_nombre = '', manager_telefono = '', manager_correo = ''
       WHERE restaurante_id IN (SELECT id FROM restaurantes WHERE dueno_id = ?)`,
      )
      .bind(u.id),
    db
      .prepare(
        "UPDATE tickets SET nombre = 'Cuenta borrada', correo = ?1, telefono = '', datos_json = '{}' WHERE usuario_id = ?2 OR correo = ?3",
      )
      .bind(`borrada-${u.id}@tumbite.invalid`, u.id, u.correo),
    // C-CASOS-SOPORTE: en los casos de soporte donde fue la cuenta afectada queda sin nombre (el caso
    // es trabajo del equipo y se conserva), y si era de una gerencia se quita su correo para los casos.
    db
      .prepare("UPDATE casos_soporte SET afectado_nombre = 'Cuenta borrada' WHERE afectado_id = ?")
      .bind(u.id),
    db
      .prepare(
        `UPDATE soporte_personas SET correo = NULL
          WHERE (cargo = 'gerente_zona' AND ref_id IN (SELECT id FROM gerentes_zona WHERE usuario_id = ?1))
             OR (cargo = 'fleet_partner' AND ref_id IN (SELECT id FROM socios_flota WHERE usuario_id = ?1))`,
      )
      .bind(u.id),
    // C-BORRADO-SERVICIOS, tercera vuelta (17 nov 2026): apartamento, referencia y alergias de sus
    // pedidos; su nombre en los pedidos en grupo; las fotos de sus quejas; las invitaciones que lo
    // nombran; su posición en las rutas Flex (dónde escaneó cada paquete se guarda: los eventos del
    // paquete son inmutables, comprobante para la empresa, y se declara en la privacidad); su accesibilidad auditiva y
    // el código de teléfono sin usar.
    db
      .prepare("UPDATE pedidos SET apto = '', referencia = '', alergias = '' WHERE cliente_id = ?")
      .bind(u.id),
    db.prepare("UPDATE pedidos_grupo_items SET nombre = '—' WHERE participante_id = ?").bind(u.id),
    db
      .prepare('DELETE FROM ticket_adjuntos WHERE ticket_id IN (SELECT value FROM json_each(?))')
      .bind(idsTickets),
    ...['invitaciones_conductor', 'invitaciones_flota'].map((t) =>
      db
        .prepare(
          `UPDATE ${t} SET nombre = '', telefono_canonico = NULL, correo_canonico = NULL
         WHERE usuario_id = ?1 OR (?2 IS NOT NULL AND correo_canonico = ?2) OR (?3 IS NOT NULL AND telefono_canonico = ?3)`,
        )
        .bind(u.id, canon?.correo_canonico ?? null, canon?.telefono_canonico ?? null),
    ),
    db
      .prepare(
        'UPDATE rutas_flex SET conductor_lat = NULL, conductor_lng = NULL WHERE conductor_id = ?',
      )
      .bind(u.id),
    db.prepare('DELETE FROM accesibilidad_repartidor WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM codigos_telefono WHERE usuario_id = ?').bind(u.id),
    // C-TELEFONO-TOPES: el celular y la red de cada código enviado también son datos de la persona.
    db.prepare('DELETE FROM envios_codigo_telefono WHERE usuario_id = ?').bind(u.id),
    // C-CAMBIAR-CELULAR: su historial de números también es dato de la persona.
    db.prepare('DELETE FROM cambios_telefono WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM confirmaciones WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM recuperaciones WHERE usuario_id = ?').bind(u.id),
    // C-RECUPERAR-WHATSAPP: sus códigos para recuperar la cuenta y su rastro de recuperaciones.
    db.prepare('DELETE FROM codigos_recuperacion WHERE instr(usuarios, ?) > 0').bind(u.id),
    db.prepare('DELETE FROM auditoria_recuperacion WHERE usuario_id = ?').bind(u.id),
    // C-ESPERA-APERTURA: sus pendientes de apertura (por su cuenta o por su anotación) se van con ella.
    db
      .prepare(
        `DELETE FROM apertura_pendientes WHERE (origen = 'cuenta' AND destino_id = ?)
           OR (origen = 'espera' AND destino_id IN (SELECT id FROM lista_espera WHERE correo = ?))`,
      )
      .bind(u.id, u.correo),
    db.prepare('DELETE FROM lista_espera WHERE correo = ?').bind(u.correo),
    // C-BORRADO-ESQUEMA: su correo en la lista de correos que rebotaron.
    db.prepare('DELETE FROM correos_rebotados WHERE correo = ?').bind(u.correo),
    // C-CORREO-CUPO: los correos suyos que esperaban para salir mañana.
    db.prepare('DELETE FROM correos_aplazados WHERE para = ?').bind(u.correo.trim().toLowerCase()),
    // Verificación de identidad y datos del vehículo, licencia y seguro: se borran con la cuenta.
    db.prepare('DELETE FROM kyc WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM kyc_piezas WHERE usuario_id = ?').bind(u.id),
    // C-CAMBIAR-FOTO-PERFIL: sus solicitudes (los archivos se van con la carpeta kyc/<id>/).
    db.prepare('DELETE FROM cambios_foto WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM fotos_camisa WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM repartidor_datos WHERE usuario_id = ?').bind(u.id),
    // C-BORRADO-PAPELES (20 nov 2026): todo lo del asistente de papeles. Las fotos tienen lo que la
    // IA leyó del documento (nombre, número, vencimiento); la cara, su comparación; y el perfil que
    // ven los pasajeros, lo que el conductor escribió de sí mismo.
    db.prepare('DELETE FROM verificacion_fotos WHERE conductor_id = ?').bind(u.id),
    // C-FECHA-GUARDADA: lo leído de su documento se borra con la cuenta.
    db.prepare('DELETE FROM datos_documento WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM verificacion_caras WHERE conductor_id = ?').bind(u.id),
    // C-SEGUNDA-MIRADA: el veredicto de su segunda comparación se va con la cuenta.
    db.prepare('DELETE FROM verificacion_segunda_mirada WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM verificacion_avisos WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM verificacion_permiso_ia WHERE conductor_id = ?').bind(u.id),
    // C-PERMISO-IA-COMERCIO: el permiso de IA de sus comercios se va con la cuenta del dueño.
    db
      .prepare(
        'DELETE FROM comercio_permiso_ia WHERE restaurante_id IN (SELECT id FROM restaurantes WHERE dueno_id = ?)',
      )
      .bind(u.id),
    // C-KYC-AUTO: lo que la verificación automática anotó de esta persona se va con su cuenta.
    db.prepare('DELETE FROM kyc_auto_decisiones WHERE conductor_id = ?').bind(u.id),
    // C-LECTURA-PAPELES: lo que la IA leyó de sus papeles y del título (con el dueño) se va también.
    db.prepare('DELETE FROM lecturas_papeles WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM avisos_vencimiento WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM permisos_ubicacion_equipo WHERE conductor_id = ?').bind(u.id),
    db.prepare('DELETE FROM plazo_papeles WHERE conductor_id = ?').bind(u.id),
    db
      .prepare("UPDATE repartidores SET idiomas_perfil = '', dato_perfil = '' WHERE usuario_id = ?")
      .bind(u.id),
    // C-LIDER-INVITADO: la línea que esperaba a esta persona como líder (lleva su celular o correo).
    db
      .prepare(
        `DELETE FROM invitaciones_lider WHERE estado = 'pendiente'
         AND (lider_correo = ?1 OR (?2 <> '' AND lider_telefono_canonico = ?2))`,
      )
      .bind(String(u.correo).toLowerCase(), canon?.telefono_canonico ?? ''),
    // C-BORRADO-ESQUEMA (21 nov 2026, auditor de tiendas): lo que quedaba fuera al repasar TODO el
    // esquema tabla por tabla. Lo que escribió a soporte (y lo que el equipo le contestó, que cita sus
    // datos); la fila queda vacía, como en los chats.
    db
      .prepare(
        "UPDATE ticket_mensajes SET texto = '' WHERE ticket_id IN (SELECT value FROM json_each(?))",
      )
      .bind(idsTickets),
    db.prepare("UPDATE ayuda_viajes SET detalle = '' WHERE cliente_id = ?").bind(u.id),
    // Enlaces y pases de un solo uso para entrar, lo que seguía, sus preferencias y sus intentos.
    ...[
      'puentes_sesion',
      'pases_web',
      'favoritos',
      'paquetes_seguidos',
      'flex_mensajes_vistos',
      'intentos_canje',
      'piloto_participantes',
      // Antecedentes y la comparación automática de su cara: datos de identidad.
      'antecedentes_checkr',
      'verificaciones_auto',
      // Su lugar en una línea o equipo y su pedido de entrar a una.
      'miembros_equipo',
      'pedidos_linea',
      // C-MIS-COMERCIOS: su lugar en «Mis comercios» de un Gerente.
      'comercios_equipo',
      // C-SOCIO-FLOTA: su lugar en la flota de un Socio de Flota.
      'flota_socio',
    ].map((t) => db.prepare(`DELETE FROM ${t} WHERE usuario_id = ?`).bind(u.id)),
    // C-SOCIO-FLOTA: si era Socio de Flota, su flota queda sin cuenta (el código y su gente siguen).
    db.prepare('UPDATE socios_flota SET usuario_id = NULL WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM ajustes_seguridad WHERE cliente_id = ?').bind(u.id),
    // C-CLIENTES-GERENTE-OFICIAL: el vínculo cliente ↔ Gerente oficial, sea quien sea el que se va.
    db
      .prepare('DELETE FROM clientes_de_gerente WHERE cliente_id = ?1 OR gerente_id = ?1')
      .bind(u.id),
    db.prepare('DELETE FROM recorridos_compartidos WHERE repartidor_id = ?').bind(u.id),
    db.prepare('DELETE FROM pedidos_compartidos WHERE creado_por = ?').bind(u.id),
    // Lo que contó en un incidente (y dónde estaba) y en una apelación. El registro del hecho queda.
    db
      .prepare(
        "UPDATE incidentes_repartidor SET detalle = '', lat = NULL, lng = NULL WHERE repartidor_id = ?",
      )
      .bind(u.id),
    db.prepare("UPDATE apelaciones_repartidor SET motivo = '' WHERE repartidor_id = ?").bind(u.id),
    // La invitación de una empresa a su correo.
    db
      .prepare('UPDATE empresa_invitaciones SET correo = ?1 WHERE correo = ?2')
      .bind(`borrada-${u.id}@tumbite.invalid`, u.correo),
    // La invitación para ser dueño de una empresa de Flex (C-FLEX-ALTA-POR-EQUIPO): su correo y su nombre.
    db
      .prepare(
        "UPDATE empresa_invitaciones_dueno SET correo = ?1, nombre = '' WHERE lower(correo) = lower(?2)",
      )
      .bind(`borrada-${u.id}@tumbite.invalid`, u.correo),
    // Si lideraba una línea: los nombres y teléfonos de contacto que dio (los suyos y los del segundo
    // contacto), en la línea y en la solicitud. La solicitud sin línea se reconoce por su teléfono.
    db
      .prepare(
        `UPDATE lineas SET contacto2_nombre = '', contacto2_telefono = ''
       WHERE equipo_id IN (SELECT id FROM equipos WHERE lider_id = ?)`,
      )
      .bind(u.id),
    db
      .prepare(
        `UPDATE solicitudes_linea SET lider_nombre = '', lider_telefono = '', contacto2_nombre = '', contacto2_telefono = ''
       WHERE equipo_id IN (SELECT id FROM equipos WHERE lider_id = ?1)
          OR (?2 <> '' AND lider_telefono = ?2) OR (?3 <> '' AND lider_telefono = ?3)`,
      )
      .bind(u.id, canon?.telefono ?? '', canon?.telefono_canonico ?? ''),
    // C-CANDIDATO-CAPITAL: el registro de los correos de su postulación (antes de borrarla).
    db
      .prepare(
        `DELETE FROM postulaciones_gerente_correos WHERE postulacion_id IN (
           SELECT id FROM postulaciones_gerente
            WHERE lower(correo) = lower(?1) OR (?2 <> '' AND celular = ?2) OR (?3 <> '' AND celular = ?3)
               OR cuenta_id = ?4)`,
      )
      .bind(u.correo, canon?.telefono ?? '', canon?.telefono_canonico ?? '', u.id),
    // C-CANDIDATO-ESCRIBIRLE: la conversación de la ficha de su postulación (antes de borrarla).
    db
      .prepare(
        `DELETE FROM postulaciones_gerente_mensajes WHERE postulacion_id IN (
           SELECT id FROM postulaciones_gerente
            WHERE lower(correo) = lower(?1) OR (?2 <> '' AND celular = ?2) OR (?3 <> '' AND celular = ?3)
               OR cuenta_id = ?4)`,
      )
      .bind(u.correo, canon?.telefono ?? '', canon?.telefono_canonico ?? '', u.id),
    // C-POSTULACION-GERENTE: su postulación de Gerente de Zona (por su correo o su celular).
    // C-CANDIDATO-BORRADO: y la que mandó desde su cuenta aunque escribiera otro contacto.
    db
      .prepare(
        `DELETE FROM postulaciones_gerente
       WHERE lower(correo) = lower(?1) OR (?2 <> '' AND celular = ?2) OR (?3 <> '' AND celular = ?3)
          OR cuenta_id = ?4`,
      )
      .bind(u.correo, canon?.telefono ?? '', canon?.telefono_canonico ?? '', u.id),
    // Su vehículo: se retira y se le quitan placa, marca, modelo y color. Primero el estado (un
    // vehículo aprobado no puede quedar sin placa) y después los datos; así la placa queda libre.
    db
      .prepare(
        "UPDATE vehiculos SET estado = 'retirado', motivo = 'cuenta_borrada' WHERE conductor_id = ? AND estado != 'retirado'",
      )
      .bind(u.id),
    db
      .prepare(
        "UPDATE vehiculos SET placa = '', marca = '', modelo = '', color = '' WHERE conductor_id = ?",
      )
      .bind(u.id),
    // C-TABULADOR-ENCUESTA: las encuestas que creó el Gerente, con sus recorridos y los votos (que
    // llevan el nombre y el celular de cada votante).
    db
      .prepare(
        `DELETE FROM tabulador_encuesta_votos WHERE fila_id IN (
           SELECT id FROM tabulador_encuesta_filas WHERE encuesta_id IN (
             SELECT id FROM tabulador_encuestas WHERE creada_por = ?))`,
      )
      .bind(u.id),
    db
      .prepare(
        `DELETE FROM tabulador_encuesta_filas WHERE encuesta_id IN (
           SELECT id FROM tabulador_encuestas WHERE creada_por = ?)`,
      )
      .bind(u.id),
    db.prepare('DELETE FROM tabulador_encuestas WHERE creada_por = ?').bind(u.id),
    // C-BORRADO-VEHICULO (20 oct 2026): los documentos del vehículo (registro, seguro, fotos de la
    // placa) también son datos personales: se quita el archivo y queda la fila sin él.
    db
      .prepare(
        "UPDATE vehiculo_documentos SET clave = '' WHERE vehiculo_id IN (SELECT id FROM vehiculos WHERE conductor_id = ?)",
      )
      .bind(u.id),
  ];
  await siElSaldoCambia(db.batch(lote));
  // Y las fotos del documento, la cara y el local, del almacén privado.
  if (env.BUCKET) {
    for (const prefix of [
      `kyc/${u.id}/`,
      `vehiculos/${u.id}/`,
      `casco/${u.id}/`,
      `conductores/${u.id}/`,
      // C-BORRADO-PAPELES: las fotos del asistente (documento, licencia, seguro y cara).
      `verificacion/${u.id}/`,
      // C-BORRADO-RECARGAS: las capturas de sus compras de saldo, también las que nunca envió.
      `${PREFIJO_CAPTURA_RECARGA}${u.id}/`,
      // C-FIADO-RECIBO: las capturas de sus pagos de fiado. La fila del pago se conserva (dinero).
      `fiado-pago/${u.id}/`,
      // C-CAMIONES-CLASIFICADOS: las fotos de su aviso de camión, las de las cargas que recogió y los documentos de sus fletes.
      `camiones/${u.id}/`,
    ])
      // C-BORRADO-RECARGAS: página por página; lo que falle queda anotado y se reintenta, nunca en silencio.
      await borrarCarpeta(env.BUCKET, db, prefix);
  }
  // Y los archivos de las fotos que mandó en los chats.
  if (env.BUCKET && fotosChat.length) {
    for (let i = 0; i < fotosChat.length; i += 1000)
      await env.BUCKET.delete(fotosChat.slice(i, i + 1000));
  }
  // Y las fotos que adjuntó a sus quejas.
  if (env.BUCKET) {
    if (fotosQueja.length) await env.BUCKET.delete(fotosQueja);
    for (const t of misTickets) {
      const lista = await env.BUCKET.list({ prefix: `quejas/${t.id}/` });
      if (lista.objects.length) await env.BUCKET.delete(lista.objects.map((o) => o.key));
    }
  }
  // C-BORRADO-SERVICIOS: y los archivos de las fotos de recogida, entrega y selfies.
  if (env.BUCKET && fotosServicios.length) {
    for (let i = 0; i < fotosServicios.length; i += 1000)
      await env.BUCKET.delete(fotosServicios.slice(i, i + 1000));
  }
  // C-RETIRO-PAGO-MOVIL: y las capturas de los comprobantes de sus retiros (muestran su banco, su
  // cédula y su celular). La fila queda, sin esos datos, con el monto y la fecha (contabilidad).
  if (env.BUCKET) {
    const { results: retiros } = await db
      .prepare('SELECT id FROM retiros_pago_movil WHERE conductor_id = ?')
      .bind(u.id)
      .all<{ id: string }>();
    for (const r of retiros) await borrarCarpeta(env.BUCKET, db, `retiro-pm/${r.id}/`);
  }
  // Y los archivos de las fotos de la puerta (puertas/<usuario>/…), del almacén privado.
  await borrarPuertasDeUsuario(env, u.id);
  // C-BASE-POR-PAIS: su fila del directorio central (correo y celular → celda) también se va.
  await baseCentral(env)
    ?.prepare('DELETE FROM directorio_cuentas WHERE usuario_id = ?')
    .bind(u.id)
    .run();
  // C-CORREO-CUPO-NACIONAL: la fila de correos en espera vive en la central; los suyos se van de allí.
  await baseCentral(env)
    ?.prepare('DELETE FROM correos_aplazados WHERE para = ?')
    .bind(u.correo.trim().toLowerCase())
    .run();
  // C-DESPACHO-VISITANTE: y su visita a otro estado (dónde está conectado ahora), si tenía.
  await baseCentral(env)
    ?.prepare('DELETE FROM visitas_conductor WHERE usuario_id = ?')
    .bind(u.id)
    .run();
}

/** El lote del borrado se cayó porque el saldo cambió en medio: 409 en palabras, nunca un 500. */
async function siElSaldoCambia<T>(lote: Promise<T>): Promise<T> {
  try {
    return await lote;
  } catch (e) {
    if (/CHECK constraint|saldo_insuficiente|lote_/i.test(String(e)))
      throw new ErrorDatos(
        'Tu Saldo Divoox cambió mientras borrábamos tu cuenta. No se borró nada: vuelve a intentarlo.',
        'saldoDivoox',
        409,
      );
    throw e;
  }
}
