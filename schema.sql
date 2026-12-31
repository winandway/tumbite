-- Tumbite: tablas de la base. DDL idempotente: corre en cada publicación.
-- OJO: aquí solo CREATE ... IF NOT EXISTS. Las columnas nuevas de tablas que ya existen en
-- producción (y sus índices) las agrega apps/servidor/src/esquema.ts al arrancar.

-- Zonas («pueblo en pueblo»): cada ciudad donde opera Tumbite. Todo lo operativo lleva zona_id.
CREATE TABLE IF NOT EXISTS zonas (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL DEFAULT 'USD',
  zona_horaria TEXT NOT NULL DEFAULT 'America/New_York',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  radio_km REAL NOT NULL DEFAULT 40,
  activa INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
  VALUES ('US-FL-MIAMI', 'Miami', 'US', 'USD', 'America/New_York', 25.7617, -80.1918, 40, 1);

-- Las tablas de negocio se agregan en el paso 2 (cuentas) en adelante.
CREATE TABLE IF NOT EXISTS trabajos_en_proceso (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trabajo TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('en_proceso', 'terminado', 'apagado')),
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nombre TEXT NOT NULL,
  telefono TEXT,
  fecha_nacimiento TEXT,
  rol TEXT NOT NULL CHECK (rol IN ('cliente', 'repartidor', 'restaurante', 'admin')),
  idioma TEXT NOT NULL DEFAULT 'es',
  zona_id TEXT,
  clave_hash TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  -- C-CUENTA-PRUEBA: cuenta de prueba del equipo (también en COLUMNAS para las bases que ya existen).
  es_prueba INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Teléfonos con avisos encendidos (token de Expo). Un token por fila; se apaga si el teléfono ya no existe.
CREATE TABLE IF NOT EXISTS dispositivos (
  token TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  plataforma TEXT NOT NULL DEFAULT 'desconocida',
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  visto_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CUENTA-UNICA-AVISOS: de qué app es el token (cliente, repartidor, restaurante). También en COLUMNAS.
  app TEXT,
  -- C-AVISO-ACTUALIZAR: la versión instalada (de la cabecera de la app) y la última versión de la que ya
  -- se le avisó a este teléfono (un aviso por versión). También en COLUMNAS.
  version TEXT,
  aviso_version TEXT,
  -- C-RASTREO-NO-SE-APAGA (15 dic 2026): marca y modelo del teléfono (de la app), para medir las
  -- desconexiones por fabricante (Xiaomi, Samsung, Tecno…). También en COLUMNAS.
  fabricante TEXT,
  modelo TEXT,
  -- C-VERSION-SOLA (22 dic 2026): la versión que tenía antes de la de ahora. Solo se llena cuando el
  -- MISMO teléfono cambia de versión (una actualización, lo que pasa desde Google Play); una
  -- instalación de cero (los revisores de Google) la deja vacía. También en COLUMNAS.
  version_anterior TEXT,
  -- C-ESTADO-DEL-TELEFONO (25 dic 2026; todos los países, Driver Android): con qué permisos trabaja el
  -- teléfono (ubicación «todo el tiempo», ahorro de batería) y el último corte de la ubicación (cuántos
  -- segundos sin enviar, quién lo revivió, cuándo y cuántos lleva). Para saber POR QUÉ un conductor queda
  -- conectado sin ubicación. Una escritura al conectarse si algo cambió y una por corte. También en COLUMNAS.
  android TEXT,
  ubic_fondo INTEGER,
  bat_optimizada INTEGER,
  ahorro_energia INTEGER,
  estado_en TEXT,
  corte_s INTEGER,
  corte_origen TEXT,
  corte_en TEXT,
  cortes INTEGER
);
CREATE INDEX IF NOT EXISTS dispositivos_usuario ON dispositivos(usuario_id, activo);

-- C-VERSION-SOLA (22 dic 2026): con qué versión de la app pidió cada persona lo último que pidió (un
-- viaje, un envío, un pedido). Se anota al pedir, aunque no haya dado permiso de avisos: así la
-- mínima de Divoox sabe si alguien con un viaje en curso tiene la app vieja. Una fila por persona y
-- app; no se reescribe si la versión no cambió.
CREATE TABLE IF NOT EXISTS version_usuario (
  -- Se va sola con la cuenta (las limpiezas de pruebas y el borrado de cuenta).
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  app TEXT NOT NULL,
  plataforma TEXT NOT NULL,
  version TEXT NOT NULL,
  visto_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, app)
);

-- C-AVISO-ACTUALIZAR (6 dic 2026): la última versión aprobada en la tienda y la mínima que sigue
-- sirviendo, por app. La pone el equipo en Configuración → Versiones de las apps. Sin fila, sin aviso.
CREATE TABLE IF NOT EXISTS versiones_app (
  app TEXT PRIMARY KEY CHECK (app IN ('cliente', 'repartidor', 'restaurante')),
  ultima TEXT,
  minima TEXT,
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-MINIMA-CON-AVISO (25 dic 2026): la versión a la que subirá la mínima y desde cuándo puede subir.
  pendiente TEXT,
  pendiente_desde TEXT,
  -- C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): la versión por debajo de la que Driver no recibe nada
  -- nuevo aunque esté conectado. Solo la pone el equipo a mano; el reloj nunca la toca. También en COLUMNAS.
  minima_critica TEXT,
  -- C-LO-NUEVO-EN-TU-APP (30 dic 2026): solo Driver. Cada mínima y desde cuándo está puesta (JSON corto):
  -- la de rutina empieza a obligar de madrugada, a la hora de cada ciudad. También en COLUMNAS.
  minima_historial TEXT
);

-- C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard): el estado de cada anuncio interno (el catálogo vive en
-- anunciosInternos.ts). «apagado» es el interruptor de Configuración; «alcanzados», cuántas personas
-- distintas lo vieron (al llegar a su meta se apaga solo).
CREATE TABLE IF NOT EXISTS anuncios_estado (
  id TEXT PRIMARY KEY,
  apagado INTEGER NOT NULL DEFAULT 0,
  alcanzados INTEGER NOT NULL DEFAULT 0,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-ANUNCIOS-CON-TOPE: una fila por persona y anuncio, solo la primera vez que lo ve. «persona» es un
-- número al azar de su celular o navegador, nunca un nombre ni una cuenta.
CREATE TABLE IF NOT EXISTS anuncios_alcance (
  anuncio_id TEXT NOT NULL,
  persona TEXT NOT NULL,
  visto_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (anuncio_id, persona)
) WITHOUT ROWID;

-- C-AVISOS-PARA-TODOS (6 dic 2026): el permiso de avisos de cada cuenta en cada app del celular
-- (concedido, negado o sin preguntar). La app lo manda solo cuando cambia; el servidor no reescribe
-- la fila si llega igual. Sirve para saber quién no recibe avisos y por qué (sin token ≠ sin permiso).
CREATE TABLE IF NOT EXISTS avisos_permiso (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  app TEXT NOT NULL,
  plataforma TEXT NOT NULL DEFAULT 'desconocida',
  estado TEXT NOT NULL CHECK (estado IN ('concedido', 'negado', 'sin_preguntar')),
  puede_preguntar INTEGER NOT NULL DEFAULT 1,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, app)
);

-- C-MARKETING-AVISOS (5 dic 2026): plantillas propias del equipo para los avisos al celular.
-- Las plantillas de fábrica viven en el código (apps/servidor/src/marketing.ts); aquí solo las que
-- el equipo escribe y verifica. Un aviso SOLO sale de una plantilla guardada: nunca de texto suelto.
CREATE TABLE IF NOT EXISTS plantillas_aviso (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  publico TEXT NOT NULL CHECK (publico IN ('clientes', 'repartidores', 'moto', 'carro')),
  titulo_es TEXT NOT NULL,
  cuerpo_es TEXT NOT NULL,
  titulo_en TEXT NOT NULL,
  cuerpo_en TEXT NOT NULL,
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cada envío queda anotado (a quién, cuántos, cuándo y quién lo mandó) para poder revisarlo.
CREATE TABLE IF NOT EXISTS avisos_masivos (
  id TEXT PRIMARY KEY,
  plantilla_id TEXT NOT NULL,
  plantilla_nombre TEXT NOT NULL,
  publico TEXT NOT NULL,
  zona_id TEXT NOT NULL DEFAULT '',
  titulo_es TEXT NOT NULL,
  cuerpo_es TEXT NOT NULL,
  titulo_en TEXT NOT NULL,
  cuerpo_en TEXT NOT NULL,
  personas INTEGER NOT NULL DEFAULT 0,
  telefonos INTEGER NOT NULL DEFAULT 0,
  enviados INTEGER NOT NULL DEFAULT 0,
  fallos INTEGER NOT NULL DEFAULT 0,
  enviado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS avisos_masivos_fecha ON avisos_masivos(creado_en);
-- C-RECIBOS-AVISOS (6 dic 2026, todos los países): el ticket de Expo de cada aviso de campaña. El reloj
-- pide su recibo y anota si se entregó o por qué falló (DeviceNotRegistered apaga el teléfono).
CREATE TABLE IF NOT EXISTS avisos_recibos (
  registro_visto_en TEXT,
  ticket_id TEXT PRIMARY KEY,
  aviso_id TEXT NOT NULL,
  usuario_id TEXT NOT NULL,
  token TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'enviado' CHECK (estado IN ('enviado', 'entregado', 'fallo', 'sin_recibo')),
  error TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  revisado_en TEXT
);
CREATE INDEX IF NOT EXISTS avisos_recibos_pendientes ON avisos_recibos(estado, creado_en);
CREATE INDEX IF NOT EXISTS avisos_recibos_persona ON avisos_recibos(usuario_id, aviso_id);
-- C-PRUEBA-TIMBRE (17 dic 2026, Richard por Gerencia, El Vigía): una oferta de PRUEBA a cada conductor de
-- una ciudad y un servicio, para verificar que el timbre le llega. NO es un viaje: no hay operación,
-- ni oferta real, ni cobro, ni comisión, ni bono; por eso no entra al historial ni a las métricas.
-- `id` es lo que la app ve como id del viaje («ptb_…»). Sin claves foráneas; se borra con la cuenta.
CREATE TABLE IF NOT EXISTS pruebas_timbre (
  id TEXT PRIMARY KEY,
  tanda TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  creada_por TEXT,
  repeticion INTEGER NOT NULL DEFAULT 0,
  aviso_estado TEXT,
  version_app TEXT,
  canal_ofertas INTEGER NOT NULL DEFAULT 0,
  vista_en TEXT,
  respuesta TEXT CHECK (respuesta IS NULL OR respuesta IN ('aceptada', 'rechazada')),
  respondida_en TEXT,
  segundos INTEGER
);
CREATE INDEX IF NOT EXISTS pruebas_timbre_conductor ON pruebas_timbre(conductor_id, creada_en);
CREATE INDEX IF NOT EXISTS pruebas_timbre_zona ON pruebas_timbre(zona_id, servicio_id, creada_en);
-- C-AVISOS-WEB (13 nov 2026, todos los países): suscripciones Web Push de las apps instaladas desde el
-- navegador (/app, /driver, /restaurant y el panel). Una fila por navegador; se borra al cerrar sesión
-- o cuando el servicio de avisos responde 404/410.
CREATE TABLE IF NOT EXISTS suscripciones_web (
  endpoint TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  app TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS suscripciones_web_usuario ON suscripciones_web(usuario_id);
-- C-AVISOS-GUARDADOS (24 nov 2026, Richard; todos los países): cada aviso que sale al teléfono de una
-- persona queda guardado con su hora, en los dos idiomas, para su campana («después de una carrera
-- completa decía "No tienes avisos"»). UNA fila por aviso y persona (no por aparato); mirar no escribe.
-- `id` crece con el tiempo: la limpieza diaria borra lo de más de 30 días por el id, sin otro índice.
-- Sin clave foránea a propósito (cada una le cobra lecturas a todo borrado); la borra borrarCuenta.
CREATE TABLE IF NOT EXISTS avisos_enviados (
  id INTEGER PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT '',
  titulo_es TEXT NOT NULL,
  cuerpo_es TEXT NOT NULL,
  titulo_en TEXT NOT NULL,
  cuerpo_en TEXT NOT NULL,
  datos_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS avisos_enviados_usuario ON avisos_enviados(usuario_id, creado_en);

CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  -- C-CUENTA-UNICA: el papel con el que actúa esta sesión (el de la app que la abrió) y, en el panel
  -- web, el restaurante (cuenta de negocio) de su dueño. También en COLUMNAS.
  papel TEXT,
  actua_como TEXT
);
CREATE INDEX IF NOT EXISTS sesiones_usuario ON sesiones(usuario_id);
-- C-RELOJ-CON-HOLGURA (27 dic 2026): cada hora se borran las sesiones vencidas; sin este índice leía la
-- tabla entera para encontrarlas. Cuesta una fila más al abrir una sesión y al renovarla (una vez al día).
CREATE INDEX IF NOT EXISTS sesiones_vencen ON sesiones(expira_en);
-- C-SESION-OTRO-TELEFONO (16 dic 2026): por qué se cerró una sesión que la persona no cerró (hoy, el
-- conductor que entró en otro teléfono). Solo la huella de la sesión y el motivo, sin la persona; se
-- guarda 30 días para que el teléfono viejo diga por qué quedó fuera y para medir cuántos pasa.
CREATE TABLE IF NOT EXISTS sesiones_cerradas (
  id TEXT PRIMARY KEY,
  motivo TEXT NOT NULL,
  cerrada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sesiones_cerradas_en ON sesiones_cerradas(cerrada_en);
-- C-BASE-POR-PAIS (9 dic 2026): directorio CENTRAL de cuentas. Solo se llena en la base central: en qué
-- celda (estado o país) vive cada cuenta creada en una celda, para entrar sin sesión con su correo o
-- su celular. Sin llave a usuarios: la cuenta vive en la base de su celda. Sin fila = vive en la central.
CREATE TABLE IF NOT EXISTS directorio_cuentas (
  usuario_id TEXT PRIMARY KEY,
  celda TEXT NOT NULL,
  correo TEXT NOT NULL COLLATE NOCASE,
  telefono TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS directorio_cuentas_correo ON directorio_cuentas(correo);
CREATE INDEX IF NOT EXISTS directorio_cuentas_telefono ON directorio_cuentas(telefono) WHERE telefono IS NOT NULL;
-- C-SESION-VIAJA-CON-LA-CUENTA (V4, 17 dic 2026): al mudar un estado, la sesión abierta de cada cuenta
-- pasa a la base del estado y aquí queda a dónde va su token viejo (sin prefijo). Así nadie tiene que
-- volver a entrar por la mudanza. Solo en la central; la entrada lo lee con memoria por instancia.
CREATE TABLE IF NOT EXISTS sesiones_en_celda (
  id TEXT PRIMARY KEY,
  celda TEXT NOT NULL,
  creada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-MODO-VISITANTE · regla de calma (18 dic 2026, Gerencia): la última vez que una cuenta se mudó de
-- base, solo en la central. La cuenta de un conductor se muda como mucho una vez cada
-- `mudanza_calma_horas` (config, 12 por defecto): quien trabaja en un estado y duerme en otro no va y
-- viene. Solo números internos.
CREATE TABLE IF NOT EXISTS mudanzas_cuenta (
  usuario_id TEXT PRIMARY KEY,
  desde TEXT NOT NULL,
  hacia TEXT NOT NULL,
  veces INTEGER NOT NULL DEFAULT 1,
  ultima_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-BASE-POR-PAIS fase 3 (15 dic 2026): filas de OTRA base que viven aquí solo para que las llaves
-- foráneas cuadren (el conductor de otro estado de un viaje de aquí, la cuenta que se mudó y que una
-- fila de aquí aún nombra). Nunca se muestran como propias; la mudanza de vuelta no las copia.
CREATE TABLE IF NOT EXISTS filas_reflejo (
  tabla TEXT NOT NULL,
  llave TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tabla, llave)
);
-- C-DESPACHO-VISITANTE (18 dic 2026): el conductor que se conecta en una zona de OTRO estado (otra base)
-- sin mudarse. Una fila por conductor: dónde vive su cuenta (`celda_casa`, 'CENTRAL' = la central) y dónde
-- está ahora (`celda_lugar` y `zona_id`). El despacho de ese lugar lo suma a sus candidatos y su app ve
-- las ofertas de allí. Solo en la central; sin llave a usuarios (la cuenta vive en la base de su celda).
-- Se escribe al conectarse o al cambiar de lugar y se borra al desconectarse o volver a su estado.
CREATE TABLE IF NOT EXISTS visitas_conductor (
  usuario_id TEXT PRIMARY KEY,
  celda_casa TEXT NOT NULL,
  celda_lugar TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS visitas_conductor_lugar ON visitas_conductor(celda_lugar, zona_id);
-- C-PUENTE-PANEL (2 nov 2026): código de un solo uso para abrir el panel dentro de la app con la sesión.
CREATE TABLE IF NOT EXISTS puentes_sesion (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  expira_en TEXT NOT NULL,
  usado INTEGER NOT NULL DEFAULT 0,
  -- C-CUENTA-UNICA: el papel de la sesión que pidió el puente (la página abre con ese mismo papel).
  papel TEXT
);

-- Enlaces de un solo uso para confirmar el correo al registrarse (se guarda el hash).
CREATE TABLE IF NOT EXISTS confirmaciones (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  usada_en TEXT,
  -- C-ENLACE-CORREO-LIGADO (25 dic 2026): el correo exacto para el que salió el enlace (solo confirma
  -- ese) y de dónde nació ('reenvio' = lo pidió la persona; cuenta para su tope diario).
  correo TEXT,
  origen TEXT
);

-- Enlaces de un solo uso para recuperar la contraseña (se guarda el hash, nunca el token).
CREATE TABLE IF NOT EXISTS recuperaciones (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  usada_en TEXT
);
CREATE INDEX IF NOT EXISTS recuperaciones_usuario ON recuperaciones(usuario_id, creada_en);

-- C-RECUPERAR-WHATSAPP (27 nov 2026): recuperar la cuenta con un código por WhatsApp, SMS o correo.
-- Nada guarda el celular ni el correo escrito: solo su huella. El código, solo su hash.
CREATE TABLE IF NOT EXISTS codigos_recuperacion (
  id TEXT PRIMARY KEY,
  identificador_hash TEXT NOT NULL,
  canal TEXT NOT NULL,
  usuarios TEXT NOT NULL,
  codigo_hash TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  usado_en TEXT
);
CREATE INDEX IF NOT EXISTS codigos_recuperacion_huella ON codigos_recuperacion(identificador_hash, creado_en);
-- Topes: 3 envíos por hora por lo escrito y por destino, exista o no la cuenta.
CREATE TABLE IF NOT EXISTS envios_recuperacion (
  id TEXT PRIMARY KEY,
  identificador_hash TEXT NOT NULL,
  destino_hash TEXT,
  ip TEXT,
  canal TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS envios_recuperacion_huella ON envios_recuperacion(identificador_hash, creado_en);
CREATE INDEX IF NOT EXISTS envios_recuperacion_destino ON envios_recuperacion(destino_hash, creado_en);
-- Auditoría de cada recuperación (pedido, código enviado, bueno o malo, tope, contraseña cambiada).
CREATE TABLE IF NOT EXISTS auditoria_recuperacion (
  id TEXT PRIMARY KEY,
  usuario_id TEXT,
  identificador_hash TEXT,
  canal TEXT,
  evento TEXT NOT NULL,
  ip TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS auditoria_recuperacion_usuario ON auditoria_recuperacion(usuario_id, creado_en);

CREATE TABLE IF NOT EXISTS restaurantes (
  id TEXT PRIMARY KEY,
  dueno_id TEXT NOT NULL UNIQUE REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  descripcion_es TEXT NOT NULL DEFAULT '',
  descripcion_en TEXT NOT NULL DEFAULT '',
  categoria TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '',
  direccion TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  imagen TEXT,
  plan TEXT NOT NULL DEFAULT 'inicial' CHECK (plan IN ('inicial', 'crece', 'elite')),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'pausado', 'rechazado')),
  abierto INTEGER NOT NULL DEFAULT 0,
  tiempo_prep_min INTEGER NOT NULL DEFAULT 20,
  regalos_pb INTEGER NOT NULL DEFAULT 300,
  zona_id TEXT NOT NULL DEFAULT 'US-FL-MIAMI',
  geohash TEXT,
  -- Orden de las categorías del menú (JSON de nombres), lo fija el restaurante.
  categorias_orden TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-TIENDAS-CATALOGO: restaurante, mercado, farmacia, licores, ferreteria… (cada uno en su servicio).
  tipo_comercio TEXT NOT NULL DEFAULT 'restaurante',
  -- C-COMISION-10-13: cuándo quedó aprobado (cuentan los tres meses al 10 %).
  aprobado_en TEXT
);
CREATE INDEX IF NOT EXISTS restaurantes_estado ON restaurantes(estado);

-- C-COMERCIOS-REVISOR (2 dic 2026, Richard por Gerencia): lo que dijo el revisor automático de cada
-- comercio en revisión. «aprobado» (lo aprobó solo), «falta» (se le pidió al comercio lo que falta,
-- en faltan_json) o «persona» (algo dudoso, en dudas_json, que ve el equipo). `desde` es cuándo
-- empezó a esperar por esa misma lista; `firma` evita pedirle dos veces lo mismo.
CREATE TABLE IF NOT EXISTS revision_comercios (
  restaurante_id TEXT PRIMARY KEY REFERENCES restaurantes(id),
  resultado TEXT NOT NULL CHECK (resultado IN ('aprobado', 'falta', 'persona')),
  faltan_json TEXT NOT NULL DEFAULT '[]',
  dudas_json TEXT NOT NULL DEFAULT '[]',
  firma TEXT NOT NULL DEFAULT '',
  avisado_en TEXT,
  avisos INTEGER NOT NULL DEFAULT 0,
  canal TEXT NOT NULL DEFAULT '',
  revisado_en TEXT NOT NULL DEFAULT (datetime('now')),
  desde TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS revision_comercios_resultado ON revision_comercios(resultado, desde);

CREATE TABLE IF NOT EXISTS platos (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  nombre_es TEXT NOT NULL,
  nombre_en TEXT NOT NULL DEFAULT '',
  descripcion_es TEXT NOT NULL DEFAULT '',
  descripcion_en TEXT NOT NULL DEFAULT '',
  categoria TEXT NOT NULL DEFAULT '',
  categoria_en TEXT NOT NULL DEFAULT '',
  precio_centavos INTEGER NOT NULL CHECK (precio_centavos >= 0),
  imagen TEXT,
  disponible INTEGER NOT NULL DEFAULT 1,
  eliminado INTEGER NOT NULL DEFAULT 0,
  orden INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS platos_restaurante ON platos(restaurante_id);

CREATE TABLE IF NOT EXISTS config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pedidos (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  repartidor_id TEXT REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('pago_pendiente', 'pagado', 'aceptado', 'listo', 'en_camino', 'entregado', 'cancelado')),
  lineas_json TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  envio INTEGER NOT NULL,
  servicio INTEGER NOT NULL,
  cargo_pequeno INTEGER NOT NULL,
  propina INTEGER NOT NULL,
  regalo INTEGER NOT NULL DEFAULT 0,
  regalo_tipo TEXT,
  zona_id TEXT NOT NULL DEFAULT 'US-FL-MIAMI',
  total INTEGER NOT NULL,
  -- Impuesto de ventas recaudado (dentro del total). 0 hasta que el contador fije la tasa.
  impuesto INTEGER NOT NULL DEFAULT 0,
  -- Cupón aplicado y su descuento (lo absorbe Tumbite: baja su ganancia).
  cupon TEXT,
  descuento INTEGER NOT NULL DEFAULT 0,
  -- Fase 2 · cobro directo: cómo paga el cliente y los TRES estados separados (entrega física =
  -- estado, cobro confirmado y conciliación). 'tarjeta' = Stripe como siempre.
  metodo_pago TEXT NOT NULL DEFAULT 'tarjeta' CHECK (metodo_pago IN ('tarjeta', 'efectivo', 'transferencia_repartidor')),
  cobro_estado TEXT NOT NULL DEFAULT 'no_aplica' CHECK (cobro_estado IN ('no_aplica', 'pendiente', 'confirmado', 'parcial', 'no_pagado')),
  monto_recibido INTEGER,
  cobro_confirmado_en TEXT,
  cobro_nota TEXT,
  -- Quién confirmó el cobro: 'repartidor' (confirmación manual, nunca «el banco»), 'admin' o 'api'.
  cobro_confirmado_por TEXT,
  conciliacion_estado TEXT NOT NULL DEFAULT 'no_aplica' CHECK (conciliacion_estado IN ('no_aplica', 'pendiente', 'conciliado', 'con_diferencia')),
  -- C-TARIFAS-PAIS: moneda del pedido (la de su país) y las tarifas que se le aplicaron.
  moneda TEXT NOT NULL DEFAULT 'USD',
  tarifas_json TEXT,
  comision INTEGER NOT NULL,
  pago_restaurante INTEGER NOT NULL,
  pago_repartidor INTEGER NOT NULL,
  complemento INTEGER NOT NULL,
  ganancia INTEGER NOT NULL,
  plan TEXT NOT NULL,
  direccion TEXT NOT NULL,
  notas TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  distancia_km REAL,
  tiempo_prep_min INTEGER,
  stripe_sesion TEXT,
  stripe_pago TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  pagado_en TEXT,
  aceptado_en TEXT,
  listo_en TEXT,
  recogido_en TEXT,
  entregado_en TEXT,
  cancelado_en TEXT
);
CREATE INDEX IF NOT EXISTS pedidos_cliente ON pedidos(cliente_id, creado_en);
CREATE INDEX IF NOT EXISTS pedidos_restaurante ON pedidos(restaurante_id, estado);
CREATE INDEX IF NOT EXISTS pedidos_estado ON pedidos(estado);
-- pedidos_sesion: retirado el 26 nov 2026 (C-INDICES-SIN-USO; ninguna consulta lo usa, ver apps/servidor/src/indicesRetirados.ts).
-- C-LECTURAS-SALUD: solo los pedidos con cobro en mano (efectivo o transferencia). Los de tarjeta no
-- entran en el índice y no pagan ninguna escritura de más; la bandeja del canario lee solo estos.
CREATE INDEX IF NOT EXISTS pedidos_cobro_en_mano ON pedidos(cobro_estado) WHERE metodo_pago != 'tarjeta';
CREATE INDEX IF NOT EXISTS pedidos_conciliacion_en_mano ON pedidos(conciliacion_estado) WHERE metodo_pago != 'tarjeta';

-- Libro de la billetera: cada entrada es dinero que entra (+) o sale (-) de una cuenta.
CREATE TABLE IF NOT EXISTS movimientos (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  pedido_id TEXT REFERENCES pedidos(id),
  monto INTEGER NOT NULL,
  concepto TEXT NOT NULL CHECK (concepto IN ('venta', 'entrega', 'propina', 'retiro', 'ajuste', 'regalo')),
  referencia TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS movimientos_usuario ON movimientos(usuario_id, creado_en);
-- C-SALDO-CLIENTE: «¿ya se le acreditó esto?» (`referencia = ?`, al pagar el saldo y en el canario)
-- por índice; solo guarda las filas con referencia.
CREATE INDEX IF NOT EXISTS movimientos_referencia ON movimientos(referencia) WHERE referencia IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS movimientos_unico ON movimientos(usuario_id, pedido_id, concepto) WHERE pedido_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS cuentas_stripe (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  stripe_cuenta TEXT NOT NULL,
  pagos_activos INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Avisos de Stripe ya procesados: el mismo aviso nunca se procesa dos veces.
CREATE TABLE IF NOT EXISTS avisos_stripe (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  recibido_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- 'procesando' mientras se aplica; 'hecho' al terminar (C-FALLOS-CRITICOS 1). Los avisos de
  -- antes de esta columna ya estaban aplicados: por eso el valor por defecto es 'hecho'.
  estado TEXT NOT NULL DEFAULT 'hecho' CHECK (estado IN ('procesando', 'hecho'))
);

-- C-REGRESO-PASAJERO (25 nov 2026): `zona_base_id` es su ciudad base (a la que vuelve). Se llena sola
-- al conectarse la primera vez (o al elegir su ciudad) y el equipo la cambia desde su ficha. En
-- bases viejas llega con COLUMNAS (esquema.ts).
CREATE TABLE IF NOT EXISTS repartidores (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  tipo TEXT NOT NULL DEFAULT 'independiente' CHECK (tipo IN ('independiente', 'empleado')),
  conectado INTEGER NOT NULL DEFAULT 0,
  lat REAL,
  lng REAL,
  ubicacion_en TEXT,
  puntos INTEGER NOT NULL DEFAULT 0,
  zona_id TEXT NOT NULL DEFAULT 'US-FL-MIAMI',
  geohash TEXT,
  -- Pausa (18 oct 2026, C-REPARTIDOR-GRANDES): conectado pero sin recibir ofertas, como en Dasher.
  pausado INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  zona_base_id TEXT,
  -- C-TELEFONO-VIVO (30 dic 2026): cuándo habló su teléfono con una posición atrasada (GPS clavado).
  contacto_en TEXT
);

-- Pedidos que un repartidor aceptó y no entregó (soltó o se perdió), para su tasa de finalización
-- (C-REPARTIDOR-GRANDES). Se guarda aparte porque al soltar el pedido deja de llevar su id.
CREATE TABLE IF NOT EXISTS abandonos_repartidor (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pedido_id, repartidor_id)
);
CREATE INDEX IF NOT EXISTS abandonos_repartidor_quien ON abandonos_repartidor(repartidor_id, creado_en);

-- Cada oferta de un pedido a un repartidor. Rechazar NO castiga: solo pasa al siguiente.
CREATE TABLE IF NOT EXISTS ofertas (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('ofrecida', 'aceptada', 'rechazada', 'vencida')),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-TIEMPOS-OPERACION (15 nov 2026): km del repartidor al restaurante al ofrecérselo y cuándo la
  -- aceptó. Se escriben en el MISMO INSERT y el MISMO UPDATE de siempre: cero filas de más.
  km REAL,
  respondida_en TEXT,
  -- C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026): cuándo tocó Aceptar o Rechazar según SU teléfono, cuánto le tardó
  -- la respuesta (medido por el teléfono) y cuándo lo recibió el servidor. También en COLUMNAS.
  toco_en TEXT,
  respuesta_tardo_ms INTEGER,
  toque_recibido_en TEXT,
  toque_resultado TEXT, -- lo que vio el teléfono (RESULTADOS_TOQUE)
  PRIMARY KEY (pedido_id, repartidor_id)
);
CREATE INDEX IF NOT EXISTS ofertas_repartidor ON ofertas(repartidor_id, estado);
-- C-LECTURAS-POR-PETICION (13 nov 2026): vencer las ofertas viejas corre en cada consulta de ofertas
-- del repartidor y en cada vuelta del reloj; sin esto recorría TODAS las ofertas de la historia.
-- Parcial: solo guarda las que siguen «ofrecida» (dos escrituras por oferta: al nacer y al cerrarse).
CREATE INDEX IF NOT EXISTS ofertas_ofrecidas ON ofertas(creada_en) WHERE estado = 'ofrecida';

-- Calificaciones: al restaurante y al repartidor por separado.
CREATE TABLE IF NOT EXISTS calificaciones (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  estrellas_restaurante INTEGER CHECK (estrellas_restaurante BETWEEN 1 AND 5),
  estrellas_repartidor INTEGER CHECK (estrellas_repartidor BETWEEN 1 AND 5),
  culpa_restaurante INTEGER NOT NULL DEFAULT 0,
  comentario TEXT NOT NULL DEFAULT '',
  -- Respuesta pública del restaurante (como en DoorDash Merchant y Uber Eats Manager).
  respuesta TEXT,
  respondida_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-AUDITIVA-REPARTIDOR (2 nov 2026), como Uber y DoorDash: el repartidor sordo o con dificultad
-- auditiva lo marca en su app; el cliente y el restaurante lo ven para escribirle en vez de llamar.
CREATE TABLE IF NOT EXISTS accesibilidad_repartidor (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  auditiva INTEGER NOT NULL DEFAULT 0 CHECK (auditiva IN (0, 1)),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-GUSTO-PLATOS (2 nov 2026), como DoorDash: pulgar arriba o abajo por plato al calificar el pedido.
CREATE TABLE IF NOT EXISTS calificaciones_platos (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  plato_id TEXT NOT NULL,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  gusta INTEGER NOT NULL CHECK (gusta IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pedido_id, plato_id)
);
CREATE INDEX IF NOT EXISTS calificaciones_platos_restaurante ON calificaciones_platos(restaurante_id, plato_id);

-- C-ELOGIOS-MOTIVOS (BRE-3, 2 nov 2026), como Uber Eats y DoorDash: con 5 estrellas, elogios ya
-- escritos; con 3 o menos, el motivo. Los motivos sobre el repartidor solo los ve el equipo.
CREATE TABLE IF NOT EXISTS calificaciones_etiquetas (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  para TEXT NOT NULL CHECK (para IN ('repartidor', 'restaurante')),
  tipo TEXT NOT NULL CHECK (tipo IN ('elogio', 'motivo')),
  etiqueta TEXT NOT NULL,
  repartidor_id TEXT REFERENCES usuarios(id),
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pedido_id, para, etiqueta)
);
CREATE INDEX IF NOT EXISTS calificaciones_etiquetas_repartidor ON calificaciones_etiquetas(repartidor_id, tipo);
CREATE INDEX IF NOT EXISTS calificaciones_etiquetas_restaurante ON calificaciones_etiquetas(restaurante_id, tipo);

-- C-PEDIDO-PRUEBA (BRE-4, 2 nov 2026), como «Create test order» de DoorDash Merchant: pedido
-- ficticio para practicar. Tabla aparte A PROPÓSITO: nunca entra en pedidos, la conciliación, los
-- informes, el embudo ni el despacho. Sin cobro, sin repartidor y sin cliente.
CREATE TABLE IF NOT EXISTS pedidos_prueba (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  creado_por TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('pagado', 'aceptado', 'listo', 'terminado', 'cancelado')),
  lineas_json TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  moneda TEXT NOT NULL DEFAULT 'USD',
  tiempo_prep_min INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  aceptado_en TEXT,
  listo_en TEXT,
  terminado_en TEXT
);
CREATE INDEX IF NOT EXISTS pedidos_prueba_restaurante ON pedidos_prueba(restaurante_id, estado);

-- C-ENTREGA-PRACTICA (3 nov 2026): el pedido de prueba de una cuenta de revisión del restaurante
-- le llega como oferta de práctica solo a las cuentas de revisión del repartidor. Su propia tabla,
-- fuera de pedidos, ofertas y el libro: sin cobro ni pago al repartidor.
CREATE TABLE IF NOT EXISTS entregas_practica (
  pedido_prueba_id TEXT NOT NULL REFERENCES pedidos_prueba(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('aceptado', 'en_camino', 'entregado', 'rechazada', 'soltada')),
  llego_restaurante INTEGER NOT NULL DEFAULT 0,
  verificado INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  recogido_en TEXT,
  entregado_en TEXT,
  PRIMARY KEY (pedido_prueba_id, repartidor_id)
);

-- C-PRACTICA-SIN-ATAJOS (1 dic 2026): dónde estaba el repartidor al aceptar la práctica y sus fotos.
CREATE TABLE IF NOT EXISTS practica_ancla (
  pedido_prueba_id TEXT NOT NULL REFERENCES pedidos_prueba(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  foto_recogida INTEGER NOT NULL DEFAULT 0,
  foto_entrega INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pedido_prueba_id, repartidor_id)
);

CREATE TABLE IF NOT EXISTS regalos_config (
  restaurante_id TEXT PRIMARY KEY REFERENCES restaurantes(id),
  cumpleanos INTEGER NOT NULL DEFAULT 1,
  cumple_plato_id TEXT,
  sellos INTEGER NOT NULL DEFAULT 1,
  sellos_meta INTEGER NOT NULL DEFAULT 10,
  sellos_plato_id TEXT,
  vuelve INTEGER NOT NULL DEFAULT 0,
  vuelve_dias INTEGER NOT NULL DEFAULT 30,
  vuelve_pb INTEGER NOT NULL DEFAULT 1000
);

-- Cada cambio de estado de un pedido queda anotado: quién, cuándo y a qué estado.
CREATE TABLE IF NOT EXISTS historial_estados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  estado TEXT NOT NULL,
  actor_id TEXT,
  -- C-RASTRO (22 nov 2026): dónde estaba el repartidor en ese paso (también en COLUMNAS). Va en la
  -- misma fila que ya se escribía: cero escrituras de más.
  lat REAL,
  lng REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS historial_pedido ON historial_estados(pedido_id, creado_en);

-- Bitácora del Manager (reglas sin IA): recordatorios, cancelaciones automáticas y alertas.
-- Un evento por pedido y tipo: así un aviso no se repite aunque el reloj pase muchas veces.
CREATE TABLE IF NOT EXISTS bitacora_pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  evento TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (pedido_id, evento)
);

-- Lista de espera de la landing: comensales, restaurantes y repartidores.
CREATE TABLE IF NOT EXISTS lista_espera (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('comensal', 'restaurante', 'repartidor')),
  zona_id TEXT REFERENCES zonas(id),
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL COLLATE NOCASE,
  telefono TEXT NOT NULL DEFAULT '',
  ciudad TEXT NOT NULL DEFAULT '',
  codigo_postal TEXT NOT NULL DEFAULT '',
  negocio TEXT NOT NULL DEFAULT '',
  vehiculo TEXT NOT NULL DEFAULT '',
  idioma TEXT NOT NULL DEFAULT 'es',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  pais TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  origen TEXT NOT NULL DEFAULT 'web',
  -- C-ESPERA-LUGAR-REAL y C-ESPERA-TIPO-CLARO (2 dic 2026; también en COLUMNAS).
  lugar_pais TEXT,
  lugar_estado TEXT,
  lugar_municipio TEXT,
  lugar_ciudad TEXT,
  lugar_id TEXT,
  lugar_lat REAL,
  lugar_lng REAL,
  lugar_origen TEXT,
  rubro TEXT NOT NULL DEFAULT '',
  direccion_negocio TEXT NOT NULL DEFAULT '',
  telefono_negocio TEXT NOT NULL DEFAULT '',
  negocio_lat REAL,
  negocio_lng REAL,
  avisado_en TEXT,
  UNIQUE (tipo, correo)
);

-- C-ESPERA-APERTURA (2 dic 2026, Richard por Gerencia): al abrir una zona, quienes esperaban ahí
-- (cuentas en espera y anotados de la lista de espera) quedan POR AVISAR hasta que el equipo confirma
-- la apertura; los negocios y conductores, además, quedan pendientes para contactar. Nada sale solo.
CREATE TABLE IF NOT EXISTS apertura_pendientes (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  -- 'cuenta' (usuarios.id) o 'espera' (lista_espera.id).
  origen TEXT NOT NULL CHECK (origen IN ('cuenta', 'espera')),
  destino_id TEXT NOT NULL,
  -- 'cliente', 'conductor' o 'negocio'.
  tipo TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  aviso TEXT NOT NULL DEFAULT 'por_avisar' CHECK (aviso IN ('por_avisar', 'avisado', 'fallido')),
  avisado_en TEXT,
  aviso_detalle TEXT,
  confirmado_por TEXT,
  contacto TEXT NOT NULL DEFAULT '' CHECK (contacto IN ('', 'pendiente', 'contactado')),
  contactado_en TEXT,
  contactado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (zona_id, origen, destino_id)
);
CREATE INDEX IF NOT EXISTS apertura_pendientes_zona ON apertura_pendientes(zona_id, aviso, contacto);

-- Tickets: cada formulario abre una conversación (como en YaDominios Cloud). La persona no necesita
-- cuenta: su llave es el código largo del enlace /t/<codigo> que recibe por correo (no se indexa).
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL CHECK (tipo IN ('espera_comensal', 'espera_restaurante', 'espera_repartidor', 'franquicia', 'queja', 'soporte')),
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'respondido', 'cerrado')),
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL COLLATE NOCASE,
  telefono TEXT NOT NULL DEFAULT '',
  pais TEXT NOT NULL DEFAULT '',
  ciudad TEXT NOT NULL DEFAULT '',
  idioma TEXT NOT NULL DEFAULT 'es',
  asunto TEXT NOT NULL,
  datos_json TEXT NOT NULL DEFAULT '{}',
  usuario_id TEXT REFERENCES usuarios(id),
  pedido_id TEXT REFERENCES pedidos(id),
  zona_id TEXT REFERENCES zonas(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-MONITOREO-SERVICIOS (15 nov 2026): el viaje (auto, moto o envío) del reclamo. Su índice
  -- parcial vive en INDICES de esquema.ts (aquí rompería una base donde la columna aún no existe).
  operacion_id TEXT
);
CREATE INDEX IF NOT EXISTS tickets_estado ON tickets(estado, actualizado_en);
CREATE INDEX IF NOT EXISTS tickets_zona ON tickets(zona_id, estado, actualizado_en);

-- C-TICKETS-EQUIPO: respuestas guardadas del equipo, en los dos idiomas.
CREATE TABLE IF NOT EXISTS respuestas_guardadas (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  texto_es TEXT NOT NULL,
  texto_en TEXT NOT NULL DEFAULT '',
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ticket_mensajes (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  autor TEXT NOT NULL CHECK (autor IN ('persona', 'equipo')),
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ticket_mensajes_ticket ON ticket_mensajes(ticket_id, creado_en);

-- Franquicias: una por zona (ciudad). El franquiciado entra a su panel con su propia dirección
-- (/panel/franquicia-<ciudad>-<codigo>); el código es largo y no se adivina.
CREATE TABLE IF NOT EXISTS franquicias (
  id TEXT PRIMARY KEY,
  -- La ciudad (zona). Desde el 17 oct 2026 una ciudad puede tener VARIAS franquicias: cada una
  -- administra las áreas que se le asignan en franquicia_areas (C-TERRITORIO).
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  codigo TEXT NOT NULL UNIQUE,
  estado TEXT NOT NULL DEFAULT 'prospecto' CHECK (estado IN ('prospecto', 'vendida', 'activa', 'pausada', 'cerrada')),
  dueno_id TEXT REFERENCES usuarios(id),
  dueno_correo TEXT NOT NULL DEFAULT '',
  motos INTEGER NOT NULL DEFAULT 0,
  notas TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  vendida_en TEXT,
  nombre TEXT NOT NULL DEFAULT '',
  -- La solicitud del formulario «Quiero una franquicia» de la que salió (si salió de una).
  ticket_id TEXT REFERENCES tickets(id),
  -- Condiciones comerciales (cuota, porcentajes, derechos): JSON con valores null hasta que el
  -- negocio las defina. Ningún cálculo de dinero las lee todavía.
  condiciones_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS franquicias_zona ON franquicias(zona_id, estado);
-- Áreas de cobertura dentro de una ciudad, dibujadas como polígonos [[lng, lat], …] (C-TERRITORIO).
-- Una ciudad SIN áreas publicadas sigue con su círculo (radio_km), como Miami hasta hoy.
CREATE TABLE IF NOT EXISTS areas (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  nombre TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'proximamente', 'activa', 'pausada', 'cerrada')),
  poligono TEXT NOT NULL,
  min_lat REAL NOT NULL,
  max_lat REAL NOT NULL,
  min_lng REAL NOT NULL,
  max_lng REAL NOT NULL,
  -- Conflicto en el borde compartido: gana la mayor prioridad, luego la más antigua.
  prioridad INTEGER NOT NULL DEFAULT 0,
  apertura_prevista TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT REFERENCES usuarios(id)
);
CREATE INDEX IF NOT EXISTS areas_zona_estado ON areas(zona_id, estado);
CREATE INDEX IF NOT EXISTS areas_caja ON areas(min_lat, max_lat, min_lng, max_lng);
-- Cada área la administra UNA sola franquicia (clave primaria = área).
CREATE TABLE IF NOT EXISTS franquicia_areas (
  area_id TEXT PRIMARY KEY REFERENCES areas(id),
  franquicia_id TEXT NOT NULL REFERENCES franquicias(id),
  asignada_en TEXT NOT NULL DEFAULT (datetime('now')),
  asignada_por TEXT REFERENCES usuarios(id)
);
CREATE INDEX IF NOT EXISTS franquicia_areas_franquicia ON franquicia_areas(franquicia_id);
-- Quién entra al panel de una franquicia: su dueño y sus managers. Se asigna por correo; si la
-- cuenta todavía no existe, queda esperando y vale apenas la persona se registre con ese correo.
CREATE TABLE IF NOT EXISTS franquicia_miembros (
  franquicia_id TEXT NOT NULL REFERENCES franquicias(id),
  correo TEXT NOT NULL COLLATE NOCASE,
  rol TEXT NOT NULL CHECK (rol IN ('dueno', 'manager')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  creado_por TEXT REFERENCES usuarios(id),
  PRIMARY KEY (franquicia_id, correo)
);
CREATE INDEX IF NOT EXISTS franquicia_miembros_correo ON franquicia_miembros(correo);

-- Datos del repartidor que pide cualquier plataforma seria (como DoorDash): vehículo, licencia,
-- seguro y verificación de antecedentes. El número de seguro social y el banco NO se guardan aquí:
-- los maneja Stripe Connect. Solo los ve el repartidor y el superadmin.
CREATE TABLE IF NOT EXISTS repartidor_datos (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  vehiculo_tipo TEXT NOT NULL DEFAULT '' CHECK (vehiculo_tipo IN ('', 'carro', 'moto', 'scooter', 'bicicleta', 'a_pie')),
  marca TEXT NOT NULL DEFAULT '',
  modelo TEXT NOT NULL DEFAULT '',
  anio INTEGER,
  color TEXT NOT NULL DEFAULT '',
  placa TEXT NOT NULL DEFAULT '',
  licencia_numero TEXT NOT NULL DEFAULT '',
  licencia_estado TEXT NOT NULL DEFAULT '',
  licencia_vence TEXT,
  seguro_aseguradora TEXT NOT NULL DEFAULT '',
  seguro_poliza TEXT NOT NULL DEFAULT '',
  seguro_vence TEXT,
  seguro_tumbite INTEGER NOT NULL DEFAULT 0,
  antecedentes TEXT NOT NULL DEFAULT 'pendiente' CHECK (antecedentes IN ('pendiente', 'aprobado', 'rechazado')),
  antecedentes_fecha TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Datos de la empresa del restaurante (como pide DoorDash al registrarse). El número fiscal y el
-- banco los pide Stripe Connect al conectar la billetera; aquí no se guardan.
CREATE TABLE IF NOT EXISTS restaurante_empresa (
  restaurante_id TEXT PRIMARY KEY REFERENCES restaurantes(id),
  nombre_legal TEXT NOT NULL DEFAULT '',
  tipo_empresa TEXT NOT NULL DEFAULT '',
  direccion_fiscal TEXT NOT NULL DEFAULT '',
  dueno_nombre TEXT NOT NULL DEFAULT '',
  dueno_telefono TEXT NOT NULL DEFAULT '',
  dueno_correo TEXT NOT NULL DEFAULT '',
  manager_nombre TEXT NOT NULL DEFAULT '',
  manager_telefono TEXT NOT NULL DEFAULT '',
  manager_correo TEXT NOT NULL DEFAULT '',
  horario TEXT NOT NULL DEFAULT '',
  sitio_web TEXT NOT NULL DEFAULT '',
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Contadores por zona para los ID de repartidor (US-MIA-000123): suben de uno en uno, sin choques.
CREATE TABLE IF NOT EXISTS contadores (
  clave TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0
);

-- C-ID-DEL-PAIS (21 nov 2026): los ID de repartidor que se reasignaron (uno puesto con el país
-- equivocado, o un cambio de ciudad). El ID viejo sigue encontrándose en el buscador.
CREATE TABLE IF NOT EXISTS codigos_repartidor_anteriores (
  codigo TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  motivo TEXT NOT NULL,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS codigos_repartidor_anteriores_usuario ON codigos_repartidor_anteriores(usuario_id);

-- C-HORA-LLEGADA y C-RASTREO-VIVO (16 nov 2026): la ÚLTIMA hora de llegada calculada de un pedido o
-- viaje en marcha (clave «pedido:<id>» o «viaje:<id>»), UNA fila que se reescribe como mucho cada
-- 90 s con una ubicación nueva del repartidor (nunca por mirar) y que leen todos: la ficha del
-- equipo y la app del cliente. `ruta` es la línea de Google (solo para dibujar sobre mapa de Google,
-- guardado temporal: se borra a las 24 h). `ancla_*`: último lugar donde se lo vio moverse
-- (para «detenido»). Solo la llave primaria: ningún índice de más.
CREATE TABLE IF NOT EXISTS llegadas_estimadas (
  clave TEXT PRIMARY KEY,
  fase TEXT NOT NULL,
  duracion_s INTEGER NOT NULL,
  tramo_s INTEGER,
  distancia_m INTEGER NOT NULL,
  fuente TEXT NOT NULL CHECK (fuente IN ('trafico', 'estimada')),
  motivo TEXT NOT NULL DEFAULT '',
  ruta TEXT,
  desde_lat REAL NOT NULL,
  desde_lng REAL NOT NULL,
  calculada_en INTEGER NOT NULL,
  ancla_lat REAL NOT NULL,
  ancla_lng REAL NOT NULL,
  ancla_en INTEGER NOT NULL,
  objetivo_lat REAL,
  objetivo_lng REAL,
  destino_lat REAL,
  destino_lng REAL
);

-- KYC (verificación de identidad): repartidores y dueños de restaurante. Las fotos van al almacén
-- en kyc/<usuario>/… y NUNCA se sirven al público: solo el superadmin las ve, por una ruta propia.
-- El restaurante además manda una foto del local con la ubicación del celular (para que no haya
-- restaurantes falsos ni mudados) y se vuelve a verificar cada año.
CREATE TABLE IF NOT EXISTS kyc (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  estado TEXT NOT NULL DEFAULT 'sin_enviar' CHECK (estado IN ('sin_enviar', 'pendiente', 'aprobado', 'rechazado')),
  motivo TEXT NOT NULL DEFAULT '',
  doc_tipo TEXT NOT NULL DEFAULT '' CHECK (doc_tipo IN ('', 'licencia', 'pasaporte', 'identificacion')),
  doc_frente TEXT,
  doc_reverso TEXT,
  selfie TEXT,
  local TEXT,
  local_lat REAL,
  local_lng REAL,
  local_distancia_m INTEGER,
  enviado_en TEXT,
  revisado_en TEXT,
  revisado_por TEXT,
  proxima_revision TEXT
);
CREATE INDEX IF NOT EXISTS kyc_estado ON kyc(estado, enviado_en);

-- C-CAMBIAR-FOTO-PERFIL (10 dic 2026): la foto nueva que un conductor pidió para su perfil. Queda
-- «pendiente» hasta que el equipo la decide; la foto anterior se conserva como evidencia.
CREATE TABLE IF NOT EXISTS cambios_foto (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  clave TEXT NOT NULL,
  clave_anterior TEXT NOT NULL,
  miniatura TEXT,
  miniatura_anterior TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  motivo TEXT NOT NULL DEFAULT '',
  pedida_en TEXT NOT NULL DEFAULT (datetime('now')),
  decidida_en TEXT,
  decidida_por TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS cambios_foto_una_pendiente ON cambios_foto(usuario_id) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS cambios_foto_persona ON cambios_foto(usuario_id, pedida_en);
CREATE INDEX IF NOT EXISTS cambios_foto_estado ON cambios_foto(estado, pedida_en);

-- C-FOTO-CON-CAMISA (13 dic 2026, Richard): cada foto de perfil (la que ve el pasajero) leída para ver
-- si la persona salió sin camisa. Una fila por foto (su clave en el almacén): la aprobada de antes y la
-- nueva que pide un cambio. `pedida_en`: se le pidió cambiarla con un mensaje amable, sin quitarle el
-- trabajo; deja de estar pendiente sola cuando su foto de perfil cambia.
CREATE TABLE IF NOT EXISTS fotos_camisa (
  clave TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  resultado TEXT NOT NULL CHECK (resultado IN ('si', 'duda', 'no', 'sin_ia')),
  confianza INTEGER,
  leida_en TEXT NOT NULL DEFAULT (datetime('now')),
  pedida_en TEXT
);
CREATE INDEX IF NOT EXISTS fotos_camisa_persona ON fotos_camisa(usuario_id);
CREATE INDEX IF NOT EXISTS fotos_camisa_resultado ON fotos_camisa(resultado, pedida_en);

-- C-MERCHANT-POR-FOTO (29 nov 2026, Richard): la decisión del equipo sobre CADA foto de la verificación
-- de un negocio (documento del dueño, cara y local). «aprobado» o «repetir» (pedida de nuevo, con su
-- motivo). Cuando todas las fotos están aprobadas y el negocio tiene zona, la verificación queda
-- aprobada sola. Una foto nueva del negocio borra su decisión vieja (vuelve a revisión).
CREATE TABLE IF NOT EXISTS kyc_piezas (
  -- Sin REFERENCES a propósito: borrar una cuenta no debe leer una tabla más (se borra con su kyc).
  usuario_id TEXT NOT NULL,
  pieza TEXT NOT NULL CHECK (pieza IN ('doc_frente', 'doc_reverso', 'selfie', 'local')),
  estado TEXT NOT NULL CHECK (estado IN ('aprobado', 'repetir')),
  motivo TEXT NOT NULL DEFAULT '',
  decidido_por TEXT NOT NULL,
  decidido_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, pieza)
);

-- Pruebas de recogida y de entrega. El repartidor toma la foto del pedido en el restaurante y el
-- restaurante la confirma en su pantalla: recién ahí el pedido sale «en camino». Al entregar, la
-- foto se toma en la puerta (a menos de 200 m de la dirección). Las fotos van al almacén en
-- evidencias/<pedido>/… y solo las ven el cliente, el restaurante, el repartidor y nuestro equipo.
CREATE TABLE IF NOT EXISTS evidencias (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('recogida', 'entrega')),
  clave TEXT NOT NULL,
  lat REAL,
  lng REAL,
  distancia_m INTEGER,
  -- Cómo se entregó: en mano, en la puerta, o en lugar seguro (con la nota de dónde quedó).
  modo TEXT,
  nota TEXT NOT NULL DEFAULT '',
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  confirmada_en TEXT,
  PRIMARY KEY (pedido_id, tipo)
);

-- Hitos del repartidor en un pedido (los marca el servidor con la ubicación del celular, no el
-- repartidor): llegó al restaurante, llegó a la puerta del cliente, «casi llega» (aviso al cliente),
-- y la espera evitable en segundos (lo que esperó después de la hora de listo), como DoorDash.
CREATE TABLE IF NOT EXISTS hitos_pedido (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  hito TEXT NOT NULL CHECK (hito IN ('llego_restaurante', 'casi_llega', 'llego_cliente', 'espera_evitable', 'verificado', 'no_aparece')),
  valor INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pedido_id, hito)
);

-- Cómo quiere recibir el cliente: en la puerta (foto obligatoria) o en mano (foto opcional).
CREATE TABLE IF NOT EXISTS preferencias_entrega (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  modo TEXT NOT NULL CHECK (modo IN ('puerta', 'mano'))
);

-- Chat entre el cliente y el repartidor de un pedido, solo mientras el pedido está activo.
-- Sin números de teléfono: queda registrado y nuestro equipo puede leerlo si hay un reclamo.
CREATE TABLE IF NOT EXISTS mensajes_pedido (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  de_usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS mensajes_pedido_idx ON mensajes_pedido(pedido_id, id);


-- Algo agotado: el restaurante marca el plato que no tiene; el cliente decide en su app si lo
-- quita (se le devuelve esa parte) o cancela todo. Si no responde en 5 minutos, se quita.
CREATE TABLE IF NOT EXISTS ajustes_pedido (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  plato_id TEXT NOT NULL,
  nombre_es TEXT NOT NULL DEFAULT '',
  nombre_en TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'quitado', 'cancelado')),
  devolucion INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT
);

-- C-DEVOLUCIONES-AJUSTE (ETP-2, 3 nov 2026): cada reembolso de Stripe por un plato o producto
-- agotado deja SU fila, escrita en el mismo paso que el recálculo del pedido. `ajustes_pedido`
-- guarda solo el último faltante (una fila por pedido); aquí quedan todos, con su monto exacto,
-- para que la conciliación cruce cada reembolso `plato_agotado` de Stripe por id y por monto.
CREATE TABLE IF NOT EXISTS devoluciones_ajuste (
  id TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  plato_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  stripe_reembolso TEXT NOT NULL,
  clave TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS devoluciones_ajuste_pedido ON devoluciones_ajuste(pedido_id);

-- El cobro de cada pedido: se AUTORIZA al pedir y se CAPTURA al entregar (por el total vigente).
-- Cancelar antes de capturar anula la autorización: sin reembolso y sin comisión de Stripe.
CREATE TABLE IF NOT EXISTS cobros (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  autorizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  capturado_en TEXT,
  capturado INTEGER,
  cancelado_en TEXT
);

-- C-COBRO-AL-ENTREGAR (16 oct 2026, Entrega 1b): la liquidación de cada entrega. Nace en el MISMO
-- lote que pasa el pedido a «entregado» y anota los abonos; su clave primaria impide entregar (y
-- abonar) dos veces. Guarda el estado de la captura en Stripe para reintentarla con seguridad.
CREATE TABLE IF NOT EXISTS liquidaciones (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'capturando', 'capturada', 'reintentar', 'revision', 'no_aplica')),
  pi TEXT,
  monto INTEGER NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  proximo_en TEXT,
  error TEXT,
  capturado_en TEXT,
  -- Cuándo se avisó al equipo de que quedó en revisión (una sola vez; la resuelve un administrador).
  alertado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS liquidaciones_por_cobrar ON liquidaciones(estado, proximo_en);

-- PIN de 4 dígitos para la entrega en mano, si el cliente lo pidió (lo apaga si recibe otra persona).
CREATE TABLE IF NOT EXISTS pines_entrega (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  pin TEXT NOT NULL,
  usado_en TEXT,
  -- Equivocaciones acumuladas: a la quinta el PIN se bloquea (F19, C-INTENTOS).
  intentos INTEGER NOT NULL DEFAULT 0
);

-- Devoluciones DESPUÉS de entregar (queja atendida por soporte): reembolso parcial o total en
-- Stripe con quién la asume. Auditoría final, punto A.12. Nunca se borra: cuadra la conciliación.
CREATE TABLE IF NOT EXISTS devoluciones (
  id TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  monto INTEGER NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  cargar_a TEXT NOT NULL DEFAULT 'tumbite' CHECK (cargar_a IN ('tumbite', 'restaurante', 'repartidor')),
  actor_id TEXT REFERENCES usuarios(id),
  stripe_reembolso TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS devoluciones_pedido ON devoluciones(pedido_id);

-- Disputas (contracargos) que Stripe avisa por webhook. La evidencia se manda desde el panel de
-- Stripe; aquí se ve cuáles hay, cuánto y hasta cuándo responder.
CREATE TABLE IF NOT EXISTS disputas (
  id TEXT PRIMARY KEY,
  pedido_id TEXT REFERENCES pedidos(id),
  stripe_pago TEXT,
  monto INTEGER NOT NULL DEFAULT 0,
  motivo TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT '',
  vence_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Recarga del saldo prepago disputada (si la disputa no es de un pedido).
  recarga_id TEXT,
  -- Flex · Fase 4: recarga de la billetera de una empresa disputada.
  recarga_empresa_id TEXT
);

-- Estado anterior de cada pieza del canario, para avisar UNA vez al pasar a rojo (F11).
CREATE TABLE IF NOT EXISTS alertas_canario (
  pieza TEXT PRIMARY KEY,
  estado TEXT NOT NULL,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
  avisado_en TEXT
);

-- Límite de intentos por IP y ruta que sobrevive al aislado (entrar, registro, recuperar).
CREATE TABLE IF NOT EXISTS intentos_limite (
  llave TEXT PRIMARY KEY,
  cuenta INTEGER NOT NULL DEFAULT 0,
  desde TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Horarios reales del restaurante: uno o más turnos por día (0 = domingo … 6 = sábado), en la
-- hora de su zona. Si cierra después de medianoche, «cierra» es menor que «abre». Sin turnos
-- cargados, manda solo el botón de abrir/pausar (hasta que la lista de activación los exija).
CREATE TABLE IF NOT EXISTS horarios_restaurante (
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  dia INTEGER NOT NULL CHECK (dia BETWEEN 0 AND 6),
  abre TEXT NOT NULL,
  cierra TEXT NOT NULL,
  PRIMARY KEY (restaurante_id, dia, abre)
);

-- Modificadores de los platos: grupos (tamaño, extras, sin…) con mínimo y máximo de elección,
-- y opciones con su precio extra. Lo elegido se guarda dentro de cada línea del pedido.
CREATE TABLE IF NOT EXISTS grupos_opciones (
  id TEXT PRIMARY KEY,
  plato_id TEXT NOT NULL REFERENCES platos(id),
  nombre_es TEXT NOT NULL,
  nombre_en TEXT NOT NULL DEFAULT '',
  minimo INTEGER NOT NULL DEFAULT 0,
  maximo INTEGER NOT NULL DEFAULT 1,
  orden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS grupos_opciones_plato ON grupos_opciones(plato_id, orden);
CREATE TABLE IF NOT EXISTS opciones (
  id TEXT PRIMARY KEY,
  grupo_id TEXT NOT NULL REFERENCES grupos_opciones(id),
  nombre_es TEXT NOT NULL,
  nombre_en TEXT NOT NULL DEFAULT '',
  precio_centavos INTEGER NOT NULL DEFAULT 0,
  disponible INTEGER NOT NULL DEFAULT 1,
  orden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS opciones_grupo ON opciones(grupo_id, orden);

-- Últimas ubicaciones del repartidor (con la precisión que reporta el celular): para decir «llegó»
-- hacen falta dos lecturas coherentes y precisas, no una sola. Se limpian solas (2 minutos).
-- C-UBICACIONES-SIN-AUTOINCREMENTO: sin AUTOINCREMENT (cada punto escribía también sqlite_sequence).
CREATE TABLE IF NOT EXISTS ubicaciones_recientes (
  id INTEGER PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  precision_m REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ubicaciones_recientes_idx ON ubicaciones_recientes(usuario_id, id);

-- C-BITACORA-CORTES (28 dic 2026; todos los países, Driver Android): la HISTORIA de los cortes de
-- ubicación con su causa. Una fila por cada hueco de tres minutos o más entre dos envíos recibidos:
-- cuánto duró, quién lo revivió, qué pasó en el tramo (lecturas que llegaron, envíos fallidos por
-- clase), cómo estaba el teléfono al volver y antes, por qué murió el proceso, y con qué teléfono y qué
-- motor de rastreo. Sin ubicación ni datos de la persona. El id lo pone el teléfono: repetir el envío
-- no escribe. Presupuesto: una escritura por corte, con tope por conductor y día.
CREATE TABLE IF NOT EXISTS ubicacion_cortes (
  -- Sin llave foránea a propósito: borrar una cuenta no tiene que pasar por aquí (ni fallar por aquí).
  usuario_id TEXT NOT NULL,
  id TEXT NOT NULL,
  sesion_id TEXT,
  inicio_en TEXT NOT NULL,
  fin_en TEXT NOT NULL,
  duracion_s INTEGER NOT NULL,
  origen TEXT NOT NULL,
  causa TEXT,
  motor TEXT NOT NULL,
  con_viaje INTEGER NOT NULL DEFAULT 0,
  lecturas INTEGER NOT NULL DEFAULT 0,
  envios_buenos INTEGER NOT NULL DEFAULT 0,
  f_sin_red INTEGER NOT NULL DEFAULT 0,
  f_tiempo INTEGER NOT NULL DEFAULT 0,
  f_5xx INTEGER NOT NULL DEFAULT 0,
  f_429 INTEGER NOT NULL DEFAULT 0,
  f_4xx INTEGER NOT NULL DEFAULT 0,
  -- 30 dic 2026: lectura vieja, respuesta sin acuse válido y sesión ilegible. También en COLUMNAS.
  f_vieja INTEGER NOT NULL DEFAULT 0,
  f_acuse INTEGER NOT NULL DEFAULT 0,
  f_sesion INTEGER NOT NULL DEFAULT 0,
  ultima_lectura_en TEXT,
  v_pantalla INTEGER,
  v_reposo INTEGER,
  v_reposo_ligero INTEGER,
  v_cargando INTEGER,
  v_red TEXT,
  v_bateria INTEGER,
  v_ahorro INTEGER,
  v_exenta INTEGER,
  v_permiso_fondo INTEGER,
  v_grupo_uso INTEGER,
  -- Batería «Restringida», si había un servicio corriendo y si Android lo tenía DE VERDAD en primer
  -- plano al volver (v_) y en el último envío bueno antes del corte (a_).
  v_restringida INTEGER,
  v_servicio INTEGER,
  v_primer_plano INTEGER,
  a_primer_plano INTEGER,
  antes TEXT,
  muerte_razon TEXT,
  muerte_importancia INTEGER,
  muerte_en TEXT,
  muerte_senal INTEGER,
  marca TEXT,
  modelo TEXT,
  android TEXT,
  version TEXT,
  recibido_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, id)
);
CREATE INDEX IF NOT EXISTS ubicacion_cortes_recibido ON ubicacion_cortes(usuario_id, recibido_en);

-- C-BITACORA-CORTES: una fila por CONEXIÓN de un conductor (de conectarse a desconectarse), con sus
-- horas y sus totales. Con ella se calculan los cortes por cada cien horas de conexión. Una escritura
-- por conexión, al cerrarse.
CREATE TABLE IF NOT EXISTS conexion_sesiones (
  -- Sin llave foránea a propósito: borrar una cuenta no tiene que pasar por aquí (ni fallar por aquí).
  usuario_id TEXT NOT NULL,
  id TEXT NOT NULL,
  conectado_en TEXT NOT NULL,
  desconectado_en TEXT,
  ultima_actividad_en TEXT,
  cierre TEXT NOT NULL,
  motor TEXT NOT NULL,
  lecturas INTEGER NOT NULL DEFAULT 0,
  envios_buenos INTEGER NOT NULL DEFAULT 0,
  f_sin_red INTEGER NOT NULL DEFAULT 0,
  f_tiempo INTEGER NOT NULL DEFAULT 0,
  f_5xx INTEGER NOT NULL DEFAULT 0,
  f_429 INTEGER NOT NULL DEFAULT 0,
  f_4xx INTEGER NOT NULL DEFAULT 0,
  -- 30 dic 2026: lectura vieja, respuesta sin acuse válido y sesión ilegible. También en COLUMNAS.
  f_vieja INTEGER NOT NULL DEFAULT 0,
  f_acuse INTEGER NOT NULL DEFAULT 0,
  f_sesion INTEGER NOT NULL DEFAULT 0,
  cortes INTEGER NOT NULL DEFAULT 0,
  -- La exención de batería y la batería «Restringida» al conectarse (c_) y al desconectarse (d_). Con
  -- las de cada corte (v_exenta, v_restringida) se ve si las perdió DESPUÉS de conectarse.
  c_exenta INTEGER,
  c_restringida INTEGER,
  d_exenta INTEGER,
  d_restringida INTEGER,
  marca TEXT,
  modelo TEXT,
  android TEXT,
  version TEXT,
  recibido_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, id)
);
CREATE INDEX IF NOT EXISTS conexion_sesiones_recibido ON conexion_sesiones(usuario_id, recibido_en);

-- «No puedo confirmar mi ubicación»: el repartidor lo pide con motivo y soporte lo autoriza
-- (queda quién y cuándo). Solo entonces se puede entregar sin la comprobación del GPS.
CREATE TABLE IF NOT EXISTS excepciones_ubicacion (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  motivo TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  autorizado_en TEXT,
  autorizado_por TEXT
);

-- Oferta abierta con bono: cuando tres repartidores rechazaron (o dejaron vencer) un pedido, se
-- ofrece a todos a la vez con un bono que paga Tumbite. Se acredita al entregar.
CREATE TABLE IF NOT EXISTS bonos_pedido (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  centavos INTEGER NOT NULL,
  motivo TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- «Cocina ocupada»: minutos extra que el restaurante suma al tiempo sugerido de los pedidos nuevos.
CREATE TABLE IF NOT EXISTS cocina_ocupada (
  restaurante_id TEXT PRIMARY KEY REFERENCES restaurantes(id),
  extra_min INTEGER NOT NULL DEFAULT 0,
  desde TEXT NOT NULL DEFAULT (datetime('now'))
);

-- SMS de respaldo (Twilio): el push no garantiza sonido. Queda cada envío con su resultado.
CREATE TABLE IF NOT EXISTS sms_enviados (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  pedido_id TEXT REFERENCES pedidos(id),
  tipo TEXT NOT NULL,
  estado TEXT NOT NULL,
  -- C-SMS-VENEZUELA: por qué proveedor salió y su número de solicitud (también en COLUMNAS).
  proveedor TEXT,
  referencia TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-WHATSAPP-ENTREGA: lo que dijo Meta de la entrega (sent, delivered, read, failed), su error y cuándo (COLUMNAS).
  entrega TEXT,
  entrega_error TEXT,
  entrega_en TEXT,
  -- C-HISTORIAL-COMUNICACIONES (2 dic 2026): el texto que salió, con los códigos y enlaces de acceso
  -- tapados (COLUMNAS). Va en la MISMA fila del envío: ninguna escritura de más.
  texto TEXT,
  -- C-GASTOS-ENVIOS (2 dic 2026): los primeros cuatro dígitos del número de destino (código de país y,
  -- en el +1, el de área), para saber la tarifa por país. Nunca el número entero (COLUMNAS).
  prefijo_destino TEXT
);
-- C-WHATSAPP-ENTREGA: el aviso de Meta busca el mensaje por su referencia.
CREATE INDEX IF NOT EXISTS sms_enviados_referencia ON sms_enviados(referencia);
-- C-SMS-GASTO (22 nov 2026): el gasto del día, el tope de Venezuela y el de pánico cuentan las últimas 24 h;
-- sin este índice cada cuenta recorría la tabla entera.
CREATE INDEX IF NOT EXISTS sms_enviados_dia ON sms_enviados(creado_en);

-- C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard: «para uno saber qué se le envió o qué se conversó
-- con ese usuario»). Lo que sale por un canal que no dejaba rastro por persona (hoy, el correo). Los
-- avisos al celular, los SMS, el WhatsApp, Camila, los tickets y el chat se leen de sus propias tablas.
-- UNA escritura por envío: sin índice aparte (la llave ya ordena por persona y fecha) y nada al mirar.
CREATE TABLE IF NOT EXISTS comunicaciones (
  usuario_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  id TEXT NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('correo', 'sms', 'whatsapp', 'push')),
  direccion TEXT NOT NULL DEFAULT 'enviado' CHECK (direccion IN ('enviado', 'recibido')),
  asunto TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'enviado',
  autor TEXT NOT NULL DEFAULT 'sistema' CHECK (autor IN ('sistema', 'camila', 'soporte')),
  autor_id TEXT,
  PRIMARY KEY (usuario_id, creado_en, id)
) WITHOUT ROWID;

-- Llamadas con número oculto entre repartidor y cliente (Twilio puentea con el número de Tumbite).
CREATE TABLE IF NOT EXISTS llamadas (
  id TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  de_usuario TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Avisos por tiempo al cliente (llega en 5, sal a recibir): uno por pedido y tipo. Tabla aparte de
-- hitos_pedido porque esa tiene lista cerrada de valores y ya existe en producción.
CREATE TABLE IF NOT EXISTS avisos_pedido (
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  aviso TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pedido_id, aviso)
);

-- Conciliación diaria del dinero (como piden los estudios): por día, lo que se vendió, se cobró,
-- se devolvió y se abonó a restaurantes y repartidores; «cuadra» = 1 si todo coincide.
CREATE TABLE IF NOT EXISTS conciliaciones (
  dia TEXT PRIMARY KEY,
  pedidos INTEGER NOT NULL,
  vendido INTEGER NOT NULL,
  capturado INTEGER NOT NULL,
  devuelto INTEGER NOT NULL,
  abonado INTEGER NOT NULL,
  retirado INTEGER NOT NULL,
  cuadra INTEGER NOT NULL,
  detalle TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Abonos (payouts) de Stripe que fallaron: se avisa al dueño del dinero y al equipo.
CREATE TABLE IF NOT EXISTS abonos_fallidos (
  id TEXT PRIMARY KEY,
  usuario_id TEXT REFERENCES usuarios(id),
  stripe_cuenta TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Cuándo lo dio por resuelto un administrador desde el panel (superadmin → Dinero).
  resuelto_en TEXT
);

-- Antecedentes con proveedor (Checkr): el repartidor recibe una invitación de Checkr, llena sus
-- datos allá (nunca aquí) y el resultado llega por aviso firmado.
CREATE TABLE IF NOT EXISTS antecedentes_checkr (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  candidato_id TEXT NOT NULL,
  invitacion_id TEXT NOT NULL DEFAULT '',
  invitacion_url TEXT NOT NULL DEFAULT '',
  reporte_id TEXT NOT NULL DEFAULT '',
  resultado TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'invitado',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cuentas de los revisores de las tiendas (Apple y Google): las crea el superadmin con un botón
-- (27 oct 2026). Al repartidor revisor no se le exige la distancia al recoger ni al entregar.
CREATE TABLE IF NOT EXISTS revisores (
  correo TEXT PRIMARY KEY COLLATE NOCASE,
  rol TEXT NOT NULL CHECK (rol IN ('cliente', 'repartidor', 'restaurante')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Selfie de control (identidad continua): al conectarse, a algunos repartidores se les pide una
-- foto de la cara al azar y el equipo la compara con la del registro.
CREATE TABLE IF NOT EXISTS selfies_control (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  clave TEXT NOT NULL DEFAULT '',
  pedida_en TEXT NOT NULL DEFAULT (datetime('now')),
  tomada_en TEXT,
  revisada_en TEXT,
  resultado TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS selfies_control_usuario ON selfies_control(usuario_id, pedida_en);

-- Recogida en el local (pickup): sin repartidor; el cliente pasa a buscarlo y el restaurante marca
-- la entrega. La comisión es menor (5 %).
CREATE TABLE IF NOT EXISTS recogidas (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Propina agregada después de la entrega (cobro aparte con la tarjeta guardada).
CREATE TABLE IF NOT EXISTS propinas_extra (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  centavos INTEGER NOT NULL,
  stripe_pago TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Pedidos agrupados: dos pedidos del mismo restaurante que lleva el mismo repartidor en un viaje.
CREATE TABLE IF NOT EXISTS grupos_pedido (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  grupo_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS grupos_pedido_grupo ON grupos_pedido(grupo_id);

-- ===================== Fase 0 · Retiros sin doble pago (15 oct 2026) =====================
-- Cada retiro es una fila con su estado. Pedir el retiro es UNA sentencia: crea la fila solo si
-- hay saldo y un disparador descuenta el saldo en ese mismo instante. Stripe se llama DESPUÉS,
-- siempre con la misma clave (retiro:<id>), que es también su transfer_group. Un resultado
-- incierto (red caída, 5xx, 429…) NUNCA devuelve el saldo: se verifica en Stripe y se reintenta.
-- Solo un rechazo comprobado de Stripe lo devuelve, una sola vez. Candado C-RETIROS-SEGUROS.
CREATE TABLE IF NOT EXISTS retiros (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  stripe_cuenta TEXT NOT NULL,
  monto_centavos INTEGER NOT NULL CHECK (monto_centavos >= 100),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN
    ('pendiente', 'enviando', 'confirmado', 'reintentar', 'fallido', 'revision')),
  intentos INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  proximo_intento_en TEXT NOT NULL DEFAULT (datetime('now')),
  enviando_desde TEXT,
  stripe_transferencia TEXT,
  ultimo_error TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (estado != 'confirmado' OR stripe_transferencia IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS retiros_usuario ON retiros(usuario_id, creado_en);
-- retiros_por_procesar: retirado el 26 nov 2026 (C-INDICES-SIN-USO; ninguna consulta lo usa, ver apps/servidor/src/indicesRetirados.ts).
CREATE UNIQUE INDEX IF NOT EXISTS retiros_transferencia ON retiros(stripe_transferencia) WHERE stripe_transferencia IS NOT NULL;
-- La devolución de un retiro rechazado existe UNA sola vez en el libro.
CREATE UNIQUE INDEX IF NOT EXISTS movimientos_retiro_revertido ON movimientos(referencia) WHERE referencia LIKE 'retiro-revertido:%';

-- Pedir el retiro descuenta el saldo en la misma sentencia (el libro de siempre: movimientos).
CREATE TRIGGER IF NOT EXISTS retiros_descuenta_saldo
AFTER INSERT ON retiros
BEGIN
  INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
  VALUES ('mov-retiro-' || NEW.id, NEW.usuario_id, -NEW.monto_centavos, 'retiro', 'retiro:' || NEW.id);
END;

-- Solo un rechazo comprobado devuelve el saldo, una vez (índice único de arriba).
CREATE TRIGGER IF NOT EXISTS retiros_fallido_devuelve
AFTER UPDATE OF estado ON retiros
WHEN NEW.estado = 'fallido' AND OLD.estado <> 'fallido'
BEGIN
  INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
  VALUES ('mov-revertido-' || NEW.id, NEW.usuario_id, NEW.monto_centavos, 'ajuste', 'retiro-revertido:' || NEW.id);
END;

-- Estados permitidos. Un retiro confirmado no vuelve atrás; uno fallido solo pasa a revisión
-- (si Stripe avisa que sí transfirió, el equipo lo revisa).
CREATE TRIGGER IF NOT EXISTS retiros_transicion_valida
BEFORE UPDATE OF estado ON retiros
WHEN NEW.estado <> OLD.estado AND NOT (
     (OLD.estado = 'pendiente'  AND NEW.estado IN ('enviando', 'revision'))
  OR (OLD.estado = 'enviando'   AND NEW.estado IN ('confirmado', 'reintentar', 'fallido', 'revision'))
  OR (OLD.estado = 'reintentar' AND NEW.estado IN ('enviando', 'confirmado', 'revision'))
  OR (OLD.estado = 'revision'   AND NEW.estado IN ('confirmado', 'fallido'))
  OR (OLD.estado = 'fallido'    AND NEW.estado = 'revision'))
BEGIN
  SELECT RAISE(ABORT, 'retiro_transicion_no_permitida');
END;

-- =====================================================================================
-- FASE 1 · MULTISERVICIO (15 oct 2026, rama multiservicio-fase-1). Diseño: docs/ARQUITECTURA-
-- MULTISERVICIO-V1.md §8 y V1.1 punto 1. Solo tablas NUEVAS: Comida no lee ninguna todavía.
-- Moto y Carro existen en el catálogo pero NO se pueden encender: el código solo declara Comida
-- como implementada (servicios_implementados) y los disparadores lo exigen.
-- =====================================================================================

CREATE TABLE IF NOT EXISTS servicios (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 2 AND 32 AND id = lower(id)),
  tipo_operacion TEXT NOT NULL CHECK (tipo_operacion IN
    ('pedido_comercio', 'viaje_pasajero', 'envio_paquete', 'compra_encargo', 'enlace')),
  nombre_es TEXT NOT NULL,
  nombre_en TEXT NOT NULL,
  descripcion_es TEXT NOT NULL DEFAULT '',
  descripcion_en TEXT NOT NULL DEFAULT '',
  icono TEXT NOT NULL,
  orden INTEGER NOT NULL DEFAULT 100,
  estado TEXT NOT NULL DEFAULT 'proximamente'
    CHECK (estado IN ('disponible', 'proximamente', 'suspendido', 'oculto')),
  transporta_personas INTEGER NOT NULL DEFAULT 0 CHECK (transporta_personas IN (0, 1)),
  version_min_cliente TEXT NOT NULL DEFAULT '0.0.0',
  version_min_driver TEXT NOT NULL DEFAULT '0.0.0',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT REFERENCES usuarios(id)
);

-- Lo que el CÓDIGO desplegado sabe atender. Lo escribe el servidor al arrancar (esquema.ts,
-- SERVICIOS_IMPLEMENTADOS); ninguna ruta del panel lo toca.
CREATE TABLE IF NOT EXISTS servicios_implementados (
  servicio_id TEXT PRIMARY KEY REFERENCES servicios(id),
  contrato INTEGER NOT NULL CHECK (contrato >= 1),
  desplegado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS servicios_zona (
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  estado TEXT NOT NULL DEFAULT 'proximamente'
    CHECK (estado IN ('disponible', 'proximamente', 'suspendido', 'no_disponible')),
  activo_desde TEXT,
  activo_hasta TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT REFERENCES usuarios(id),
  PRIMARY KEY (servicio_id, zona_id),
  CHECK (activo_hasta IS NULL OR activo_desde IS NULL OR activo_hasta > activo_desde)
);
CREATE INDEX IF NOT EXISTS servicios_zona_zona ON servicios_zona(zona_id, estado);

-- C-METODOS-PAGO-POR-ZONA: una ciudad puede apagar una forma de pago de su país para los viajes (por
-- ejemplo, la tarjeta). Solo se guardan los cambios; sin filas, la ciudad cobra como su país.
CREATE TABLE IF NOT EXISTS metodos_pago_zona (
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  metodo TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT REFERENCES usuarios(id),
  PRIMARY KEY (zona_id, metodo)
);

CREATE TABLE IF NOT EXISTS requisitos_def (
  requisito TEXT PRIMARY KEY,
  nivel TEXT NOT NULL CHECK (nivel IN ('conductor', 'vehiculo')),
  verifica TEXT NOT NULL CHECK (verifica IN ('kyc', 'antecedentes', 'documento', 'edad', 'revision_manual')),
  doc_tipo TEXT,
  vigencia_max_dias INTEGER CHECK (vigencia_max_dias IS NULL OR vigencia_max_dias > 0),
  CHECK (verifica != 'documento' OR doc_tipo IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS servicio_requisitos (
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  requisito TEXT NOT NULL REFERENCES requisitos_def(requisito),
  obligatorio INTEGER NOT NULL DEFAULT 1 CHECK (obligatorio IN (0, 1)),
  PRIMARY KEY (servicio_id, requisito)
);

-- G4 (2 nov 2026), como DoorDash: lo que se pide según el vehículo con que se reparte. En carro o moto,
-- licencia y seguro; a pie o en bici, nada más. Solo aplica si la persona registró y activó ese vehículo.
CREATE TABLE IF NOT EXISTS servicio_vehiculo_requisitos (
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  vehiculo_tipo TEXT NOT NULL CHECK (vehiculo_tipo IN ('carro', 'moto', 'scooter', 'bicicleta', 'a_pie')),
  requisito TEXT NOT NULL REFERENCES requisitos_def(requisito),
  PRIMARY KEY (servicio_id, vehiculo_tipo, requisito)
);

-- C-DESPACHO-CATALOGO (NXT-6, 3 nov 2026): interruptor por zona para que el reparto de Comida lea
-- el catálogo de habilitaciones. Nace APAGADO (sin fila = apagado).
CREATE TABLE IF NOT EXISTS despacho_catalogo_zonas (
  zona_id TEXT PRIMARY KEY REFERENCES zonas(id),
  activo INTEGER NOT NULL DEFAULT 0 CHECK (activo IN (0, 1)),
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS servicio_vehiculos (
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  vehiculo_tipo TEXT NOT NULL CHECK (vehiculo_tipo IN ('carro', 'moto', 'scooter', 'bicicleta', 'a_pie')),
  anio_minimo INTEGER,
  PRIMARY KEY (servicio_id, vehiculo_tipo)
);

-- Un servicio (o su zona) solo pasa a «disponible» si el código lo declara implementado.
CREATE TRIGGER IF NOT EXISTS servicios_exige_implementado
BEFORE UPDATE OF estado ON servicios
WHEN NEW.estado = 'disponible'
  AND NOT EXISTS (SELECT 1 FROM servicios_implementados WHERE servicio_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'servicio_no_implementado');
END;
CREATE TRIGGER IF NOT EXISTS servicios_exige_implementado_alta
BEFORE INSERT ON servicios
WHEN NEW.estado = 'disponible'
  AND NOT EXISTS (SELECT 1 FROM servicios_implementados WHERE servicio_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'servicio_no_implementado');
END;
CREATE TRIGGER IF NOT EXISTS servicios_zona_exige_implementado
BEFORE UPDATE OF estado ON servicios_zona
WHEN NEW.estado = 'disponible'
  AND NOT EXISTS (SELECT 1 FROM servicios_implementados WHERE servicio_id = NEW.servicio_id)
BEGIN
  SELECT RAISE(ABORT, 'servicio_no_implementado');
END;
CREATE TRIGGER IF NOT EXISTS servicios_zona_exige_implementado_alta
BEFORE INSERT ON servicios_zona
WHEN NEW.estado = 'disponible'
  AND NOT EXISTS (SELECT 1 FROM servicios_implementados WHERE servicio_id = NEW.servicio_id)
BEGIN
  SELECT RAISE(ABORT, 'servicio_no_implementado');
END;
-- Un servicio que lleva personas no se enciende sin su piso mínimo de requisitos (V1.1).
CREATE TRIGGER IF NOT EXISTS servicios_zona_piso_pasajeros
BEFORE UPDATE OF estado ON servicios_zona
WHEN NEW.estado = 'disponible'
  AND (SELECT transporta_personas FROM servicios WHERE id = NEW.servicio_id) = 1
  AND (SELECT COUNT(*) FROM servicio_requisitos
        WHERE servicio_id = NEW.servicio_id AND obligatorio = 1
          AND requisito IN ('identidad', 'antecedentes_pasajeros', 'historial_manejo', 'seguro_pasajeros')) < 4
BEGIN
  SELECT RAISE(ABORT, 'servicio_pasajeros_sin_requisitos_minimos');
END;

-- ----- Catálogo inicial (INSERT OR IGNORE: lo que el admin cambie después no se pisa) -----
INSERT OR IGNORE INTO requisitos_def (requisito, nivel, verifica, doc_tipo, vigencia_max_dias) VALUES
  ('identidad',              'conductor', 'kyc',             NULL,               365),
  ('antecedentes',           'conductor', 'antecedentes',    NULL,               365),
  ('antecedentes_pasajeros', 'conductor', 'antecedentes',    NULL,               365),
  ('historial_manejo',       'conductor', 'antecedentes',    NULL,               365),
  ('licencia',               'conductor', 'documento',       'licencia',         NULL),
  ('licencia_moto',          'conductor', 'documento',       'licencia_moto',    NULL),
  ('edad_minima_21',         'conductor', 'edad',            NULL,               NULL),
  ('capacitacion',           'conductor', 'revision_manual', NULL,               NULL),
  ('seguro_vehiculo',        'vehiculo',  'documento',       'seguro',           NULL),
  ('seguro_pasajeros',       'vehiculo',  'documento',       'seguro_pasajeros', NULL),
  ('inspeccion_vehiculo',    'vehiculo',  'documento',       'inspeccion',       365),
  ('casco_pasajero',         'vehiculo',  'revision_manual', NULL,               NULL);

-- Comida nace «próximamente» en la tabla y el servidor la pasa a «disponible» al arrancar, después
-- de declararla implementada (los disparadores de arriba no dejan hacerlo al revés).
INSERT OR IGNORE INTO servicios (id, tipo_operacion, nombre_es, nombre_en, descripcion_es, descripcion_en, icono, orden, estado, transporta_personas) VALUES
  ('comida',   'pedido_comercio', 'Comida',   'Food',     'Pide a tus restaurantes favoritos.',           'Order from your favorite restaurants.',     'servicio-comida',   10, 'proximamente', 0),
  ('moto',     'viaje_pasajero',  'Moto',     'Moto',     'Viajes rápidos en moto.',                       'Quick rides by motorcycle.',                'servicio-moto',     20, 'proximamente', 1),
  ('carro',    'viaje_pasajero',  'Carro',    'Car',      'Viajes en carro a donde necesites.',           'Car rides wherever you need to go.',        'servicio-carro',    30, 'proximamente', 1),
  ('mercado',  'compra_encargo',  'Mercado',  'Grocery',  'El mercado de la semana, sin salir de casa.',  'Your weekly groceries, without leaving home.', 'servicio-mercado', 40, 'proximamente', 0),
  ('envios',   'envio_paquete',   'Envíos',   'Delivery', 'Envía paquetes por la ciudad.',                'Send packages across town.',                'servicio-envios',   50, 'proximamente', 0),
  ('carga',    'envio_paquete',   'Carga y mudanzas', 'Cargo & moving', 'Pick-up, van o camión, con ayudantes si los necesitas.', 'Pickup, van or truck, with helpers if you need them.', 'servicio-carga', 55, 'proximamente', 0),
  -- C-MOTOCARGA (13 dic 2026, Richard): la moto de tres ruedas con cajón, para lo que no cabe en una moto.
  ('motocarga', 'envio_paquete',  'Motocarga', 'Cargo trike', 'Para lo que no cabe en una moto.', 'For what won’t fit on a motorbike.', 'servicio-motocarga', 52, 'proximamente', 0),
  -- C-MOTOCARRO (13 dic 2026, Richard): la de tres ruedas cerrada, con techo: pasajeros y carga.
  ('motocarro', 'viaje_pasajero', 'Motocarro', 'Covered trike', 'Viaja bajo techo, caben varios.', 'Ride under a roof, room for several.', 'servicio-motocarro', 25, 'proximamente', 1),
  ('farmacia', 'compra_encargo',  'Farmacia', 'Pharmacy', 'Productos de farmacia de venta libre.',        'Over-the-counter pharmacy products.',       'servicio-farmacia', 60, 'proximamente', 0),
  ('licores',  'compra_encargo',  'Licores',  'Liquor',   'Bebidas para mayores de 21 años, con verificación de edad.', 'Drinks for ages 21+, with age verification.', 'servicio-licores', 70, 'proximamente', 0),
  ('agua',     'compra_encargo',  'Agua en botellón', 'Bottled water', 'Recarga tus botellones: los buscamos vacíos y te los traemos llenos.', 'Water jugs delivered to your door, full.', 'servicio-agua', 75, 'proximamente', 0),
  -- C-AMBULANCIA (17 dic 2026, Richard): directorio de ambulancias privadas de la zona (llamar al dueño).
  ('ambulancia', 'enlace',         'Ambulancia', 'Ambulance', 'Ambulancias privadas de tu zona: llama al dueño y acuerden el precio.', 'Private ambulances in your area: call the owner and agree on the price.', 'servicio-ambulancia', 58, 'proximamente', 0),
  ('mas',      'enlace',          'Más',      'More',     'Todo lo que viene en Divoox.',                 'Everything coming to Divoox.',             'servicio-mas',      80, 'proximamente', 0);

-- C-MARCA-PUBLICA (30 oct 2026): la marca pública es Divoox. Las bases que ya tenían el texto viejo se
-- corrigen aquí (idempotente: solo toca la fila que todavía diga «Tumbite»).
UPDATE servicios SET descripcion_es = 'Todo lo que viene en Divoox.', descripcion_en = 'Everything coming to Divoox.'
  WHERE id = 'mas' AND (descripcion_es LIKE '%Tumbite%' OR descripcion_en LIKE '%Tumbite%');

INSERT OR IGNORE INTO servicios_zona (servicio_id, zona_id, estado)
  SELECT s.id, z.id, 'proximamente' FROM servicios s CROSS JOIN zonas z;

INSERT OR IGNORE INTO servicio_vehiculos (servicio_id, vehiculo_tipo) VALUES
  ('comida', 'carro'), ('comida', 'moto'), ('comida', 'scooter'), ('comida', 'bicicleta'), ('comida', 'a_pie'),
  ('moto', 'moto'),
  ('carro', 'carro'),
  ('mercado', 'carro'), ('mercado', 'moto'), ('mercado', 'scooter'), ('mercado', 'bicicleta'),
  ('envios', 'carro'), ('envios', 'moto'), ('envios', 'scooter'), ('envios', 'bicicleta'),
  ('carga', 'carro'),
  -- C-MOTOCARGA: la motocarga se guarda como moto (con la marca en `carroceria`).
  ('motocarga', 'moto'),
  -- C-MOTOCARRO: el motocarro se guarda como moto (con la marca en `carroceria`).
  ('motocarro', 'moto'),
  -- C-AMBULANCIA: la ambulancia se guarda como carro (con la marca en `carroceria`); nunca es el vehículo activo.
  ('ambulancia', 'carro'),
  ('farmacia', 'carro'), ('farmacia', 'moto'), ('farmacia', 'scooter'), ('farmacia', 'bicicleta'),
  ('licores', 'carro'), ('licores', 'moto'), ('licores', 'scooter'), ('licores', 'bicicleta'),
  -- C-AGUA-RECARGA: un botellón de 19 L pesa unos 20 kg; solo en moto (hasta cuatro) o en carro.
  ('agua', 'carro'), ('agua', 'moto');

-- Comida: la identidad es informativa (obligatoria = 0) para no cambiar quién reparte hoy.
INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES
  ('comida', 'identidad', 0),
  ('moto', 'identidad', 1), ('moto', 'antecedentes_pasajeros', 1), ('moto', 'historial_manejo', 1),
  ('moto', 'licencia_moto', 1), ('moto', 'edad_minima_21', 1), ('moto', 'seguro_pasajeros', 1),
  ('moto', 'casco_pasajero', 1),
  ('carro', 'identidad', 1), ('carro', 'antecedentes_pasajeros', 1), ('carro', 'historial_manejo', 1),
  ('carro', 'licencia', 1), ('carro', 'edad_minima_21', 1), ('carro', 'seguro_pasajeros', 1),
  ('carro', 'inspeccion_vehiculo', 1),
  ('mercado', 'identidad', 1), ('mercado', 'antecedentes', 1),
  ('envios', 'identidad', 1), ('envios', 'antecedentes', 1),
  ('carga', 'identidad', 1), ('carga', 'antecedentes', 1),
  ('motocarga', 'identidad', 1), ('motocarga', 'antecedentes', 1),
  -- C-MOTOCARRO: lleva pasajeros: los papeles de la moto de pasajeros (el piso V1.1 de pasajeros),
  -- sin el casco del pasajero (va cerrado, bajo techo).
  ('motocarro', 'identidad', 1), ('motocarro', 'antecedentes_pasajeros', 1),
  ('motocarro', 'historial_manejo', 1), ('motocarro', 'licencia_moto', 1),
  ('motocarro', 'edad_minima_21', 1), ('motocarro', 'seguro_pasajeros', 1),
  ('farmacia', 'identidad', 1), ('farmacia', 'antecedentes', 1),
  ('agua', 'identidad', 1), ('agua', 'antecedentes', 1);

INSERT OR IGNORE INTO servicio_vehiculo_requisitos (servicio_id, vehiculo_tipo, requisito) VALUES
  ('comida', 'carro', 'licencia'), ('comida', 'carro', 'seguro_vehiculo'),
  ('comida', 'moto', 'licencia_moto'), ('comida', 'moto', 'seguro_vehiculo'),
  ('mercado', 'carro', 'licencia'), ('mercado', 'carro', 'seguro_vehiculo'),
  ('mercado', 'moto', 'licencia_moto'), ('mercado', 'moto', 'seguro_vehiculo'),
  ('farmacia', 'carro', 'licencia'), ('farmacia', 'carro', 'seguro_vehiculo'),
  ('farmacia', 'moto', 'licencia_moto'), ('farmacia', 'moto', 'seguro_vehiculo'),
  ('licores', 'carro', 'licencia'), ('licores', 'carro', 'seguro_vehiculo'),
  ('licores', 'moto', 'licencia_moto'), ('licores', 'moto', 'seguro_vehiculo'),
  ('agua', 'carro', 'licencia'), ('agua', 'carro', 'seguro_vehiculo'),
  ('agua', 'moto', 'licencia_moto'), ('agua', 'moto', 'seguro_vehiculo'),
  ('envios', 'carro', 'licencia'), ('envios', 'carro', 'seguro_vehiculo'),
  ('carga', 'carro', 'licencia'), ('carga', 'carro', 'seguro_vehiculo'),
  ('envios', 'moto', 'licencia_moto'), ('envios', 'moto', 'seguro_vehiculo'),
  -- C-MOTOCARGA: los papeles de una moto.
  ('motocarga', 'moto', 'licencia_moto'), ('motocarga', 'moto', 'seguro_vehiculo');

-- Una ciudad nueva nace con todo el catálogo «próximamente» y con Comida abierta si la ciudad
-- está activa (como funciona Comida hoy). Prender una ciudad abre Comida, salvo que una persona
-- del equipo ya haya decidido otra cosa para esa ciudad (actualizado_por con valor).
CREATE TRIGGER IF NOT EXISTS zonas_catalogo_alta
AFTER INSERT ON zonas
BEGIN
  INSERT OR IGNORE INTO servicios_zona (servicio_id, zona_id, estado)
  SELECT s.id, NEW.id,
         CASE WHEN s.id = 'comida' AND NEW.activa = 1
                   AND EXISTS (SELECT 1 FROM servicios_implementados i WHERE i.servicio_id = 'comida')
              THEN 'disponible' ELSE 'proximamente' END
    FROM servicios s;
END;
CREATE TRIGGER IF NOT EXISTS zonas_catalogo_activa
AFTER UPDATE OF activa ON zonas
WHEN NEW.activa = 1 AND OLD.activa != 1
BEGIN
  INSERT OR IGNORE INTO servicios_zona (servicio_id, zona_id, estado)
  SELECT s.id, NEW.id, 'proximamente' FROM servicios s;
  UPDATE servicios_zona SET estado = 'disponible', actualizado_en = datetime('now')
   WHERE servicio_id = 'comida' AND zona_id = NEW.id AND estado = 'proximamente' AND actualizado_por IS NULL
     AND EXISTS (SELECT 1 FROM servicios_implementados i WHERE i.servicio_id = 'comida');
END;

-- ----- Vehículos -----
CREATE TABLE IF NOT EXISTS vehiculos (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('carro', 'moto', 'scooter', 'bicicleta', 'a_pie')),
  marca TEXT NOT NULL DEFAULT '',
  modelo TEXT NOT NULL DEFAULT '',
  anio INTEGER CHECK (anio IS NULL OR anio BETWEEN 1980 AND 2100),
  color TEXT NOT NULL DEFAULT '',
  placa TEXT NOT NULL DEFAULT '',
  placa_estado TEXT NOT NULL DEFAULT '',
  plazas INTEGER CHECK (plazas IS NULL OR plazas BETWEEN 1 AND 8),
  estado TEXT NOT NULL DEFAULT 'registrado' CHECK (estado IN
    ('registrado', 'en_revision', 'aprobado', 'rechazado', 'suspendido', 'vencido', 'retirado')),
  motivo TEXT NOT NULL DEFAULT '',
  aprobado_en TEXT,
  aprobado_por TEXT REFERENCES usuarios(id),
  origen TEXT NOT NULL DEFAULT 'app' CHECK (origen IN ('app', 'migracion')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CARRO-CATEGORIAS (14 nov 2026): la categoría del carro (estandar, comfort o premium) y si su
  -- conductor también recibe los viajes de las categorías de abajo.
  categoria TEXT NOT NULL DEFAULT 'estandar',
  acepta_menores INTEGER NOT NULL DEFAULT 1,
  CHECK (estado != 'aprobado' OR tipo IN ('bicicleta', 'a_pie') OR placa != '')
);
CREATE INDEX IF NOT EXISTS vehiculos_conductor ON vehiculos(conductor_id, estado);
CREATE INDEX IF NOT EXISTS vehiculos_revision ON vehiculos(estado, actualizado_en);
CREATE UNIQUE INDEX IF NOT EXISTS vehiculos_placa_unica
  ON vehiculos(placa_estado, upper(placa))
  WHERE placa != '' AND estado NOT IN ('rechazado', 'retirado');

CREATE TABLE IF NOT EXISTS vehiculo_documentos (
  id TEXT PRIMARY KEY,
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  tipo TEXT NOT NULL CHECK (tipo IN
    ('registro', 'seguro', 'seguro_pasajeros', 'inspeccion', 'foto_frente', 'foto_lado', 'foto_placa', 'foto_interior', 'foto_equipo_frio', 'permiso_sanitario')),
  clave TEXT NOT NULL,
  vence_en TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'vencido', 'reemplazado')),
  motivo TEXT NOT NULL DEFAULT '',
  -- C-PLACA-CRUZADA (5 dic 2026): lo que la IA lee en la foto de la placa y en el registro del vehículo.
  placa_leida TEXT NOT NULL DEFAULT '',
  placa_clase TEXT NOT NULL DEFAULT '',
  placa_confianza INTEGER,
  -- C-FOTO-ES-VEHICULO (7 dic 2026): lo que la IA ve en el frente, el lado y el interior (moto, carro,
  -- interior, pantalla, otra_cosa…) y qué tan segura está. '' = no se miró.
  ia_que TEXT NOT NULL DEFAULT '',
  ia_confianza INTEGER,
  revisado_por TEXT REFERENCES usuarios(id),
  revisado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS vehiculo_documentos_vehiculo ON vehiculo_documentos(vehiculo_id, tipo, estado);
-- C-POR-REVISAR-UNA-COLA: los documentos del vehículo por revisar (la cola, el número del menú y el timbre) por estado y fecha.
CREATE INDEX IF NOT EXISTS vehiculo_documentos_revision ON vehiculo_documentos(estado, creado_en);
-- C-FOTO-ES-VEHICULO (7 dic 2026): cuántas veces la IA no dejó entrar una foto del vehículo porque
-- con seguridad no lo mostraba (una captura de la tienda, otra cosa). A la tercera entra igual, en rojo.
CREATE TABLE IF NOT EXISTS vehiculo_fotos_frenadas (
  vehiculo_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  veces INTEGER NOT NULL DEFAULT 0,
  ultima_que TEXT NOT NULL DEFAULT '',
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (vehiculo_id, tipo)
);
-- vehiculo_documentos_vence: retirado el 26 nov 2026 (C-INDICES-SIN-USO; ninguna consulta lo usa, ver apps/servidor/src/indicesRetirados.ts).
-- Un documento nuevo del mismo tipo reemplaza al anterior (queda el historial, no se borra).
CREATE TRIGGER IF NOT EXISTS vehiculo_documentos_reemplaza
AFTER INSERT ON vehiculo_documentos
BEGIN
  UPDATE vehiculo_documentos SET estado = 'reemplazado'
   WHERE vehiculo_id = NEW.vehiculo_id AND tipo = NEW.tipo AND id != NEW.id
     AND estado IN ('pendiente', 'aprobado', 'rechazado');
END;

CREATE TABLE IF NOT EXISTS vehiculo_revisiones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  estado_anterior TEXT NOT NULL,
  estado_nuevo TEXT NOT NULL,
  actor_id TEXT REFERENCES usuarios(id),
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS vehiculo_revisiones_vehiculo ON vehiculo_revisiones(vehiculo_id, id);

-- Cada cambio de estado de un vehículo queda en su historial, en la misma sentencia.
CREATE TRIGGER IF NOT EXISTS vehiculos_historial
AFTER UPDATE OF estado ON vehiculos
WHEN NEW.estado != OLD.estado
BEGIN
  INSERT INTO vehiculo_revisiones (vehiculo_id, estado_anterior, estado_nuevo, actor_id, motivo)
  VALUES (NEW.id, OLD.estado, NEW.estado, NEW.aprobado_por, NEW.motivo);
END;
-- Transiciones permitidas de un vehículo.
CREATE TRIGGER IF NOT EXISTS vehiculos_transicion_valida
BEFORE UPDATE OF estado ON vehiculos
WHEN NEW.estado != OLD.estado AND NOT (
     (OLD.estado = 'registrado'  AND NEW.estado IN ('en_revision', 'retirado'))
  OR (OLD.estado = 'en_revision' AND NEW.estado IN ('aprobado', 'rechazado', 'retirado'))
  OR (OLD.estado = 'rechazado'   AND NEW.estado IN ('en_revision', 'retirado'))
  OR (OLD.estado = 'aprobado'    AND NEW.estado IN ('suspendido', 'vencido', 'retirado'))
  OR (OLD.estado = 'suspendido'  AND NEW.estado IN ('aprobado', 'retirado'))
  OR (OLD.estado = 'vencido'     AND NEW.estado IN ('en_revision', 'retirado')))
BEGIN
  SELECT RAISE(ABORT, 'vehiculo_transicion_invalida');
END;
-- C-PLAZO-SIN-TITULO (30 nov 2026): dentro del plazo vigente tampoco frena el registro (se aprueba con
-- el frente y la placa). Un vehículo motorizado no se aprueba sin su registro y su seguro aprobados. C-SEGURO-EN-PLAZO:
-- dentro del plazo de papeles vigente (y si su país no pide el seguro para empezar) basta el registro;
-- al vencer el plazo, sin la póliza aprobada no se conecta (vista conductores_elegibles). Las bases
-- que ya tenían el disparador viejo lo cambian al arrancar (esquemaPlazo.ts, rehacerAprobarVehiculo).
CREATE TRIGGER IF NOT EXISTS vehiculos_aprobar_exige_documentos
BEFORE UPDATE OF estado ON vehiculos
WHEN NEW.estado = 'aprobado' AND OLD.estado = 'en_revision'
  AND NEW.tipo IN ('carro', 'moto', 'scooter')
  AND ((NOT EXISTS (SELECT 1 FROM vehiculo_documentos
                     WHERE vehiculo_id = NEW.id AND estado = 'aprobado' AND tipo = 'registro'
                       AND (vence_en IS NULL OR vence_en > datetime('now')))
        AND NOT EXISTS (SELECT 1 FROM plazo_papeles pr
                         WHERE pr.conductor_id = NEW.conductor_id AND pr.estado = 'en_plazo'
                           AND pr.vence_en > datetime('now')))
       OR (NOT EXISTS (SELECT 1 FROM vehiculo_documentos
                        WHERE vehiculo_id = NEW.id AND estado = 'aprobado' AND tipo = 'seguro'
                          AND (vence_en IS NULL OR vence_en > datetime('now')))
           AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                            WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                              AND pp.vence_en > datetime('now')
                              AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
                                               WHERE x.pais = pp.pais AND x.requisito = 'seguro_vehiculo'
                                                 AND x.regla = 'para_empezar'))
           -- C-SEGURO-NO-FRENA-MOTO: país con plazo que no pide el seguro para empezar: va aparte.
           AND NOT EXISTS (SELECT 1 FROM repartidores rs JOIN zonas zs ON zs.id = rs.zona_id
                            WHERE rs.usuario_id = NEW.conductor_id
                              AND EXISTS (SELECT 1 FROM politica_requisitos y
                                           WHERE y.pais = zs.pais AND y.regla = 'para_empezar')
                              AND NOT EXISTS (SELECT 1 FROM politica_requisitos y
                                               WHERE y.pais = zs.pais AND y.requisito = 'seguro_vehiculo'
                                                 AND y.regla = 'para_empezar'))))
  AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                    JOIN repartidores r ON r.usuario_id = pp.conductor_id
                    JOIN ciudades_piloto cp ON cp.zona_id = r.zona_id
                   WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                     AND pp.vence_en > datetime('now'))
BEGIN
  SELECT RAISE(ABORT, 'vehiculo_sin_documentos_aprobados');
END;

-- ----- Requisitos cumplidos (V1.1 punto 1) -----
-- C-PAPELES-CONDUCTOR (13 nov 2026): papeles del CONDUCTOR (no del vehículo) que pide su país para
-- llevar pasajeros (perfilPasajeros). En Venezuela los aprueba una persona del equipo y cumplen los
-- requisitos de antecedentes e historial de manejo; en EE. UU. eso sigue siendo de Checkr.
CREATE TABLE IF NOT EXISTS conductor_documentos (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('licencia_moto', 'antecedentes_penales', 'licencia_conducir', 'certificado_medico')),
  clave TEXT NOT NULL,
  vence_en TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'reemplazado')),
  motivo TEXT NOT NULL DEFAULT '',
  revisado_por TEXT REFERENCES usuarios(id),
  revisado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS conductor_documentos_conductor ON conductor_documentos(conductor_id, tipo, estado);
CREATE INDEX IF NOT EXISTS conductor_documentos_revision ON conductor_documentos(estado, creado_en);

CREATE TABLE IF NOT EXISTS cumplimientos (
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  vehiculo_id TEXT NOT NULL DEFAULT '',
  requisito TEXT NOT NULL REFERENCES requisitos_def(requisito),
  estado TEXT NOT NULL CHECK (estado IN ('aprobado', 'rechazado', 'pendiente', 'vencido', 'revocado')),
  fuente TEXT NOT NULL CHECK (fuente IN ('kyc', 'checkr', 'documento_conductor', 'documento_vehiculo', 'sistema', 'revision_manual')),
  fuente_id TEXT NOT NULL DEFAULT '',
  vence_en TEXT,
  aprobado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (conductor_id, vehiculo_id, requisito),
  CHECK (estado != 'aprobado' OR fuente IN ('kyc', 'checkr', 'sistema') OR aprobado_por IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS cumplimientos_vence ON cumplimientos(vence_en) WHERE estado = 'aprobado';
-- La identidad solo se aprueba con una verificación REAL (Fase 2, 15 oct 2026): fuente «kyc» y, en
-- la tabla kyc, aprobada por una persona admin, con foto del documento y selfie, y sin vencer.
-- Vale para la migración M5 y para cualquier otro camino: nadie la escribe a mano.
CREATE TRIGGER IF NOT EXISTS cumplimientos_identidad_exige_kyc
BEFORE INSERT ON cumplimientos
WHEN NEW.requisito = 'identidad' AND NEW.estado = 'aprobado' AND (NEW.fuente != 'kyc' OR NOT EXISTS (
  SELECT 1 FROM kyc k JOIN usuarios a ON a.id = k.revisado_por AND a.rol = 'admin'
   WHERE k.usuario_id = NEW.conductor_id AND k.estado = 'aprobado'
     AND k.doc_frente IS NOT NULL AND k.selfie IS NOT NULL AND k.revisado_en IS NOT NULL
     AND (k.proxima_revision IS NULL OR k.proxima_revision >= date('now'))))
BEGIN
  SELECT RAISE(ABORT, 'identidad_sin_verificacion');
END;
CREATE TRIGGER IF NOT EXISTS cumplimientos_identidad_exige_kyc_cambio
BEFORE UPDATE ON cumplimientos
WHEN NEW.requisito = 'identidad' AND NEW.estado = 'aprobado' AND (NEW.fuente != 'kyc' OR NOT EXISTS (
  SELECT 1 FROM kyc k JOIN usuarios a ON a.id = k.revisado_por AND a.rol = 'admin'
   WHERE k.usuario_id = NEW.conductor_id AND k.estado = 'aprobado'
     AND k.doc_frente IS NOT NULL AND k.selfie IS NOT NULL AND k.revisado_en IS NOT NULL
     AND (k.proxima_revision IS NULL OR k.proxima_revision >= date('now'))))
BEGIN
  SELECT RAISE(ABORT, 'identidad_sin_verificacion');
END;

-- ----- Habilitaciones, preferencias y bloqueos -----
CREATE TABLE IF NOT EXISTS habilitaciones (
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN
    ('pendiente', 'aprobada', 'rechazada', 'suspendida', 'vencida')),
  motivo TEXT NOT NULL DEFAULT '',
  aprobado_por TEXT REFERENCES usuarios(id),
  aprobado_en TEXT,
  vence_en TEXT,
  origen TEXT NOT NULL DEFAULT 'app' CHECK (origen IN ('app', 'migracion')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (conductor_id, servicio_id),
  CHECK (estado != 'aprobada' OR aprobado_por IS NOT NULL OR servicio_id = 'comida')
);
CREATE INDEX IF NOT EXISTS habilitaciones_servicio ON habilitaciones(servicio_id, estado);

CREATE TABLE IF NOT EXISTS habilitaciones_historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  estado_anterior TEXT NOT NULL,
  estado_nuevo TEXT NOT NULL,
  actor_id TEXT REFERENCES usuarios(id),
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS habilitaciones_historial_conductor ON habilitaciones_historial(conductor_id, id);

CREATE TRIGGER IF NOT EXISTS habilitaciones_historial_alta
AFTER INSERT ON habilitaciones
BEGIN
  INSERT INTO habilitaciones_historial (conductor_id, servicio_id, estado_anterior, estado_nuevo, actor_id, motivo)
  VALUES (NEW.conductor_id, NEW.servicio_id, '', NEW.estado, NEW.aprobado_por, NEW.motivo);
END;
CREATE TRIGGER IF NOT EXISTS habilitaciones_historial_cambio
AFTER UPDATE OF estado ON habilitaciones
WHEN NEW.estado != OLD.estado
BEGIN
  INSERT INTO habilitaciones_historial (conductor_id, servicio_id, estado_anterior, estado_nuevo, actor_id, motivo)
  VALUES (NEW.conductor_id, NEW.servicio_id, OLD.estado, NEW.estado, NEW.aprobado_por, NEW.motivo);
END;
-- Nadie aprueba una habilitación si a la persona le falta un requisito obligatorio de nivel
-- «conductor» (los del vehículo se comprueban con el vehículo activo al ofrecer y al aceptar).
-- C-PLAZO-PAPELES (19 nov 2026): lo que la política de cada país dice de cada requisito, en una forma
-- que la base puede leer (la vista `conductores_elegibles` y los disparadores de abajo). `exento` = ese
-- país no lo exige nunca; `para_empezar` = se exige aunque el conductor esté dentro de su plazo. La
-- llena el servidor desde la configuración del país (apps/servidor/src/esquemaPlazo.ts); nunca a mano.
CREATE TABLE IF NOT EXISTS politica_requisitos (
  pais TEXT NOT NULL,
  requisito TEXT NOT NULL,
  regla TEXT NOT NULL CHECK (regla IN ('exento', 'para_empezar')),
  PRIMARY KEY (pais, requisito, regla)
);
-- El requisito que el país del conductor declara exento no frena la habilitación (C-PLAZO-PAPELES).
-- Las bases que ya tenían estos dos disparadores los cambian al arrancar (esquemaPlazo.ts).
CREATE TRIGGER IF NOT EXISTS habilitaciones_exigen_requisitos
BEFORE UPDATE OF estado ON habilitaciones
WHEN NEW.estado = 'aprobada' AND EXISTS (
  SELECT 1 FROM servicio_requisitos sr JOIN requisitos_def rd ON rd.requisito = sr.requisito
   WHERE sr.servicio_id = NEW.servicio_id AND sr.obligatorio = 1 AND rd.nivel = 'conductor'
     AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
                       JOIN repartidores r ON r.usuario_id = NEW.conductor_id
                       JOIN zonas z ON z.id = r.zona_id
                      WHERE x.pais = z.pais AND x.requisito = sr.requisito AND x.regla = 'exento')
     AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                      WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                        AND pp.vence_en > datetime('now')
                        AND NOT EXISTS (SELECT 1 FROM politica_requisitos y
                                         WHERE y.pais = pp.pais AND y.requisito = sr.requisito
                                           AND y.regla = 'para_empezar'))
     AND NOT EXISTS (SELECT 1 FROM cumplimientos c
                      WHERE c.conductor_id = NEW.conductor_id AND c.vehiculo_id = ''
                        AND c.requisito = sr.requisito AND c.estado = 'aprobado'
                        AND (c.vence_en IS NULL OR c.vence_en > datetime('now'))))
BEGIN
  SELECT RAISE(ABORT, 'habilitacion_con_requisitos_faltantes');
END;
CREATE TRIGGER IF NOT EXISTS habilitaciones_exigen_requisitos_alta
BEFORE INSERT ON habilitaciones
WHEN NEW.estado = 'aprobada' AND EXISTS (
  SELECT 1 FROM servicio_requisitos sr JOIN requisitos_def rd ON rd.requisito = sr.requisito
   WHERE sr.servicio_id = NEW.servicio_id AND sr.obligatorio = 1 AND rd.nivel = 'conductor'
     AND NOT EXISTS (SELECT 1 FROM politica_requisitos x
                       JOIN repartidores r ON r.usuario_id = NEW.conductor_id
                       JOIN zonas z ON z.id = r.zona_id
                      WHERE x.pais = z.pais AND x.requisito = sr.requisito AND x.regla = 'exento')
     AND NOT EXISTS (SELECT 1 FROM plazo_papeles pp
                      WHERE pp.conductor_id = NEW.conductor_id AND pp.estado = 'en_plazo'
                        AND pp.vence_en > datetime('now')
                        AND NOT EXISTS (SELECT 1 FROM politica_requisitos y
                                         WHERE y.pais = pp.pais AND y.requisito = sr.requisito
                                           AND y.regla = 'para_empezar'))
     AND NOT EXISTS (SELECT 1 FROM cumplimientos c
                      WHERE c.conductor_id = NEW.conductor_id AND c.vehiculo_id = ''
                        AND c.requisito = sr.requisito AND c.estado = 'aprobado'
                        AND (c.vence_en IS NULL OR c.vence_en > datetime('now'))))
BEGIN
  SELECT RAISE(ABORT, 'habilitacion_con_requisitos_faltantes');
END;

CREATE TABLE IF NOT EXISTS preferencias_servicio (
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (conductor_id, servicio_id)
);

CREATE TABLE IF NOT EXISTS conductor_bloqueos (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  servicio_id TEXT REFERENCES servicios(id),
  motivo TEXT NOT NULL,
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  hasta TEXT,
  creado_por TEXT NOT NULL REFERENCES usuarios(id),
  levantado_en TEXT,
  levantado_por TEXT REFERENCES usuarios(id)
);
CREATE INDEX IF NOT EXISTS conductor_bloqueos_vivos ON conductor_bloqueos(conductor_id) WHERE levantado_en IS NULL;

-- C-PEDIR-NO-QUITA-VERDE (30 nov 2026): lo que el equipo pidió de nuevo a un conductor (una foto o un
-- documento). Mientras corre el plazo (7 días por defecto, configurable) NO lo bloquea; al vencer sin
-- reemplazo, o si el equipo marcó «bloquear hasta que lo mande», queda un bloqueo en conductor_bloqueos
-- que se levanta solo al subir lo pedido.
CREATE TABLE IF NOT EXISTS pedidos_reemplazo (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  clave TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  vence_en TEXT NOT NULL,
  bloquear_ya INTEGER NOT NULL DEFAULT 0,
  bloqueo_id TEXT REFERENCES conductor_bloqueos(id),
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT
);
CREATE INDEX IF NOT EXISTS pedidos_reemplazo_abiertos ON pedidos_reemplazo(conductor_id, clave) WHERE resuelto_en IS NULL;
CREATE INDEX IF NOT EXISTS pedidos_reemplazo_vencen ON pedidos_reemplazo(vence_en) WHERE resuelto_en IS NULL AND bloqueo_id IS NULL;

-- ----- Auditoría de los cambios del panel sobre el catálogo, vehículos y habilitaciones -----
-- C-ROLES-INTERNOS (29 oct 2026): perfil de cada cuenta del equipo (rol admin). Sin fila = total,
-- así ninguna cuenta existente pierde acceso. Solo una cuenta «total» cambia estos perfiles.
CREATE TABLE IF NOT EXISTS perfiles_internos (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  perfil TEXT NOT NULL CHECK (perfil IN ('total', 'soporte', 'finanzas', 'lectura')),
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Registro de toda acción del equipo que cambia algo (quién, qué, cuándo y cómo terminó).
CREATE TABLE IF NOT EXISTS acciones_equipo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id TEXT NOT NULL,
  perfil TEXT NOT NULL,
  metodo TEXT NOT NULL,
  ruta TEXT NOT NULL,
  estado INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS acciones_equipo_usuario ON acciones_equipo(usuario_id, id);
-- C-PERMISOS-FINOS (MON-5, 15 nov 2026): permisos con nombre fino agrupados en plantillas de puesto.
-- Las plantillas de fábrica viven en el código (packages/compartido/src/permisosInternos.ts); aquí
-- solo las creadas por el equipo y las de fábrica que alguien editó (misma id, sistema = 1).
CREATE TABLE IF NOT EXISTS plantillas_internas (
  id TEXT PRIMARY KEY,
  nombre_es TEXT NOT NULL,
  nombre_en TEXT NOT NULL,
  descripcion_es TEXT NOT NULL DEFAULT '',
  descripcion_en TEXT NOT NULL DEFAULT '',
  permisos_json TEXT NOT NULL DEFAULT '[]',
  topes_json TEXT,
  sistema INTEGER NOT NULL DEFAULT 0,
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- El estado de cada persona del equipo (sin fila = activa, como siempre). Suspender o retirar
-- cierra sus sesiones; el dueño (ADMIN_CORREOS) nunca queda fuera.
CREATE TABLE IF NOT EXISTS equipo_cuentas (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'suspendido', 'retirado')),
  motivo TEXT NOT NULL DEFAULT '',
  invitado_por TEXT REFERENCES usuarios(id),
  ultima_entrada_en TEXT,
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
-- Una fila por persona y plantilla: alcance (países, ciudades, servicios) y vencimiento opcional.
CREATE TABLE IF NOT EXISTS asignaciones_internas (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  plantilla_id TEXT NOT NULL,
  alcance_json TEXT NOT NULL DEFAULT '{}',
  vence_en TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  asignado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, plantilla_id)
) WITHOUT ROWID;
-- Un permiso de más o de menos para una persona concreta, siempre con su motivo.
CREATE TABLE IF NOT EXISTS permisos_persona (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  permiso TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('extra', 'quitado')),
  motivo TEXT NOT NULL,
  puesto_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, permiso)
) WITHOUT ROWID;
-- Invitaciones de un solo uso para entrar al equipo. Solo se guarda la huella del código.
CREATE TABLE IF NOT EXISTS invitaciones_equipo (
  id TEXT PRIMARY KEY,
  codigo_hash TEXT NOT NULL UNIQUE,
  correo TEXT NOT NULL COLLATE NOCASE,
  nombre TEXT NOT NULL,
  plantillas_json TEXT NOT NULL,
  alcance_json TEXT NOT NULL DEFAULT '{}',
  vence_acceso_en TEXT,
  motivo TEXT NOT NULL,
  idioma TEXT NOT NULL DEFAULT 'en',
  invitado_por TEXT NOT NULL REFERENCES usuarios(id),
  expira_en TEXT NOT NULL,
  aceptada_en TEXT,
  usuario_id TEXT REFERENCES usuarios(id),
  cancelada_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Lo que VIO cada persona del equipo: una foto de evidencia, un teléfono o correo desenmascarado,
-- el chat de un pedido. Nunca el dato: solo quién, qué objeto, qué tipo, con qué permiso y cuándo.
-- Se guarda 90 días (la limpieza de fotos borra lo viejo por la llave, sin índice por fecha).
CREATE TABLE IF NOT EXISTS accesos_sensibles (
  id INTEGER PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  objeto TEXT NOT NULL,
  tipo TEXT NOT NULL,
  permiso TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS accesos_sensibles_usuario ON accesos_sensibles(usuario_id, id);
-- Segundo factor del equipo (apagado de fábrica): el código de un solo uso de cada sesión.
CREATE TABLE IF NOT EXISTS segundo_factor_codigos (
  sesion_id TEXT PRIMARY KEY,
  codigo_hash TEXT NOT NULL,
  expira_en TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
-- C-FILTROS-GUARDADOS (15 nov 2026): los filtros de cada pantalla del superadmin, por empleado
-- (ciudad, estado, orden…; nunca el texto buscado ni datos personales). Una fila por empleado y
-- pantalla, WITHOUT ROWID: cambiar un filtro escribe UNA fila y mirar no escribe nada.
CREATE TABLE IF NOT EXISTS preferencias_internas (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  pantalla TEXT NOT NULL,
  valor_json TEXT NOT NULL DEFAULT '{}',
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, pantalla)
) WITHOUT ROWID;

-- C-VOZ-BIENVENIDA (22 dic 2026, Richard): si el conductor apagó la voz que saluda y despide al
-- pasajero (encendida de fábrica: sin fila = encendida). UNA fila por conductor, WITHOUT ROWID, solo
-- cuando la cambia; mirar no escribe. Se borra con la cuenta (borrarCuenta).
CREATE TABLE IF NOT EXISTS voz_viaje_conductor (
  conductor_id TEXT PRIMARY KEY,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;

-- C-CAMPANA-SE-VACIA (23 nov 2026, Richard): hasta cuándo vio cada persona cada campana (la del
-- superadmin, la del restaurante, la de cada empresa de Flex, la del cliente y la del conductor). UNA
-- fila por persona y campana, WITHOUT ROWID: abrir la campana escribe UNA fila como mucho (y nada si
-- no había nada nuevo); mirar la página no escribe. Se borra con la cuenta (borrarCuenta). Sin
-- clave foránea a propósito: cada una hacia `usuarios` le cobra lecturas a TODO borrado de cuenta.
CREATE TABLE IF NOT EXISTS campana_vista (
  usuario_id TEXT NOT NULL,
  campana TEXT NOT NULL,
  visto_hasta TEXT NOT NULL,
  PRIMARY KEY (usuario_id, campana)
) WITHOUT ROWID;

-- C-VERIFICACIONES-EN-VIVO (23 nov 2026, Richard): el correo al equipo cuando una persona queda lista
-- para revisar. UNA fila por persona: el envío que ya se avisó (`enviado_en` de su verificación, así no
-- se manda otro por la misma) y cómo salió (a cuántos, si salió y por qué no). Antes un correo que no
-- salía no dejaba rastro. Sin clave foránea a propósito (C-CAMPANA-SE-VACIA); la borra borrarCuenta.
CREATE TABLE IF NOT EXISTS avisos_verificacion (
  usuario_id TEXT PRIMARY KEY,
  enviado_en TEXT NOT NULL,
  destinos INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 0,
  motivo TEXT NOT NULL DEFAULT '',
  avisado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;

-- C-AVISOS-EQUIPO (29 oct 2026): qué avisos por correo quiere cada cuenta del equipo, por tipo.
CREATE TABLE IF NOT EXISTS avisos_equipo (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('pedidos', 'dinero', 'verificaciones', 'sistema')),
  activo INTEGER NOT NULL CHECK (activo IN (0, 1)),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, tipo)
);

-- C-TURNOS-REPARTIDOR (29 oct 2026): turnos reservados por el repartidor (UTC).
CREATE TABLE IF NOT EXISTS turnos_repartidor (
  id TEXT PRIMARY KEY,
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT NOT NULL,
  inicio TEXT NOT NULL,
  fin TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'programado' CHECK (estado IN ('programado', 'activo', 'cumplido', 'perdido', 'cancelado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (fin > inicio)
);
CREATE INDEX IF NOT EXISTS turnos_repartidor_quien ON turnos_repartidor(repartidor_id, inicio);
CREATE INDEX IF NOT EXISTS turnos_repartidor_estado ON turnos_repartidor(estado, inicio);

-- C-PEDIDO-GRUPO (29 oct 2026), como el «Group Order» de DoorDash: quien lo arma comparte un
-- enlace, cada persona agrega lo suyo y quien lo armó paga todo.
CREATE TABLE IF NOT EXISTS pedidos_grupo (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  anfitrion_id TEXT NOT NULL REFERENCES usuarios(id),
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado', 'cancelado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT
);
CREATE TABLE IF NOT EXISTS pedidos_grupo_items (
  id TEXT PRIMARY KEY,
  grupo_id TEXT NOT NULL REFERENCES pedidos_grupo(id),
  participante_id TEXT NOT NULL REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  plato_id TEXT NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 20),
  opciones_json TEXT NOT NULL DEFAULT '[]',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS pedidos_grupo_items_grupo ON pedidos_grupo_items(grupo_id, creado_en);

-- C-SEGUIMIENTO-COMPARTIDO (29 oct 2026), como Uber Eats: el cliente comparte el estado de su
-- pedido con un enlace secreto. Se guarda solo la huella del código; se apaga al entregar.
CREATE TABLE IF NOT EXISTS pedidos_compartidos (
  huella TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  creado_por TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-CALIFICA-CLIENTE (29 oct 2026), como Uber: el repartidor califica al cliente al entregar.
-- Solo lo ve soporte; no bloquea a nadie.
CREATE TABLE IF NOT EXISTS calificaciones_cliente (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  estrellas INTEGER NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
  motivo TEXT NOT NULL DEFAULT '' CHECK (motivo IN ('', 'no_salio', 'direccion', 'trato', 'espera')),
  comentario TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS calificaciones_cliente_cliente ON calificaciones_cliente(cliente_id, creado_en);

-- C-SEGURIDAD-REPARTIDOR (29 oct 2026), como el centro de seguridad de Dasher y Uber Driver:
-- emergencias e incidentes del repartidor, y su recorrido compartido con un contacto.
CREATE TABLE IF NOT EXISTS incidentes_repartidor (
  id TEXT PRIMARY KEY,
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('emergencia', 'incidente')),
  motivo TEXT NOT NULL DEFAULT '' CHECK (motivo IN ('', 'accidente', 'acoso', 'robo', 'animal', 'otro')),
  detalle TEXT NOT NULL DEFAULT '',
  pedido_id TEXT,
  lat REAL,
  lng REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026): la emergencia del conductor es un caso, como la del
  -- viaje: quién la atendió, cuándo, cómo cerró y cuántas veces tocó.
  atendida_en TEXT,
  atendida_por TEXT,
  cierre TEXT,
  nota TEXT NOT NULL DEFAULT '',
  toques INTEGER NOT NULL DEFAULT 1,
  ultimo_toque_en TEXT,
  -- en_curso: 1 = tenía un viaje, pedido o ruta en curso al tocar; 0 = no; 2 = no se pudo saber (se trata
  -- como en curso); vacío = de antes de este cambio (se ve y se cierra a mano, sin sirena ni avisos).
  en_curso INTEGER,
  -- Quién la tomó (calla la sirena para todos; no la cierra) y si la app abrió la llamada al 911.
  tomada_en TEXT,
  tomada_por TEXT,
  abrio_llamada INTEGER,
  -- El último intento de hablar con la persona sin respuesta: quién y cuándo. No cierra el caso.
  no_contesta_en TEXT,
  no_contesta_por TEXT,
  -- C-EMERGENCIA-UBICACION-CON-HORA (26 dic 2026): de cuándo es lat/lng (vacío = hora desconocida).
  ubicacion_en TEXT
);
CREATE INDEX IF NOT EXISTS incidentes_repartidor_fecha ON incidentes_repartidor(creado_en);
CREATE TABLE IF NOT EXISTS recorridos_compartidos (
  huella TEXT PRIMARY KEY,
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL
);

-- C-API-POS (29 oct 2026): llaves del restaurante para conectar su sistema de punto de venta.
-- Se guarda solo la huella; la llave se muestra una vez.
CREATE TABLE IF NOT EXISTS claves_restaurante (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  nombre TEXT NOT NULL,
  huella TEXT NOT NULL UNIQUE,
  prefijo TEXT NOT NULL,
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  usada_en TEXT,
  revocada_en TEXT
);
CREATE INDEX IF NOT EXISTS claves_restaurante_rest ON claves_restaurante(restaurante_id);

CREATE TABLE IF NOT EXISTS auditoria_admin (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  accion TEXT NOT NULL,
  objeto TEXT NOT NULL,
  antes_json TEXT,
  despues_json TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS auditoria_admin_objeto ON auditoria_admin(objeto, id);

-- =====================================================================================
-- FASE 2 · TIEMPO REAL (15 oct 2026, rama multiservicio-fase-2). Diseño: ARQUITECTURA-
-- MULTISERVICIO-V1.2 §3.6 y §4. Los Workers externos NO tocan la base: todo pasa por las rutas
-- /datos/interno/* con firma. Estas tablas solo sirven para que nada se haga dos veces.
-- =====================================================================================

-- Cada tarea programada corre UNA vez por ventana, aunque el reloj llame dos veces.
CREATE TABLE IF NOT EXISTS tareas_programadas (
  clave TEXT PRIMARY KEY,
  tarea TEXT NOT NULL,
  empezada_en TEXT NOT NULL DEFAULT (datetime('now')),
  terminada_en TEXT,
  resultado TEXT NOT NULL DEFAULT '',
  CHECK (terminada_en IS NULL OR terminada_en >= empezada_en)
);
CREATE INDEX IF NOT EXISTS tareas_programadas_viejas ON tareas_programadas(empezada_en);

-- Reloj seguro (16 oct 2026, C-RELOJ-AISLADO): el resultado de CADA tarea de cada vuelta. Una tarea
-- que falla no frena a las demás y queda aquí; la pieza «reloj» de la salud lo lee.
CREATE TABLE IF NOT EXISTS reloj_tareas (
  clave TEXT NOT NULL,
  tarea TEXT NOT NULL,
  critica INTEGER NOT NULL DEFAULT 0 CHECK (critica IN (0, 1)),
  ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
  ms INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (clave, tarea)
);
CREATE INDEX IF NOT EXISTS reloj_tareas_fallidas ON reloj_tareas(creado_en) WHERE ok = 0;

-- C-PRESUPUESTO-VUELTA-PRUEBAS (12 nov 2026): la cuenta de filas de cada vuelta de pruebas
-- automáticas contra el sitio de pruebas. Sin índices de más: son pocas filas por día.
CREATE TABLE IF NOT EXISTS vueltas_pruebas (
  id TEXT PRIMARY KEY,
  dia TEXT NOT NULL,
  leidas INTEGER NOT NULL DEFAULT 0,
  escritas INTEGER NOT NULL DEFAULT 0,
  peticiones INTEGER NOT NULL DEFAULT 0,
  frenada INTEGER NOT NULL DEFAULT 0,
  creada_en TEXT NOT NULL
);

-- C-LECTURAS-VUELTA: las peticiones pesadas de cada vuelta, por ruta (para bajar las lecturas).
CREATE TABLE IF NOT EXISTS vueltas_pruebas_rutas (
  vuelta TEXT NOT NULL,
  ruta TEXT NOT NULL,
  leidas INTEGER NOT NULL DEFAULT 0,
  escritas INTEGER NOT NULL DEFAULT 0,
  veces INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (vuelta, ruta)
);

-- C-CIUDAD-PRUEBAS (13 nov 2026): cada sesión de la ciudad de pruebas del simulador de compras (solo
-- se usa en el sitio de pruebas y en local). Guarda QUIÉN es de la sesión (ids de restaurantes,
-- repartidores y clientes falsos) para que la pantalla en vivo lea solo lo suyo, con filtro y límite.
-- Una fila por sesión; se escribe al empezar, en cada avance (cada pocos pedidos) y al terminar.
CREATE TABLE IF NOT EXISTS simulador_sesiones (
  id TEXT PRIMARY KEY,
  estado TEXT NOT NULL DEFAULT 'corriendo' CHECK (estado IN ('corriendo', 'parar', 'terminada')),
  inicio TEXT NOT NULL DEFAULT (datetime('now')),
  fin TEXT,
  semilla INTEGER,
  destino TEXT NOT NULL DEFAULT '',
  restaurantes TEXT NOT NULL DEFAULT '[]',
  repartidores TEXT NOT NULL DEFAULT '[]',
  clientes TEXT NOT NULL DEFAULT '[]',
  meta TEXT NOT NULL DEFAULT '{}',
  resumen TEXT NOT NULL DEFAULT '{}',
  fallos TEXT NOT NULL DEFAULT '[]',
  actualizada_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cada llamada interna firmada se acepta una sola vez (protección contra repetición).
CREATE TABLE IF NOT EXISTS peticiones_internas (
  nonce TEXT PRIMARY KEY CHECK (length(nonce) BETWEEN 16 AND 64),
  llave_id TEXT NOT NULL,
  ruta TEXT NOT NULL,
  recibida_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS peticiones_internas_viejas ON peticiones_internas(recibida_en);

-- Lotes de ubicaciones que manda el tiempo real: un lote repetido no se aplica dos veces.
CREATE TABLE IF NOT EXISTS lotes_ubicacion (
  lote_id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  muestras INTEGER NOT NULL CHECK (muestras >= 0),
  recibido_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS lotes_ubicacion_viejos ON lotes_ubicacion(recibido_en);

-- =====================================================================================
-- DIVOOX FLEX · FASE 1 (27 oct 2026, rama fase-flex-1). Logística empresarial de paquetes.
-- Auditoría: docs/AUDITORIA-DIVOOX-FLEX-2026.md. Solo tablas NUEVAS: Comida, pedidos, dinero,
-- conductor_ocupacion y operaciones no se tocan. Sin cobros, sin despacho, sin rutas en vivo.
-- Las mismas entidades (envios, paquetes) servirán a Divoox Express (un paquete, una parada).
-- =====================================================================================

-- Empresa cliente de Flex: su dueño es una cuenta normal (usuarios). Una persona puede
-- pertenecer a varias empresas con roles distintos (empresa_miembros).
CREATE TABLE IF NOT EXISTS empresas (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  razon_social TEXT NOT NULL DEFAULT '',
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'pausada', 'cerrada')),
  dueno_id TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Fase 2: pruebas de entrega que exige la empresa ({foto, pin, firma, sinContacto, reintentoEnRuta}).
  config_entrega_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS empresas_dueno ON empresas(dueno_id);

-- Miembros con permisos comprobados en el servidor. Nunca se entra por correo: solo por fila aquí.
CREATE TABLE IF NOT EXISTS empresa_miembros (
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  rol TEXT NOT NULL CHECK (rol IN ('dueno', 'operaciones', 'operador', 'finanzas', 'api')),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'retirado')),
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (empresa_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS empresa_miembros_usuario ON empresa_miembros(usuario_id, estado);

-- Invitación segura: token aleatorio del que solo se guarda el hash; vence; se usa una vez;
-- la acepta una cuenta con el MISMO correo, confirmado. Se puede revocar. Todo queda auditado.
CREATE TABLE IF NOT EXISTS empresa_invitaciones (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  correo TEXT NOT NULL COLLATE NOCASE,
  rol TEXT NOT NULL CHECK (rol IN ('operaciones', 'operador', 'finanzas', 'api')),
  token_hash TEXT NOT NULL UNIQUE,
  expira_en TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptada', 'revocada')),
  emisor_id TEXT NOT NULL REFERENCES usuarios(id),
  aceptada_por TEXT REFERENCES usuarios(id),
  aceptada_en TEXT,
  revocada_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS empresa_invitaciones_empresa ON empresa_invitaciones(empresa_id, estado);

-- Centros de distribución de la empresa (donde se reciben y cargan los paquetes).
CREATE TABLE IF NOT EXISTS empresa_centros (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  nombre TEXT NOT NULL,
  direccion TEXT NOT NULL,
  pais TEXT NOT NULL,
  ciudad TEXT NOT NULL,
  lat REAL,
  lng REAL,
  zona_horaria TEXT NOT NULL DEFAULT 'America/New_York',
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS empresa_centros_empresa ON empresa_centros(empresa_id, estado);

-- Conductores vinculados a la empresa: propios, de la red Divoox o híbridos. Solo cuentas con
-- rol repartidor. La asignación de rutas y la ocupación quedan para la Fase 2.
CREATE TABLE IF NOT EXISTS empresa_conductores (
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  vinculo TEXT NOT NULL CHECK (vinculo IN ('propio', 'red', 'hibrido')),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'retirado')),
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (empresa_id, usuario_id)
);

-- Claves de integración (API empresarial): se guarda SOLO el hash; el prefijo sirve para
-- reconocerla en pantalla. Permisos acotados (nunca miembros ni dinero). Revocables. Uso contado.
CREATE TABLE IF NOT EXISTS empresa_claves (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  nombre TEXT NOT NULL,
  prefijo TEXT NOT NULL,
  clave_hash TEXT NOT NULL UNIQUE,
  permisos TEXT NOT NULL DEFAULT '[]',
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'revocada')),
  creado_por TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  revocada_en TEXT,
  ultimo_uso_en TEXT,
  usos INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS empresa_claves_empresa ON empresa_claves(empresa_id, estado);

-- Auditoría de la empresa: quién hizo qué (miembros, invitaciones, claves, centros, importaciones).
-- Inmutable: ni UPDATE ni DELETE.
CREATE TABLE IF NOT EXISTS empresa_auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  actor_id TEXT,
  actor_tipo TEXT NOT NULL DEFAULT 'usuario' CHECK (actor_tipo IN ('usuario', 'api', 'sistema')),
  accion TEXT NOT NULL,
  objeto TEXT NOT NULL DEFAULT '',
  detalle_json TEXT NOT NULL DEFAULT 'null',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS empresa_auditoria_empresa ON empresa_auditoria(empresa_id, creado_en);
CREATE TRIGGER IF NOT EXISTS empresa_auditoria_inmutable_update
BEFORE UPDATE ON empresa_auditoria
BEGIN
  SELECT RAISE(ABORT, 'auditoria_inmutable');
END;
CREATE TRIGGER IF NOT EXISTS empresa_auditoria_inmutable_delete
BEFORE DELETE ON empresa_auditoria
BEGIN
  SELECT RAISE(ABORT, 'auditoria_inmutable');
END;

-- Envío: un destino con uno o varios paquetes. Sirve a Flex (ruta con muchas paradas) y, más
-- adelante, a Express (un envío suelto). Datos personales mínimos: nombre y teléfono del que recibe.
CREATE TABLE IF NOT EXISTS envios (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  centro_id TEXT REFERENCES empresa_centros(id),
  referencia_externa TEXT,
  remitente_nombre TEXT NOT NULL DEFAULT '',
  destinatario_nombre TEXT NOT NULL,
  destinatario_telefono TEXT NOT NULL DEFAULT '',
  direccion TEXT NOT NULL,
  lat REAL,
  lng REAL,
  instrucciones TEXT NOT NULL DEFAULT '',
  ventana_desde TEXT,
  ventana_hasta TEXT,
  estado TEXT NOT NULL DEFAULT 'creado'
    CHECK (estado IN ('creado', 'en_proceso', 'entregado', 'parcial', 'fallido', 'devuelto', 'cancelado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Fase 2: pruebas exigidas para ESTE envío (manda sobre las de la empresa); null = las de la empresa.
  config_entrega_json TEXT,
  -- Fase 5 (28 oct 2026, C-FLEX-UBICACION): el destinatario y su ubicación EXACTA. En Venezuela
  -- un envío no entra a una ruta sin ubicación confirmada (por la app o por el enlace).
  destinatario_correo TEXT NOT NULL DEFAULT '',
  destinatario_documento TEXT NOT NULL DEFAULT '',
  referencias TEXT NOT NULL DEFAULT '',
  ubicacion_estado TEXT NOT NULL DEFAULT 'sin_coordenadas',
  ubicacion_fuente TEXT NOT NULL DEFAULT '',
  ubicacion_confirmada_en TEXT,
  destinatario_usuario_id TEXT,
  enlace_ubicacion_huella TEXT,
  enlace_ubicacion_vence TEXT,
  -- Fase 6 (28 oct 2026, C-FLEX-COBRO): cobro contra entrega (Venezuela). Divoox no mueve ese
  -- dinero: registra lo que el conductor cobró, lo que tiene en la mano y cuándo la empresa lo recibió.
  cobro_monto INTEGER,
  cobro_moneda TEXT,
  cobro_estado TEXT NOT NULL DEFAULT 'sin_cobro',
  cobro_metodo TEXT,
  cobro_monto_recibido INTEGER,
  cobro_moneda_recibida TEXT,
  cobro_referencia TEXT,
  cobro_conductor_id TEXT,
  cobro_ruta_id TEXT,
  cobrado_en TEXT,
  liquidado_en TEXT,
  liquidado_por TEXT,
  recibio_documento TEXT NOT NULL DEFAULT '',
  recibio_relacion TEXT NOT NULL DEFAULT '',
  -- C-FLEX-RETIRO: «domicilio» (la ruta lo lleva) o «punto» (se retira en un centro, con plazo).
  entrega_tipo TEXT NOT NULL DEFAULT 'domicilio',
  punto_centro_id TEXT,
  retiro_disponible_en TEXT,
  retiro_vence TEXT
);
CREATE INDEX IF NOT EXISTS envios_empresa ON envios(empresa_id, creado_en);
-- La referencia propia de la empresa (su número de orden) no se repite dentro de la misma empresa.
CREATE UNIQUE INDEX IF NOT EXISTS envios_referencia_unica
  ON envios(empresa_id, referencia_externa) WHERE referencia_externa IS NOT NULL;

-- Paquete: unidad física con su código de seguimiento (público, opaco) y su código de etiqueta
-- (el que va en el QR y el código de barras; opaco: el servidor lo resuelve tras validar permisos).
CREATE TABLE IF NOT EXISTS paquetes (
  id TEXT PRIMARY KEY,
  envio_id TEXT NOT NULL REFERENCES envios(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  codigo_seguimiento TEXT NOT NULL UNIQUE,
  codigo_etiqueta TEXT NOT NULL UNIQUE,
  peso_g INTEGER CHECK (peso_g IS NULL OR peso_g >= 0),
  largo_cm INTEGER CHECK (largo_cm IS NULL OR largo_cm >= 0),
  ancho_cm INTEGER CHECK (ancho_cm IS NULL OR ancho_cm >= 0),
  alto_cm INTEGER CHECK (alto_cm IS NULL OR alto_cm >= 0),
  descripcion TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'creado' CHECK (estado IN (
    'creado', 'registrado_centro', 'preparado', 'asignado', 'cargado', 'en_transito',
    'entregado', 'entrega_fallida', 'en_devolucion', 'devuelto', 'cancelado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS paquetes_envio ON paquetes(envio_id);
CREATE INDEX IF NOT EXISTS paquetes_empresa_estado ON paquetes(empresa_id, estado, creado_en);

-- Máquina de estados del paquete: la base rechaza cualquier salto que no esté aquí.
CREATE TABLE IF NOT EXISTS transiciones_paquete (
  desde TEXT NOT NULL,
  hacia TEXT NOT NULL,
  PRIMARY KEY (desde, hacia)
);
INSERT OR IGNORE INTO transiciones_paquete (desde, hacia) VALUES
  ('creado', 'registrado_centro'), ('creado', 'preparado'), ('creado', 'cancelado'),
  ('registrado_centro', 'preparado'), ('registrado_centro', 'cancelado'),
  ('preparado', 'asignado'), ('preparado', 'cancelado'),
  ('asignado', 'cargado'), ('asignado', 'preparado'), ('asignado', 'cancelado'),
  ('cargado', 'en_transito'), ('cargado', 'preparado'),
  ('en_transito', 'entregado'), ('en_transito', 'entrega_fallida'),
  ('entrega_fallida', 'en_transito'), ('entrega_fallida', 'en_devolucion'),
  ('en_devolucion', 'devuelto'), ('en_devolucion', 'en_transito');
-- Fase 2: la ruta toma paquetes del centro; lo no entregado vuelve al centro (y puede salir otra vez).
INSERT OR IGNORE INTO transiciones_paquete (desde, hacia) VALUES
  ('creado', 'asignado'), ('registrado_centro', 'asignado'),
  ('en_transito', 'en_devolucion'), ('en_devolucion', 'registrado_centro');
-- C-FLEX-RETIRO (28 oct 2026): el centro como punto de retiro (la «agencia» de MRW o Zoom): el
-- destinatario lo retira en el mostrador, o vence el plazo y se devuelve al remitente.
INSERT OR IGNORE INTO transiciones_paquete (desde, hacia) VALUES
  ('registrado_centro', 'entregado'), ('registrado_centro', 'devuelto');
CREATE TRIGGER IF NOT EXISTS paquetes_transicion_valida
BEFORE UPDATE OF estado ON paquetes
WHEN NEW.estado <> OLD.estado
 AND NOT EXISTS (SELECT 1 FROM transiciones_paquete WHERE desde = OLD.estado AND hacia = NEW.estado)
BEGIN
  SELECT RAISE(ABORT, 'transicion_de_paquete_no_permitida');
END;

-- Custodia: cada cambio queda como evento inmutable, con su clave de idempotencia única.
CREATE TABLE IF NOT EXISTS paquete_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paquete_id TEXT NOT NULL REFERENCES paquetes(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  tipo TEXT NOT NULL,
  actor_id TEXT,
  actor_tipo TEXT NOT NULL DEFAULT 'usuario' CHECK (actor_tipo IN ('usuario', 'api', 'sistema')),
  lat REAL,
  lng REAL,
  operacion_ref TEXT,
  idempotencia TEXT NOT NULL UNIQUE,
  metadatos_json TEXT NOT NULL DEFAULT 'null',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS paquete_eventos_paquete ON paquete_eventos(paquete_id, id);
CREATE TRIGGER IF NOT EXISTS paquete_eventos_inmutable_update
BEFORE UPDATE ON paquete_eventos
BEGIN
  SELECT RAISE(ABORT, 'evento_inmutable');
END;
CREATE TRIGGER IF NOT EXISTS paquete_eventos_inmutable_delete
BEFORE DELETE ON paquete_eventos
BEGIN
  SELECT RAISE(ABORT, 'evento_inmutable');
END;

-- Idempotencia de la API: la misma clave en la misma empresa devuelve la MISMA respuesta.
-- Con otro cuerpo, 409. Se guarda la huella del cuerpo, nunca secretos.
CREATE TABLE IF NOT EXISTS idempotencia_flex (
  empresa_id TEXT NOT NULL,
  clave TEXT NOT NULL,
  ruta TEXT NOT NULL,
  cuerpo_hash TEXT NOT NULL,
  estado INTEGER NOT NULL,
  respuesta_json TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (empresa_id, clave)
);

-- Importación por CSV: se previsualiza (filas válidas y errores), se confirma y se procesa en
-- lotes pequeños; se puede reanudar (cada fila guarda el envío que creó).
CREATE TABLE IF NOT EXISTS importaciones (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  centro_id TEXT REFERENCES empresa_centros(id),
  nombre_archivo TEXT NOT NULL DEFAULT '',
  huella TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'previsualizada'
    CHECK (estado IN ('previsualizada', 'confirmada', 'terminada', 'cancelada')),
  total INTEGER NOT NULL DEFAULT 0,
  validas INTEGER NOT NULL DEFAULT 0,
  procesadas INTEGER NOT NULL DEFAULT 0,
  creado_por TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS importaciones_empresa ON importaciones(empresa_id, creado_en);
CREATE TABLE IF NOT EXISTS importacion_filas (
  importacion_id TEXT NOT NULL REFERENCES importaciones(id),
  numero INTEGER NOT NULL,
  datos_json TEXT NOT NULL,
  error TEXT,
  envio_id TEXT REFERENCES envios(id),
  PRIMARY KEY (importacion_id, numero)
);

-- Lotes y rutas (solo estructura en la Fase 1; el despacho, la aceptación y la ocupación del
-- conductor son de la Fase 2). REGLA: una ruta Flex = UNA operación activa del conductor.
CREATE TABLE IF NOT EXISTS lotes (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  centro_id TEXT REFERENCES empresa_centros(id),
  nombre TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado', 'terminado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS lotes_empresa ON lotes(empresa_id, estado);
-- Un paquete pertenece como mucho a un lote.
CREATE TABLE IF NOT EXISTS lote_paquetes (
  paquete_id TEXT PRIMARY KEY REFERENCES paquetes(id),
  lote_id TEXT NOT NULL REFERENCES lotes(id),
  agregado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-FLEX-CLASIFICAR (30 nov 2026): clasificación del lote entre el camión y las rutas. Un lote se
-- reparte en GRUPOS (corredores por dirección dentro de un radio) y cada grupo en SUBGRUPOS (tramos
-- seguidos de su ruta). Al cerrar un subgrupo nace su ruta, en orden.
CREATE TABLE IF NOT EXISTS clasif_lotes (
  lote_id TEXT PRIMARY KEY REFERENCES lotes(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  radio_km REAL NOT NULL,
  por_subgrupo INTEGER NOT NULL CHECK (por_subgrupo >= 1),
  max_por_grupo INTEGER NOT NULL CHECK (max_por_grupo >= 1),
  centro_lat REAL NOT NULL,
  centro_lng REAL NOT NULL,
  clasificado_en TEXT NOT NULL DEFAULT (datetime('now')),
  clasificado_por TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS clasif_grupos (
  id TEXT PRIMARY KEY,
  lote_id TEXT NOT NULL REFERENCES lotes(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  numero INTEGER NOT NULL CHECK (numero >= 1),
  nombre TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL,
  rumbo INTEGER NOT NULL DEFAULT 0,
  UNIQUE (lote_id, numero)
);
CREATE TABLE IF NOT EXISTS clasif_subgrupos (
  id TEXT PRIMARY KEY,
  grupo_id TEXT NOT NULL REFERENCES clasif_grupos(id),
  lote_id TEXT NOT NULL REFERENCES lotes(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  letra TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
  ruta_id TEXT REFERENCES rutas_flex(id),
  cerrado_en TEXT,
  cerrado_por TEXT,
  UNIQUE (grupo_id, letra),
  CHECK ((estado = 'abierto' AND ruta_id IS NULL) OR (estado = 'cerrado' AND ruta_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS clasif_paquetes (
  paquete_id TEXT PRIMARY KEY REFERENCES paquetes(id),
  lote_id TEXT NOT NULL REFERENCES lotes(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  situacion TEXT NOT NULL CHECK (situacion IN ('grupo', 'fuera_de_zona', 'sin_ubicacion', 'retiro', 'aparte')),
  grupo_id TEXT REFERENCES clasif_grupos(id),
  subgrupo_id TEXT REFERENCES clasif_subgrupos(id),
  posicion INTEGER,
  recibido_en TEXT,
  recibido_por TEXT,
  CHECK ((situacion = 'grupo') = (subgrupo_id IS NOT NULL AND posicion IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS clasif_paquetes_lote ON clasif_paquetes (lote_id);
CREATE INDEX IF NOT EXISTS clasif_paquetes_subgrupo ON clasif_paquetes (subgrupo_id);
CREATE INDEX IF NOT EXISTS lote_paquetes_lote ON lote_paquetes(lote_id);
CREATE TABLE IF NOT EXISTS rutas_flex (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  centro_id TEXT REFERENCES empresa_centros(id),
  lote_id TEXT REFERENCES lotes(id),
  nombre TEXT NOT NULL DEFAULT '',
  conductor_id TEXT REFERENCES usuarios(id),
  vehiculo_id TEXT REFERENCES vehiculos(id),
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN (
    'borrador', 'ofrecida', 'asignada', 'aceptada', 'en_carga', 'en_curso',
    'completada', 'con_incidencias', 'cancelada')),
  bloque_desde TEXT,
  bloque_hasta TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Fase 2: cómo llegó al conductor (asignación directa a uno propio u oferta a uno de la red).
  modalidad TEXT CHECK (modalidad IS NULL OR modalidad IN ('asignacion', 'oferta')),
  oferta_vence_en TEXT,
  asignada_en TEXT,
  aceptada_en TEXT,
  carga_en TEXT,
  iniciada_en TEXT,
  cerrada_en TEXT,
  ultima_clave TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  conductor_lat REAL,
  conductor_lng REAL,
  conductor_ubicacion_en TEXT,
  resumen_json TEXT,
  -- C-FLEX-PAGO-BLOQUE: lo que la empresa le paga al conductor por el bloque (centavos).
  pago_bloque INTEGER,
  CHECK ((estado = 'borrador' AND conductor_id IS NULL) OR estado = 'cancelada'
      OR (estado NOT IN ('borrador', 'cancelada') AND conductor_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS rutas_flex_empresa ON rutas_flex(empresa_id, estado);
-- Fase 2 activará la ocupación; desde ya la base impide dos rutas activas del mismo conductor.
CREATE UNIQUE INDEX IF NOT EXISTS rutas_flex_una_activa
  ON rutas_flex(conductor_id) WHERE estado IN ('asignada', 'aceptada', 'en_carga', 'en_curso') AND conductor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS rutas_flex_conductor ON rutas_flex(conductor_id, estado);
CREATE TABLE IF NOT EXISTS ruta_paradas (
  id TEXT PRIMARY KEY,
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  orden INTEGER NOT NULL CHECK (orden >= 1),
  envio_id TEXT NOT NULL REFERENCES envios(id),
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'llegada', 'entregada', 'fallida', 'omitida')),
  ventana_desde TEXT,
  ventana_hasta TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Fase 2: cuándo llegó el conductor y cuándo quedó resuelta la parada.
  llegada_en TEXT,
  resuelta_en TEXT,
  UNIQUE (ruta_id, orden),
  UNIQUE (ruta_id, envio_id)
);
CREATE TABLE IF NOT EXISTS ruta_asignaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  clave TEXT NOT NULL UNIQUE,
  inicio TEXT NOT NULL DEFAULT (datetime('now')),
  fin TEXT,
  resultado TEXT CHECK (resultado IS NULL OR resultado IN
    ('completada', 'liberada_conductor', 'liberada_sistema', 'reasignada', 'cancelada')),
  CHECK ((fin IS NULL) = (resultado IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ruta_asignaciones_una_abierta ON ruta_asignaciones(ruta_id) WHERE fin IS NULL;

-- ───────────── DIVOOX FLEX · FASE 2 (27 oct 2026, rama fase-flex-2): rutas operativas ─────────────
-- Estados de la ruta. La base rechaza cualquier salto que no esté aquí (disparador en esquemaFlex.ts).
CREATE TABLE IF NOT EXISTS transiciones_ruta_flex (
  desde TEXT NOT NULL,
  hacia TEXT NOT NULL,
  PRIMARY KEY (desde, hacia)
);
INSERT OR IGNORE INTO transiciones_ruta_flex (desde, hacia) VALUES
  ('borrador', 'ofrecida'), ('borrador', 'asignada'), ('borrador', 'cancelada'),
  ('ofrecida', 'aceptada'), ('ofrecida', 'borrador'), ('ofrecida', 'cancelada'),
  ('asignada', 'aceptada'), ('asignada', 'borrador'), ('asignada', 'cancelada'),
  ('aceptada', 'en_carga'), ('aceptada', 'borrador'), ('aceptada', 'cancelada'),
  ('en_carga', 'en_curso'), ('en_carga', 'cancelada'),
  ('en_curso', 'completada'), ('en_curso', 'con_incidencias');

-- Qué paquetes lleva la ruta. Un paquete está como mucho en UNA ruta activa a la vez.
CREATE TABLE IF NOT EXISTS ruta_paquetes (
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  paquete_id TEXT NOT NULL REFERENCES paquetes(id),
  parada_id TEXT NOT NULL REFERENCES ruta_paradas(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  cargado_en TEXT,
  excluido_en TEXT,
  excluido_motivo TEXT,
  devuelto_centro_en TEXT,
  recibido_en TEXT,
  recibido_por TEXT REFERENCES usuarios(id),
  PRIMARY KEY (ruta_id, paquete_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS ruta_paquetes_activo ON ruta_paquetes(paquete_id) WHERE activo = 1;
CREATE INDEX IF NOT EXISTS ruta_paquetes_parada ON ruta_paquetes(parada_id);

-- Pruebas de entrega (foto, firma, foto de incidencia): el archivo vive en el almacén privado (R2);
-- aquí solo la referencia. Nunca hay enlaces públicos: se sirven a la empresa dueña con permiso.
CREATE TABLE IF NOT EXISTS flex_pruebas (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  parada_id TEXT REFERENCES ruta_paradas(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('foto', 'firma', 'incidencia')),
  clave TEXT NOT NULL,
  lat REAL,
  lng REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Fase 3: cuándo se borró el archivo por una política de retención APROBADA (la fila queda).
  purgada_en TEXT
);
CREATE INDEX IF NOT EXISTS flex_pruebas_ruta ON flex_pruebas(ruta_id, parada_id);

-- PIN del destinatario: se muestra una vez a la empresa (para que lo comunique) y aquí solo queda
-- el hash con su sal. Se verifica en el servidor; cinco intentos fallidos lo bloquean.
CREATE TABLE IF NOT EXISTS flex_pines (
  envio_id TEXT PRIMARY KEY REFERENCES envios(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  pin_hash TEXT NOT NULL,
  sal TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  usado_en TEXT
);

-- Entregas fallidas con su motivo y la próxima acción. Nunca se marcan entregadas solas.
CREATE TABLE IF NOT EXISTS flex_incidencias (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  parada_id TEXT REFERENCES ruta_paradas(id),
  paquete_id TEXT NOT NULL REFERENCES paquetes(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  motivo TEXT NOT NULL CHECK (motivo IN ('ausente', 'direccion_incorrecta', 'acceso_imposible',
    'rechazada', 'danado', 'seguridad', 'no_encontrado_centro', 'otro')),
  observaciones TEXT NOT NULL DEFAULT '',
  prueba_id TEXT REFERENCES flex_pruebas(id),
  proxima_accion TEXT NOT NULL CHECK (proxima_accion IN ('reintentar', 'reprogramar', 'devolver')),
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'reintentada', 'resuelta')),
  -- La empresa autoriza un reintento aunque su configuración no los permita en ruta.
  reintento_autorizado INTEGER NOT NULL DEFAULT 0 CHECK (reintento_autorizado IN (0, 1)),
  idempotencia TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelta_en TEXT
);
CREATE INDEX IF NOT EXISTS flex_incidencias_ruta ON flex_incidencias(ruta_id, estado);
CREATE INDEX IF NOT EXISTS flex_incidencias_empresa ON flex_incidencias(empresa_id, creado_en);

-- ───────────── DIVOOX FLEX · FASE 3 (27 oct 2026, rama fase-flex-3): automatización e integraciones ─────────────
-- Bandeja de eventos de salida. La llenan DISPARADORES (esquemaFlex.ts) en la misma transacción que
-- el cambio de custodia, de ruta o la incidencia: si el cambio se deshace, el evento tampoco existe.
-- `evento_id` es el id único que recibe la empresa (protección contra repeticiones).
CREATE TABLE IF NOT EXISTS flex_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evento_id TEXT NOT NULL UNIQUE,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  tipo TEXT NOT NULL,
  objeto_id TEXT NOT NULL,
  ruta_id TEXT,
  datos_json TEXT NOT NULL DEFAULT '{}',
  repartido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flex_eventos_sin_repartir ON flex_eventos(repartido_en, id);
CREATE INDEX IF NOT EXISTS flex_eventos_empresa ON flex_eventos(empresa_id, id);

-- Destinos de integración (avisos firmados al sistema de la empresa). El secreto se guarda CIFRADO
-- (se muestra una sola vez); al rotarlo, el anterior sigue firmando durante el periodo de gracia.
CREATE TABLE IF NOT EXISTS flex_webhooks (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  url TEXT NOT NULL,
  eventos_json TEXT NOT NULL DEFAULT '[]',
  descripcion TEXT NOT NULL DEFAULT '',
  secreto_cifrado TEXT NOT NULL,
  secreto_prefijo TEXT NOT NULL,
  secreto_anterior_cifrado TEXT,
  secreto_anterior_vence_en TEXT,
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'pausado', 'desactivado')),
  fallos_seguidos INTEGER NOT NULL DEFAULT 0,
  ultimo_exito_en TEXT,
  desactivado_en TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flex_webhooks_empresa ON flex_webhooks(empresa_id, estado);

-- Cola de entrega: un evento por destino, una sola vez (UNIQUE). Reintentos con espera creciente.
CREATE TABLE IF NOT EXISTS flex_webhook_entregas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  webhook_id TEXT NOT NULL REFERENCES flex_webhooks(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  evento_id TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'enviando', 'entregado', 'fallido', 'descartado')),
  intentos INTEGER NOT NULL DEFAULT 0,
  proximo_en TEXT NOT NULL DEFAULT (datetime('now')),
  tomado_en TEXT,
  ultimo_http INTEGER,
  ultimo_error TEXT NOT NULL DEFAULT '',
  entregado_en TEXT,
  es_prueba INTEGER NOT NULL DEFAULT 0 CHECK (es_prueba IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (webhook_id, evento_id)
);
CREATE INDEX IF NOT EXISTS flex_webhook_entregas_cola ON flex_webhook_entregas(estado, proximo_en);
CREATE INDEX IF NOT EXISTS flex_webhook_entregas_destino ON flex_webhook_entregas(webhook_id, id);

-- Registro de cada intento (para la empresa y para soporte). Nunca guarda el cuerpo ni el secreto.
CREATE TABLE IF NOT EXISTS flex_webhook_intentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entrega_id INTEGER NOT NULL REFERENCES flex_webhook_entregas(id),
  webhook_id TEXT NOT NULL REFERENCES flex_webhooks(id),
  numero INTEGER NOT NULL,
  http_estado INTEGER,
  error TEXT NOT NULL DEFAULT '',
  duracion_ms INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flex_webhook_intentos_destino ON flex_webhook_intentos(webhook_id, id);

-- Avisos al celular de Flex: la clave única evita mandar el mismo aviso dos veces.
CREATE TABLE IF NOT EXISTS flex_avisos (
  clave TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL,
  ruta_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Retención por país y servicio. Lo sensible (fotos, firmas, pruebas) NUNCA se borra sin una
-- política aprobada por una persona; sin fila aquí, rige la de fábrica (que no borra pruebas).
CREATE TABLE IF NOT EXISTS flex_retencion (
  pais TEXT NOT NULL,
  servicio TEXT NOT NULL,
  categoria TEXT NOT NULL,
  dias INTEGER NOT NULL CHECK (dias >= 1),
  aprobada INTEGER NOT NULL DEFAULT 0 CHECK (aprobada IN (0, 1)),
  aprobada_por TEXT REFERENCES usuarios(id),
  aprobada_en TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pais, servicio, categoria)
);
CREATE TABLE IF NOT EXISTS flex_limpiezas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  modo TEXT NOT NULL CHECK (modo IN ('simulacion', 'ejecucion')),
  origen TEXT NOT NULL DEFAULT 'reloj',
  resultado_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Capacidad de un vehículo para Flex (la pone la empresa). No toca `vehiculos` de Comida.
CREATE TABLE IF NOT EXISTS flex_capacidad_vehiculo (
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  max_paquetes INTEGER CHECK (max_paquetes IS NULL OR max_paquetes BETWEEN 1 AND 1000),
  max_peso_g INTEGER CHECK (max_peso_g IS NULL OR max_peso_g BETWEEN 1 AND 5000000),
  max_volumen_cm3 INTEGER CHECK (max_volumen_cm3 IS NULL OR max_volumen_cm3 BETWEEN 1 AND 50000000),
  -- Restricción por paquete: el lado más largo que cabe (cm). NULL = sin dato.
  max_lado_cm INTEGER CHECK (max_lado_cm IS NULL OR max_lado_cm BETWEEN 1 AND 1000),
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (vehiculo_id, empresa_id)
);

-- ───────────── DIVOOX · FASE 4 DE FLEX (27 oct 2026, rama fase-flex-4): dinero ─────────────
-- El dinero vive en el LIBRO (tabla `libro`, cuenta `empresa:<id>`, bolsillos prepago/reservado/
-- deuda_cliente; Divoox en `tumbite`/comisiones). Estas tablas solo explican y ordenan esos
-- movimientos: nunca son la fuente del saldo. Todo en la unidad menor de la moneda (centavos).

-- Políticas financieras (capa común de todos los servicios). Ninguna cifra vive en el código. Una
-- política no se edita: se cierra (vigente_hasta) y se crea otra; lo ya cobrado nunca cambia.
CREATE TABLE IF NOT EXISTS politicas_financieras (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL DEFAULT '',
  servicio TEXT NOT NULL CHECK (servicio IN ('flex', 'express', 'food', 'ride', 'car', 'grocery')),
  tipo_cuenta TEXT NOT NULL CHECK (tipo_cuenta IN ('empresa', 'conductor', 'restaurante')),
  pais TEXT NOT NULL,
  ciudad TEXT,
  empresa_id TEXT REFERENCES empresas(id),
  modalidad TEXT NOT NULL CHECK (modalidad IN ('prepago', 'connect', 'sin_cobro')),
  moneda TEXT NOT NULL,
  regla_json TEXT NOT NULL,
  descuento_pb INTEGER NOT NULL DEFAULT 0 CHECK (descuento_pb BETWEEN 0 AND 10000),
  vigente_desde TEXT NOT NULL,
  vigente_hasta TEXT,
  prioridad INTEGER NOT NULL DEFAULT 0,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  -- Prepago de conductores: no rige sin la revisión legal y comercial del mercado aprobada.
  revision_legal_aprobada INTEGER NOT NULL DEFAULT 0 CHECK (revision_legal_aprobada IN (0, 1)),
  revision_legal_nota TEXT NOT NULL DEFAULT '',
  motivo TEXT NOT NULL DEFAULT '',
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrada_por TEXT REFERENCES usuarios(id),
  cerrada_en TEXT,
  CHECK (vigente_hasta IS NULL OR vigente_hasta > vigente_desde)
);
CREATE INDEX IF NOT EXISTS politicas_financieras_busqueda
  ON politicas_financieras(servicio, tipo_cuenta, pais, activa);

-- C-PREPAGO-MERCADOS (2 nov 2026): Richard dio el permiso comercial y legal del prepago de conductores por
-- país. Venezuela y Colombia cobran la comisión del prepago en Moto, Carro y Envíos (10 %, como inDrive).
-- EE. UU. sigue con Stripe Connect (sin política de prepago). Comida y Mercado siguen con la comisión del
-- país. INSERT OR IGNORE: lo que el equipo cambie después en el panel no se pisa. Solo rige donde el país
-- y el servicio estén encendidos.
INSERT OR IGNORE INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada, revision_legal_nota, motivo) VALUES
  ('prepago-ve-ride', 'Moto · conductores · VE', 'ride', 'conductor', 'VE', 'prepago', 'VES', '{"tipo":"porcentaje","pb":1000}', '2026-11-02 00:00:00', 1, 'Permiso comercial y legal del prepago por país dado por Richard el 2 nov 2026. Comisión del 10 % como inDrive (9 % a 12 %); Ridery 25 %, Uber 10 % a 25 %. Fuentes en docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md.', 'C-PREPAGO-MERCADOS'),
  ('prepago-ve-car', 'Carro · conductores · VE', 'car', 'conductor', 'VE', 'prepago', 'VES', '{"tipo":"porcentaje","pb":1000}', '2026-11-02 00:00:00', 1, 'Permiso comercial y legal del prepago por país dado por Richard el 2 nov 2026. Comisión del 10 % como inDrive (9 % a 12 %); Ridery 25 %, Uber 10 % a 25 %. Fuentes en docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md.', 'C-PREPAGO-MERCADOS'),
  ('prepago-ve-express', 'Envíos · conductores · VE', 'express', 'conductor', 'VE', 'prepago', 'VES', '{"tipo":"porcentaje","pb":1000}', '2026-11-02 00:00:00', 1, 'Permiso comercial y legal del prepago por país dado por Richard el 2 nov 2026. Comisión del 10 % como inDrive (9 % a 12 %); Ridery 25 %, Uber 10 % a 25 %. Fuentes en docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md.', 'C-PREPAGO-MERCADOS'),
  ('prepago-co-ride', 'Moto · conductores · CO', 'ride', 'conductor', 'CO', 'prepago', 'COP', '{"tipo":"porcentaje","pb":1000}', '2026-11-02 00:00:00', 1, 'Permiso comercial y legal del prepago por país dado por Richard el 2 nov 2026. Comisión del 10 % como inDrive (9 % a 12 %); Ridery 25 %, Uber 10 % a 25 %. Fuentes en docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md.', 'C-PREPAGO-MERCADOS'),
  ('prepago-co-car', 'Carro · conductores · CO', 'car', 'conductor', 'CO', 'prepago', 'COP', '{"tipo":"porcentaje","pb":1000}', '2026-11-02 00:00:00', 1, 'Permiso comercial y legal del prepago por país dado por Richard el 2 nov 2026. Comisión del 10 % como inDrive (9 % a 12 %); Ridery 25 %, Uber 10 % a 25 %. Fuentes en docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md.', 'C-PREPAGO-MERCADOS'),
  ('prepago-co-express', 'Envíos · conductores · CO', 'express', 'conductor', 'CO', 'prepago', 'COP', '{"tipo":"porcentaje","pb":1000}', '2026-11-02 00:00:00', 1, 'Permiso comercial y legal del prepago por país dado por Richard el 2 nov 2026. Comisión del 10 % como inDrive (9 % a 12 %); Ridery 25 %, Uber 10 % a 25 %. Fuentes en docs/investigaciones-rea/2026-11-02-comision-prepago-conductores.md.', 'C-PREPAGO-MERCADOS');
-- C-MOTO-VENEZUELA (13 nov 2026): en Venezuela el precio de la moto se muestra y se cobra en dólares
-- (Ridery, Yummy, Yango; docs/investigaciones-rea/2026-11-13-moto-venezuela-tarifas.md). La comisión
-- del prepago tiene que estar en la MISMA moneda del viaje (C-COMISION-MONEDA): el mismo 10 % ya
-- aprobado, ahora también en dólares. No cambia el porcentaje ni las políticas en bolívares.
INSERT OR IGNORE INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada, revision_legal_nota, motivo) VALUES
  ('prepago-ve-ride-usd', 'Moto · conductores · VE · USD', 'ride', 'conductor', 'VE', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', '2026-11-13 00:00:00', 1, 'El mismo 10 % aprobado por Richard el 2 nov 2026 (C-PREPAGO-MERCADOS), en dólares porque el mercado venezolano cobra la moto en dólares.', 'C-MOTO-VENEZUELA'),
  ('prepago-ve-car-usd', 'Carro · conductores · VE · USD', 'car', 'conductor', 'VE', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', '2026-11-13 00:00:00', 1, 'El mismo 10 % aprobado por Richard el 2 nov 2026 (C-PREPAGO-MERCADOS), en dólares porque el mercado venezolano cobra en dólares.', 'C-MOTO-VENEZUELA');

-- C-PERFIL-PERU (19 nov 2026): Perú cobra en soles. La comisión propuesta para Ica es del 8 % (para que al
-- conductor le rinda más que en inDrive). Nacen SIN la revisión aprobada: no rigen hasta que Richard dé
-- el permiso comercial y legal y confirme el porcentaje en el panel (Finanzas → Políticas).
INSERT OR IGNORE INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada, revision_legal_nota, motivo) VALUES
  ('prepago-pe-ride', 'Moto · conductores · PE', 'ride', 'conductor', 'PE', 'prepago', 'PEN', '{"tipo":"porcentaje","pb":800}', '2026-11-19 00:00:00', 0, 'Comisión del 8 % APROBADA por Richard el 19 nov 2026 (decisión de negocio; inDrive ronda el 10 %): una recarga de 10 soles rinde unos 125 soles de carreras. La revisión legal del prepago en Perú sigue PENDIENTE del abogado peruano: hasta que se apruebe, la política no rige. Fuentes en docs/investigaciones-rea/2026-11-19-ica-peru.md.', 'C-PERFIL-PERU'),
  ('prepago-pe-car', 'Carro · conductores · PE', 'car', 'conductor', 'PE', 'prepago', 'PEN', '{"tipo":"porcentaje","pb":800}', '2026-11-19 00:00:00', 0, 'Comisión del 8 % APROBADA por Richard el 19 nov 2026 (decisión de negocio; inDrive ronda el 10 %): una recarga de 10 soles rinde unos 125 soles de carreras. La revisión legal del prepago en Perú sigue PENDIENTE del abogado peruano: hasta que se apruebe, la política no rige. Fuentes en docs/investigaciones-rea/2026-11-19-ica-peru.md.', 'C-PERFIL-PERU'),
  ('prepago-pe-express', 'Envíos · conductores · PE', 'express', 'conductor', 'PE', 'prepago', 'PEN', '{"tipo":"porcentaje","pb":800}', '2026-11-19 00:00:00', 0, 'Comisión del 8 % APROBADA por Richard el 19 nov 2026 (decisión de negocio; inDrive ronda el 10 %): una recarga de 10 soles rinde unos 125 soles de carreras. La revisión legal del prepago en Perú sigue PENDIENTE del abogado peruano: hasta que se apruebe, la política no rige. Fuentes en docs/investigaciones-rea/2026-11-19-ica-peru.md.', 'C-PERFIL-PERU');

-- La cifra del 8 % la aprobó Richard el 19 nov 2026. Esto solo pone al día la nota en las bases que ya
-- tenían la propuesta; NO toca revision_legal_aprobada (sigue pendiente del abogado peruano).
UPDATE politicas_financieras SET revision_legal_nota = 'Comisión del 8 % APROBADA por Richard el 19 nov 2026 (decisión de negocio; inDrive ronda el 10 %): una recarga de 10 soles rinde unos 125 soles de carreras. La revisión legal del prepago en Perú sigue PENDIENTE del abogado peruano: hasta que se apruebe, la política no rige. Fuentes en docs/investigaciones-rea/2026-11-19-ica-peru.md.'
  WHERE id IN ('prepago-pe-ride', 'prepago-pe-car', 'prepago-pe-express') AND revision_legal_nota LIKE 'Propuesta del 8 %';

-- Interruptor público de lanzamiento por ciudad (F17): la web dice «Ya estamos» o «Muy pronto»
-- según esta tabla. Sin fila, manda la lista de la web (todas «muy pronto»).
CREATE TABLE IF NOT EXISTS ciudades_web (
  slug TEXT PRIMARY KEY,
  estado TEXT NOT NULL CHECK (estado IN ('activo', 'pronto')),
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Política de cancelaciones por servicio y país (C-CANCELACION-POLITICA): qué parte de la comisión
-- apartada se queda Divoox si la operación se cancela. Sin fila vigente, todo vuelve al conductor.
-- No se edita: se cierra (vigente_hasta) y se crea otra.
CREATE TABLE IF NOT EXISTS politicas_cancelacion (
  id TEXT PRIMARY KEY,
  servicio TEXT NOT NULL CHECK (servicio IN ('flex', 'express', 'food', 'ride', 'car', 'grocery')),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  regla_json TEXT NOT NULL,
  vigente_desde TEXT NOT NULL DEFAULT (datetime('now')),
  vigente_hasta TEXT,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  revision_legal_aprobada INTEGER NOT NULL DEFAULT 0 CHECK (revision_legal_aprobada IN (0, 1)),
  motivo TEXT NOT NULL DEFAULT '',
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS politicas_cancelacion_busqueda
  ON politicas_cancelacion(servicio, pais, activa);

-- Auditoría financiera (políticas, límites, ajustes manuales, reembolsos). Inmutable (disparadores).
CREATE TABLE IF NOT EXISTS finanzas_auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT,
  actor_tipo TEXT NOT NULL DEFAULT 'usuario' CHECK (actor_tipo IN ('usuario', 'sistema')),
  accion TEXT NOT NULL,
  objeto TEXT NOT NULL DEFAULT '',
  empresa_id TEXT,
  detalle_json TEXT NOT NULL DEFAULT 'null',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS finanzas_auditoria_empresa ON finanzas_auditoria(empresa_id, id);

-- Cobro de una ruta: la tarifa CONGELADA al salir del borrador y su reserva. Un ciclo por cada vez
-- que la ruta se asigna u ofrece; solo uno abierto a la vez por ruta.
CREATE TABLE IF NOT EXISTS flex_cobros_ruta (
  id TEXT PRIMARY KEY,
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  politica_id TEXT REFERENCES politicas_financieras(id),
  regla_json TEXT NOT NULL,
  tarifa_unitaria INTEGER NOT NULL DEFAULT 0,
  descuento_pb INTEGER NOT NULL DEFAULT 0,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  paquetes_estimados INTEGER NOT NULL DEFAULT 0,
  reservado INTEGER NOT NULL DEFAULT 0,
  cobrado INTEGER NOT NULL DEFAULT 0,
  liberado INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'reservada' CHECK (estado IN ('reservada', 'liberada', 'cerrada')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS flex_cobros_ruta_abierto ON flex_cobros_ruta(ruta_id) WHERE estado = 'reservada';
CREATE INDEX IF NOT EXISTS flex_cobros_ruta_empresa ON flex_cobros_ruta(empresa_id, creado_en);

-- Recargas de la billetera de una empresa (Stripe en modo prueba). El saldo solo se acredita con el
-- aviso FIRMADO de Stripe, una vez (referencia única en el libro).
CREATE TABLE IF NOT EXISTS recargas_empresa (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'acreditada', 'fallida', 'cancelada')),
  automatica INTEGER NOT NULL DEFAULT 0 CHECK (automatica IN (0, 1)),
  stripe_pi TEXT UNIQUE,
  idempotencia TEXT UNIQUE,
  creado_por TEXT REFERENCES usuarios(id),
  reembolsado INTEGER NOT NULL DEFAULT 0,
  disputado INTEGER NOT NULL DEFAULT 0,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  acreditada_en TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS recargas_empresa_empresa ON recargas_empresa(empresa_id, creado_en);
CREATE INDEX IF NOT EXISTS recargas_empresa_pendientes ON recargas_empresa(estado, creado_en);

-- Comprobantes (no son facturas fiscales): recarga, reembolso, comisiones de una ruta, ajuste.
CREATE TABLE IF NOT EXISTS comprobantes (
  id TEXT PRIMARY KEY,
  numero TEXT NOT NULL UNIQUE,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('recarga', 'reembolso', 'comisiones_ruta', 'ajuste')),
  monto INTEGER NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  referencia TEXT NOT NULL UNIQUE,
  datos_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS comprobantes_empresa ON comprobantes(empresa_id, creado_en);

-- Configuración financiera de cada empresa: alertas, recarga automática y su método guardado en
-- Stripe (solo el id y la marca con los 4 últimos dígitos; nunca el número de la tarjeta).
CREATE TABLE IF NOT EXISTS empresa_finanzas (
  empresa_id TEXT PRIMARY KEY REFERENCES empresas(id),
  alerta_saldo INTEGER CHECK (alerta_saldo IS NULL OR alerta_saldo >= 0),
  avisos_correo INTEGER NOT NULL DEFAULT 1 CHECK (avisos_correo IN (0, 1)),
  recarga_auto_activa INTEGER NOT NULL DEFAULT 0 CHECK (recarga_auto_activa IN (0, 1)),
  recarga_auto_umbral INTEGER CHECK (recarga_auto_umbral IS NULL OR recarga_auto_umbral >= 0),
  recarga_auto_monto INTEGER CHECK (recarga_auto_monto IS NULL OR recarga_auto_monto > 0),
  stripe_cliente TEXT,
  stripe_metodo TEXT,
  metodo_resumen TEXT NOT NULL DEFAULT '',
  alerta_enviada_en TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- =====================================================================================
-- FASE 3 · EXCLUSIVIDAD Y ASIGNACIÓN (16 oct 2026, rama fase-3-exclusividad). Diseño:
-- docs/ARQUITECTURA-MULTISERVICIO-V1.2.md §3.1–§3.4 y §5. Aquí solo van TABLAS e ÍNDICES.
-- Los disparadores, las vistas y el cuadre de la ocupación los crea el servidor al arrancar
-- (apps/servidor/src/esquemaFase3.ts), una sentencia a la vez: el divisor de sentencias de la
-- plataforma corta mal los disparadores con CASE y la publicación se detenía (16 oct 2026).
-- Moto y Carro siguen apagados: ninguna ruta pública crea operaciones.
-- =====================================================================================

-- ----- Operaciones y viajes (V1.2 §3.1). Una acción = una sentencia; el resto, disparadores -----
CREATE TABLE IF NOT EXISTS operaciones (
  id TEXT PRIMARY KEY,
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  tipo_operacion TEXT NOT NULL CHECK (tipo_operacion IN ('viaje_pasajero', 'envio_paquete', 'compra_encargo', 'pedido_comercio')),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT REFERENCES usuarios(id),
  vehiculo_id TEXT REFERENCES vehiculos(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  estado_general TEXT NOT NULL CHECK (estado_general IN
    ('pago_pendiente', 'buscando', 'asignada', 'en_curso', 'terminada', 'cancelada', 'sin_conductor')),
  ultima_clave TEXT,
  version INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (estado_general NOT IN ('asignada', 'en_curso') OR (conductor_id IS NOT NULL AND vehiculo_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS operaciones_cliente ON operaciones(cliente_id, creado_en);
CREATE INDEX IF NOT EXISTS operaciones_busqueda ON operaciones(zona_id, servicio_id, creado_en) WHERE estado_general = 'buscando';
-- C-VERSION-SOLA (22 dic 2026): lo abierto, para que el reloj de la versión mínima no recorra la tabla.
CREATE INDEX IF NOT EXISTS operaciones_abiertas ON operaciones(actualizado_en) WHERE estado_general IN ('pago_pendiente', 'buscando', 'asignada', 'en_curso');
CREATE UNIQUE INDEX IF NOT EXISTS operaciones_una_activa ON operaciones(conductor_id) WHERE estado_general IN ('asignada', 'en_curso');

CREATE TABLE IF NOT EXISTS viajes (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  estado TEXT NOT NULL CHECK (estado IN (
    'pago_pendiente', 'buscando', 'asignado', 'conductor_llego', 'en_curso',
    'terminado', 'cancelado', 'no_show', 'sin_conductor')),
  ultimo_actor TEXT NOT NULL CHECK (ultimo_actor IN ('cliente', 'conductor', 'soporte', 'sistema')),
  ultimo_actor_id TEXT REFERENCES usuarios(id),
  ultima_clave TEXT NOT NULL,
  motivo_transicion TEXT NOT NULL DEFAULT '',
  origen_lat REAL NOT NULL, origen_lng REAL NOT NULL, origen_direccion TEXT NOT NULL,
  destino_lat REAL NOT NULL, destino_lng REAL NOT NULL, destino_direccion TEXT NOT NULL,
  pasajeros INTEGER NOT NULL DEFAULT 1 CHECK (pasajeros BETWEEN 1 AND 6),
  pin_recogida TEXT NOT NULL CHECK (length(pin_recogida) = 4),
  liberaciones INTEGER NOT NULL DEFAULT 0 CHECK (liberaciones >= 0),
  intentos_pin INTEGER NOT NULL DEFAULT 0,
  metodo_pago TEXT NOT NULL DEFAULT 'efectivo',
  cotizacion_id TEXT,
  distancia_m_real INTEGER, duracion_s_real INTEGER, total_final_centavos INTEGER,
  asignado_en TEXT, llego_en TEXT, iniciado_en TEXT, terminado_en TEXT
);

-- C-TRANSICIONES-PEDIDO (16 oct 2026): las transiciones de estado permitidas de un pedido de
-- Comida. El disparador que las hace cumplir NO va aquí: lo crea esquema.ts al arrancar
-- (esquemaPedidos.ts). reversion = 1: vuelta atrás del Manager si Stripe falla (≤ 2 minutos).
CREATE TABLE IF NOT EXISTS transiciones_pedido (
  desde TEXT NOT NULL, hacia TEXT NOT NULL, reversion INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (desde, hacia)
);
INSERT OR IGNORE INTO transiciones_pedido (desde, hacia, reversion) VALUES
  ('pago_pendiente', 'pagado', 0),
  ('pago_pendiente', 'cancelado', 0),
  ('pagado', 'aceptado', 0),
  ('pagado', 'cancelado', 0),
  ('aceptado', 'listo', 0),
  ('aceptado', 'cancelado', 0),
  ('listo', 'en_camino', 0),
  ('listo', 'entregado', 0),
  ('en_camino', 'entregado', 0),
  ('cancelado', 'pago_pendiente', 1),
  ('cancelado', 'pagado', 1),
  ('cancelado', 'aceptado', 1);

CREATE TABLE IF NOT EXISTS transiciones_viaje (
  desde TEXT NOT NULL, hacia TEXT NOT NULL, actor TEXT NOT NULL,
  PRIMARY KEY (desde, hacia, actor)
);
INSERT OR IGNORE INTO transiciones_viaje (desde, hacia, actor) VALUES
  ('pago_pendiente', 'buscando', 'sistema'),
  ('pago_pendiente', 'cancelado', 'cliente'), ('pago_pendiente', 'cancelado', 'sistema'),
  ('buscando', 'asignado', 'conductor'),
  ('buscando', 'sin_conductor', 'sistema'),
  ('buscando', 'cancelado', 'cliente'), ('buscando', 'cancelado', 'soporte'),
  ('asignado', 'conductor_llego', 'conductor'), ('asignado', 'conductor_llego', 'sistema'),
  ('asignado', 'buscando', 'conductor'), ('asignado', 'buscando', 'cliente'), ('asignado', 'buscando', 'soporte'),
  ('asignado', 'cancelado', 'cliente'), ('asignado', 'cancelado', 'soporte'),
  ('conductor_llego', 'en_curso', 'conductor'),
  ('conductor_llego', 'no_show', 'conductor'),
  ('conductor_llego', 'buscando', 'conductor'), ('conductor_llego', 'buscando', 'cliente'), ('conductor_llego', 'buscando', 'soporte'),
  ('conductor_llego', 'cancelado', 'cliente'), ('conductor_llego', 'cancelado', 'soporte'),
  ('en_curso', 'terminado', 'conductor'), ('en_curso', 'terminado', 'soporte');
-- C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard): el sistema NUNCA le quita a un conductor un
-- viaje aceptado (antes lo hacía a los 5 minutos sin ubicación). Se borra en cada publicación: si
-- alguien vuelve a escribir esa regla en el código, la base la rechaza. El pasajero sí puede pedir
-- otro conductor («cliente»).
DELETE FROM transiciones_viaje WHERE desde IN ('asignado', 'conductor_llego', 'en_curso') AND hacia = 'buscando' AND actor = 'sistema';

CREATE TABLE IF NOT EXISTS ofertas_operacion (
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  estado TEXT NOT NULL CHECK (estado IN ('ofrecida', 'aceptada', 'rechazada', 'vencida', 'retirada')),
  ganancia_centavos INTEGER NOT NULL DEFAULT 0 CHECK (ganancia_centavos >= 0),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  respondida_en TEXT,
  -- C-TIEMPOS-OPERACION (15 nov 2026): km del conductor a la recogida al ofrecérselo (mismo INSERT).
  km REAL,
  -- C-OFERTAS-GUAYANA (15 dic 2026): de dónde salió el candidato ('tiempo_real' = app abierta, 'base' =
  -- conectado con ubicación fresca), si el aviso salió al celular ('enviado', 'sin_telefono', 'no_enviado')
  -- y cuándo la app la trajo para mostrarla. El recibo de entrega va en avisos_recibos. También en COLUMNAS.
  fuente TEXT,
  aviso_estado TEXT,
  vista_en TEXT,
  -- C-TIEMPO-RESPUESTA-OFERTA (28 dic 2026): lo mismo que en `ofertas`. También en COLUMNAS.
  toco_en TEXT,
  respuesta_tardo_ms INTEGER,
  toque_recibido_en TEXT,
  toque_resultado TEXT, -- lo que vio el teléfono (RESULTADOS_TOQUE)
  PRIMARY KEY (operacion_id, conductor_id)
);
CREATE INDEX IF NOT EXISTS ofertas_operacion_conductor ON ofertas_operacion(conductor_id, estado);
CREATE INDEX IF NOT EXISTS ofertas_operacion_vencer ON ofertas_operacion(expira_en) WHERE estado = 'ofrecida';

CREATE TABLE IF NOT EXISTS eventos_operacion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  tipo TEXT NOT NULL,
  estado_anterior TEXT,
  estado_nuevo TEXT,
  actor_id TEXT REFERENCES usuarios(id),
  actor_rol TEXT NOT NULL CHECK (actor_rol IN ('cliente', 'conductor', 'soporte', 'sistema')),
  datos_json TEXT NOT NULL DEFAULT '{}',
  idempotencia TEXT UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS eventos_operacion_op ON eventos_operacion(operacion_id, id);

CREATE TABLE IF NOT EXISTS asignaciones_operacion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  clave TEXT NOT NULL UNIQUE,
  inicio TEXT NOT NULL DEFAULT (datetime('now')),
  fin TEXT,
  resultado TEXT CHECK (resultado IS NULL OR resultado IN
    ('completada', 'liberada_conductor', 'liberada_sistema', 'reasignada_soporte', 'cancelada', 'no_show')),
  motivo TEXT NOT NULL DEFAULT '',
  CHECK ((fin IS NULL) = (resultado IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS asignaciones_una_abierta ON asignaciones_operacion(operacion_id) WHERE fin IS NULL;
CREATE INDEX IF NOT EXISTS asignaciones_conductor ON asignaciones_operacion(conductor_id, inicio);

-- ----- Exclusividad (V1.2 §3.4): UNA fila por conductor ocupado -----
CREATE TABLE IF NOT EXISTS conductor_ocupacion (
  conductor_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('comida', 'operacion', 'ruta_flex')),
  operacion_id TEXT REFERENCES operaciones(id),
  pedidos INTEGER NOT NULL DEFAULT 0,
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  ruta_id TEXT REFERENCES rutas_flex(id),
  CHECK ((tipo = 'comida' AND operacion_id IS NULL AND ruta_id IS NULL AND pedidos >= 1)
      OR (tipo = 'operacion' AND operacion_id IS NOT NULL AND ruta_id IS NULL AND pedidos = 0)
      OR (tipo = 'ruta_flex' AND ruta_id IS NOT NULL AND operacion_id IS NULL AND pedidos = 0))
);
CREATE UNIQUE INDEX IF NOT EXISTS conductor_ocupacion_operacion ON conductor_ocupacion(operacion_id) WHERE operacion_id IS NOT NULL;
-- Divoox Flex · Fase 2: una ruta (con todos sus paquetes) ocupa al conductor como UNA sola operación.
-- El índice único por ruta_id lo crea el servidor al arrancar (esquemaFlex.ts): aquí rompería la
-- publicación en una base donde la tabla todavía no tiene la columna (schema.sql corre antes).

-- ───────────── Fase 2 · Modelo internacional (18 oct 2026) ─────────────
-- Libro mayor por país y moneda. Cada fila es un movimiento de UN bolsillo; nunca se borra ni se
-- edita: los ajustes dejan filas compensatorias con autor. Bolsillos:
--   prepago      saldo del repartidor para pagar comisiones (nunca negativo, sin retiro)
--   reservado    comisión apartada al aceptar un pedido en efectivo (se cobra o se libera)
--   comisiones   lo que Tumbite cobró (cuenta_id = 'tumbite')
--   punto        fondo prepago de un punto de venta (cuenta_id = 'punto:<id>')
--   deuda_cliente lo que un cliente dejó sin pagar (positivo = debe)
--   directo      informativo: dinero que fue directo del cliente al repartidor o al restaurante
CREATE TABLE IF NOT EXISTS libro (
  id TEXT PRIMARY KEY,
  cuenta_id TEXT NOT NULL,
  bolsillo TEXT NOT NULL CHECK (bolsillo IN ('prepago', 'reservado', 'comisiones', 'punto', 'deuda_cliente', 'directo')),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  concepto TEXT NOT NULL,
  pedido_id TEXT REFERENCES pedidos(id),
  referencia TEXT,
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS libro_cuenta ON libro(cuenta_id, bolsillo, pais, moneda);
CREATE INDEX IF NOT EXISTS libro_pedido ON libro(pedido_id);
CREATE UNIQUE INDEX IF NOT EXISTS libro_referencia_unica ON libro(referencia) WHERE referencia IS NOT NULL;
-- C-RESERVA-VIAJE-DEVUELTA (16 dic 2026): la reparación del reloj busca lo apartado por fecha (desde el
-- corte y de más de 10 minutos), sin recorrer todas las reservas de viajes y comida en cada vuelta.
CREATE INDEX IF NOT EXISTS libro_reservado_fecha ON libro(creado_en) WHERE bolsillo = 'reservado';
-- C-LECTURAS-SALUD: solo el dinero «directo» (cobro en mano): excedentes y comida sin entregar.
CREATE INDEX IF NOT EXISTS libro_directo ON libro(concepto, pedido_id) WHERE bolsillo = 'directo';
-- C-PUNTOS-QUIEN-PAGA: la puesta al día de los puntos entra solo por las tarifas de servicio de viaje.
CREATE INDEX IF NOT EXISTS libro_tarifa_servicio ON libro(concepto, cuenta_id) WHERE concepto = 'tarifa_servicio_viaje' AND bolsillo = 'reservado';

-- Puntos de venta de recargas: compran saldo a Tumbite por adelantado y lo venden en códigos.
CREATE TABLE IF NOT EXISTS puntos_venta (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  usuario_id TEXT REFERENCES usuarios(id),
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS codigos_recarga (
  id TEXT PRIMARY KEY,
  codigo_hash TEXT NOT NULL UNIQUE,
  punto_id TEXT NOT NULL REFERENCES puntos_venta(id),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  estado TEXT NOT NULL DEFAULT 'emitido' CHECK (estado IN ('emitido', 'canjeado', 'anulado')),
  emitido_por TEXT,
  canjeado_por TEXT,
  canjeado_en TEXT,
  anulado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS codigos_recarga_punto ON codigos_recarga(punto_id, estado);
-- Intentos fallidos de canje por repartidor (tope por hora contra adivinar códigos).
CREATE TABLE IF NOT EXISTS intentos_canje (
  usuario_id TEXT PRIMARY KEY,
  fallidos INTEGER NOT NULL DEFAULT 0,
  ultimo_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS recargas (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('codigo', 'stripe')),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'acreditada', 'fallida')),
  referencia TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  acreditada_en TEXT
);
CREATE INDEX IF NOT EXISTS recargas_usuario ON recargas(usuario_id, creado_en);
-- C-LECTURAS-SALUD: solo las recargas pendientes (dos escrituras por recarga con tarjeta: al nacer y al acreditarse).
CREATE INDEX IF NOT EXISTS recargas_pendientes ON recargas(creado_en) WHERE estado = 'pendiente';
-- Cobro directo: un cliente que no paga al recibir deja el pedido cancelado aunque ya iba en camino.
INSERT OR IGNORE INTO transiciones_pedido (desde, hacia, reversion) VALUES ('en_camino', 'cancelado', 0);
-- Soporte cancela un pedido ya listo (el superadmin lo ofrecía y la base lo rechazaba con un error
-- interno; 18 oct 2026). En cobro directo, si el repartidor ya pagó la comida queda la pérdida escrita.
INSERT OR IGNORE INTO transiciones_pedido (desde, hacia, reversion) VALUES ('listo', 'cancelado', 0);

-- Cuentas a las que el cliente le transfiere al repartidor (cobro directo por transferencia). Se
-- muestran con el nombre del beneficiario; un cambio exige la contraseña, queda en el historial,
-- avisa por correo y entra en vigor a las 24 horas (o antes si el equipo la confirma).
CREATE TABLE IF NOT EXISTS cuentas_cobro (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('banco', 'nequi', 'daviplata', 'pago_movil', 'zelle', 'yape', 'plin', 'otro')),
  banco TEXT NOT NULL DEFAULT '',
  titular TEXT NOT NULL,
  identificador TEXT NOT NULL,
  -- 'declarada' = la escribió el repartidor; 'confirmada' = el equipo la revisó (nunca «verificada por el banco»).
  verificacion TEXT NOT NULL DEFAULT 'declarada' CHECK (verificacion IN ('declarada', 'confirmada')),
  activa INTEGER NOT NULL DEFAULT 1,
  activa_desde TEXT NOT NULL DEFAULT (datetime('now')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cuentas_cobro_usuario ON cuentas_cobro(usuario_id, activa);
CREATE TABLE IF NOT EXISTS cuentas_cobro_historial (
  id TEXT PRIMARY KEY,
  cuenta_id TEXT NOT NULL REFERENCES cuentas_cobro(id),
  usuario_id TEXT NOT NULL,
  cambio TEXT NOT NULL,
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Favoritos del cliente (auditoría final, punto 13): restaurantes guardados con el corazón.
CREATE TABLE IF NOT EXISTS favoritos (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, restaurante_id)
);

-- Direcciones guardadas del cliente (auditoría final, punto 14): casa, trabajo… con instrucciones.
CREATE TABLE IF NOT EXISTS direcciones_cliente (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  etiqueta TEXT NOT NULL DEFAULT '',
  direccion TEXT NOT NULL,
  lat REAL,
  lng REAL,
  instrucciones TEXT NOT NULL DEFAULT '',
  entrega TEXT NOT NULL DEFAULT 'puerta' CHECK (entrega IN ('puerta', 'mano')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  usada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS direcciones_cliente_usuario ON direcciones_cliente(usuario_id, usada_en);

-- C-FOTO-PUERTA (15 nov 2026): hasta tres fotos del frente y la puerta por dirección guardada, de
-- afuera hacia adentro. El archivo vive en el almacén privado (puertas/<usuario>/<direccion>/…);
-- la miniatura es la misma clave con «-s». UN SOLO árbol: la llave es (dirección, orden) y la tabla
-- va WITHOUT ROWID. Con `id` como llave y aparte la llave única, cada foto escribía TRES filas en D1
-- (la tabla y dos índices; medido en el recorrido del 15 nov 2026); así escribe una. `id` se queda
-- como columna (lo escriben el servidor y las bases que ya tienen la forma anterior).
CREATE TABLE IF NOT EXISTS direcciones_fotos (
  id TEXT NOT NULL,
  direccion_id TEXT NOT NULL REFERENCES direcciones_cliente(id),
  orden INTEGER NOT NULL CHECK (orden BETWEEN 1 AND 3),
  clave TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (direccion_id, orden)
) WITHOUT ROWID;

-- Cupones (auditoría final, punto 15). Quién los paga (Tumbite o el restaurante) lo fija cada cupón;
-- de fábrica los paga Tumbite (baja su ganancia), decisión de Richard por cupón.
CREATE TABLE IF NOT EXISTS cupones (
  codigo TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('monto', 'porcentaje', 'envio_gratis')),
  valor INTEGER NOT NULL DEFAULT 0,
  descripcion_es TEXT NOT NULL DEFAULT '',
  descripcion_en TEXT NOT NULL DEFAULT '',
  minimo_subtotal INTEGER NOT NULL DEFAULT 0,
  usos_max INTEGER,
  usos_por_cliente INTEGER NOT NULL DEFAULT 1,
  solo_primer_pedido INTEGER NOT NULL DEFAULT 0,
  restaurante_id TEXT REFERENCES restaurantes(id),
  zona_id TEXT,
  destacado INTEGER NOT NULL DEFAULT 0,
  vence_en TEXT,
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS usos_cupon (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  codigo TEXT NOT NULL REFERENCES cupones(codigo),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  descuento INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS usos_cupon_codigo ON usos_cupon(codigo, usuario_id);

-- Restaurante como los grandes (auditoría final, puntos 19 a 21): equipo, festivos y orden de categorías.
CREATE TABLE IF NOT EXISTS miembros_restaurante (
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  rol TEXT NOT NULL DEFAULT 'staff' CHECK (rol IN ('manager', 'staff')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (restaurante_id, usuario_id)
);
-- miembros_restaurante_usuario: retirado el 26 nov 2026 (C-INDICES-SIN-USO; ninguna consulta lo usa, ver apps/servidor/src/indicesRetirados.ts).
-- Una persona pertenece a UN solo equipo (19 oct 2026): la base lo garantiza aunque dos altas lleguen
-- a la vez. Comprobado antes de agregarlo: ninguna persona estaba en dos equipos (producción y pruebas).
CREATE UNIQUE INDEX IF NOT EXISTS miembros_restaurante_una_persona ON miembros_restaurante(usuario_id);
CREATE TABLE IF NOT EXISTS cierres_restaurante (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  fecha TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (restaurante_id, fecha)
);
-- C-LECTURAS-CATALOGO (14 nov 2026): los cierres que vienen (de todos los restaurantes) por fecha,
-- para el listado del catálogo. Una escritura más por cierre (el restaurante lo marca a mano).
CREATE INDEX IF NOT EXISTS cierres_restaurante_fecha ON cierres_restaurante(fecha);

-- Fase 2 · cobro directo (C-COBRO-DIRECTO-LOCAL): el repartidor paga la comida en el mostrador con su
-- propio dinero y registra cuánto pagó y cuánto decía el ticket. Tumbite no financia esa compra.
CREATE TABLE IF NOT EXISTS pagos_local (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  repartidor_id TEXT NOT NULL,
  monto_esperado INTEGER NOT NULL,
  monto_pagado INTEGER NOT NULL CHECK (monto_pagado > 0),
  importe_ticket INTEGER NOT NULL CHECK (importe_ticket > 0),
  metodo TEXT NOT NULL CHECK (metodo IN ('efectivo', 'tarjeta_propia')),
  diferencia_pago INTEGER NOT NULL DEFAULT 0,
  diferencia_ticket INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  confirmado_restaurante_en TEXT,
  confirmado_por TEXT,
  -- Foto del ticket del restaurante (opcional), en el almacén privado de evidencias.
  ticket_clave TEXT
);

-- C-BANDEJA-DINERO (19 oct 2026): incidencias de dinero que nadie debe acreditar ni cerrar solo
-- (por ejemplo, una recarga cuyo monto en Stripe no coincide). Una por referencia.
CREATE TABLE IF NOT EXISTS incidencias_dinero (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  referencia TEXT NOT NULL UNIQUE,
  pedido_id TEXT,
  recarga_id TEXT,
  cuenta_id TEXT,
  pais TEXT,
  moneda TEXT,
  monto_esperado INTEGER,
  monto_recibido INTEGER,
  detalle TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'resuelta')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelta_en TEXT
);
-- Seguimiento de los casos de la bandeja de soporte del cobro en mano. Los casos SALEN de los
-- estados del pedido y del libro (no hay contabilidad aparte); aquí solo vive quién lo lleva, en
-- qué estado está y el historial de lo que hizo soporte. Nada se borra.
CREATE TABLE IF NOT EXISTS casos_dinero (
  clave TEXT PRIMARY KEY,
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'en_revision', 'resuelto')),
  responsable_id TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS casos_dinero_historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clave TEXT NOT NULL,
  accion TEXT NOT NULL,
  nota TEXT NOT NULL DEFAULT '',
  autor_id TEXT NOT NULL,
  idempotencia TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS casos_dinero_historial_clave ON casos_dinero_historial(clave, creado_en);

-- C-ERRORES-VISIBLES (20 oct 2026): cada error no controlado (500) queda escrito con su ruta y su
-- mensaje. Antes solo iba a la consola del momento y no se podía diagnosticar después.
CREATE TABLE IF NOT EXISTS errores_servidor (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  metodo TEXT NOT NULL,
  ruta TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  pila TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS errores_servidor_creado ON errores_servidor(creado_en);

-- Divoox Moto · Fase M1 (28 oct 2026, C-VIAJE-PRECIO-FIJO): tarifa de un servicio de pasajeros por
-- ciudad, versionada (una sola activa; cambiar = cerrar la vieja y abrir otra, nunca editar), y la
-- cotización con PRECIO FIJO que el pasajero acepta al pedir. Montos en la unidad menor, enteros.
CREATE TABLE IF NOT EXISTS tarifas_viaje (
  id TEXT PRIMARY KEY,
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  moneda TEXT NOT NULL,
  base INTEGER NOT NULL CHECK (base >= 0),
  por_km INTEGER NOT NULL CHECK (por_km >= 0),
  por_minuto INTEGER NOT NULL CHECK (por_minuto >= 0),
  minimo INTEGER NOT NULL CHECK (minimo >= 0),
  espera_gratis_s INTEGER NOT NULL CHECK (espera_gratis_s >= 0),
  por_minuto_espera INTEGER NOT NULL CHECK (por_minuto_espera >= 0),
  cancelacion_gratis_s INTEGER NOT NULL CHECK (cancelacion_gratis_s >= 0),
  cargo_cancelacion INTEGER NOT NULL CHECK (cargo_cancelacion >= 0),
  cargo_no_se_presento INTEGER NOT NULL CHECK (cargo_no_se_presento >= 0),
  tope_dinamico_pb INTEGER NOT NULL CHECK (tope_dinamico_pb BETWEEN 10000 AND 30000),
  redondeo INTEGER NOT NULL CHECK (redondeo >= 1),
  cargo_fijo INTEGER NOT NULL DEFAULT 0 CHECK (cargo_fijo >= 0),
  factor_calle_pb INTEGER NOT NULL DEFAULT 13000,
  velocidad_kmh INTEGER NOT NULL DEFAULT 24,
  -- C-CARRO-CATEGORIAS (14 nov 2026): factor de Comfort y de Premium (NULL = la ciudad no la ofrece).
  comfort_pb INTEGER,
  premium_pb INTEGER,
  -- C-VIAJE-PARADAS (14 nov 2026): espera gratis en cada parada intermedia.
  espera_parada_gratis_s INTEGER NOT NULL DEFAULT 120,
  km_maximo INTEGER,
  -- C-PRECIO-ZONA (24 nov 2026): diferencia mínima, en puntos básicos (1000 = 10 %), para que el
  -- precio de la zona reemplace al calculado. NULL = 1000.
  umbral_precio_zona_pb INTEGER,
  -- C-RECARGO-NOCHE (25 nov 2026): recargo de noche en puntos básicos (3000 = +30 %; NULL = sin
  -- recargo) y las horas locales en que empieza y termina la noche (NULL = 21 y 6).
  recargo_noche_pb INTEGER,
  noche_desde_h INTEGER,
  noche_hasta_h INTEGER,
  de_prueba INTEGER NOT NULL DEFAULT 1 CHECK (de_prueba IN (0, 1)),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  motivo TEXT NOT NULL DEFAULT '',
  creada_por TEXT REFERENCES usuarios(id),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrada_en TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS tarifas_viaje_una_activa ON tarifas_viaje(servicio_id, zona_id) WHERE activa = 1;

-- C-PRECIO-ZONA (24 nov 2026, Richard): «etiquetas de ruta». En los pueblos se cobra un precio fijo
-- acostumbrado entre lugares cercanos. El equipo de la ciudad escribe la ruta: desde (la zona entera
-- o un punto con radio) hasta (un punto con radio y su nombre), el precio y, si hay, el de ida y
-- vuelta. El pasajero paga el MENOR entre este precio y el calculado (con el umbral de la tarifa).
-- Nunca se borra: se apaga (activa = 0). Montos en la unidad menor de la moneda de la zona.
CREATE TABLE IF NOT EXISTS rutas_precio_zona (
  id TEXT PRIMARY KEY,
  -- La ciudad se comprueba al guardar (precioZona.ts); sin clave foránea, como `creada_por`, para no
  -- sumar una lectura a cada borrado de ciudad o de cuenta (C-LECTURAS-VUELTA-RUTAS).
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  moneda TEXT NOT NULL,
  desde_lat REAL,
  desde_lng REAL,
  desde_radio_km REAL,
  desde_nombre TEXT,
  hasta_lat REAL NOT NULL,
  hasta_lng REAL NOT NULL,
  hasta_radio_km REAL NOT NULL CHECK (hasta_radio_km > 0),
  hasta_nombre TEXT NOT NULL,
  precio INTEGER NOT NULL CHECK (precio > 0),
  precio_ida_vuelta INTEGER CHECK (precio_ida_vuelta IS NULL OR precio_ida_vuelta > 0),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  -- C-TABULADOR-VIGIA (25 nov 2026): la vía o grupo de la ruta («Vía Mérida»; NULL = sin grupo) y si
  -- su punto es aproximado y hay que revisarlo en el mapa (editar la ruta lo desmarca).
  grupo TEXT,
  revisar INTEGER NOT NULL DEFAULT 0,
  -- Quién del equipo la creó o la cambió (sin clave foránea: no encarece borrar una cuenta; el
  -- detalle de cada cambio queda en auditoria_admin).
  creada_por TEXT,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizada_por TEXT,
  actualizada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS rutas_precio_zona_buscar ON rutas_precio_zona(zona_id, servicio_id) WHERE activa = 1;

-- C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «el deber de ustedes es tomar esos precios y agregárselos al
-- sistema»): lo que propone el Gerente de Zona (o el equipo) en el tabulador de su ciudad. Dentro de la
-- mitad y el doble de lo que cobra la tarifa de la ciudad por esa distancia se aplica solo
-- (`aplicada`, con la ruta y su precio anterior para «Deshacer»); fuera de ese rango espera un toque del
-- superadmin (`pendiente`); sin un punto seguro en el mapa queda en `revisar` y NO se cobra fijo.
CREATE TABLE IF NOT EXISTS tabulador_propuestas (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL CHECK (servicio_id IN ('moto', 'carro')),
  moneda TEXT NOT NULL,
  lugar TEXT NOT NULL,
  grupo TEXT,
  precio INTEGER NOT NULL CHECK (precio > 0),
  lat REAL,
  lng REAL,
  radio_km REAL,
  -- Lo que cobraría la tarifa de la ciudad desde la salida hasta ese punto (NULL sin punto o sin tarifa).
  calculado INTEGER,
  estado TEXT NOT NULL CHECK (estado IN ('aplicada', 'pendiente', 'revisar', 'rechazada', 'deshecha')),
  -- La ruta de `rutas_precio_zona` que tocó y cómo estaba: para «Deshacer» sin adivinar.
  ruta_id TEXT,
  ruta_nueva INTEGER NOT NULL DEFAULT 0 CHECK (ruta_nueva IN (0, 1)),
  precio_anterior INTEGER,
  nota TEXT,
  propuesta_por TEXT NOT NULL,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  decidida_por TEXT,
  decidida_en TEXT,
  motivo TEXT
);
CREATE INDEX IF NOT EXISTS tabulador_propuestas_zona ON tabulador_propuestas(zona_id, creada_en);
CREATE INDEX IF NOT EXISTS tabulador_propuestas_estado ON tabulador_propuestas(estado, creada_en);
-- C-TABULADOR-ENCUESTA (5 dic 2026, Richard: «el Gerente pone los precios, su equipo vota y él
-- aprueba; cuando él aprueba, sale en los precios nuestros»): la encuesta de precios de una zona. El
-- Gerente la crea desde su cuenta con SUS precios; el equipo entra con un enlace y SOLO vota (a favor o en
-- contra, con su precio sugerido). Nadie más puede cambiar un precio: lo aprobado queda en
-- `rutas_precio_zona` y se cobra en la app.
CREATE TABLE IF NOT EXISTS tabulador_encuestas (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  titulo TEXT,
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada')),
  creada_por TEXT NOT NULL,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrada_en TEXT
);
CREATE INDEX IF NOT EXISTS tabulador_encuestas_zona ON tabulador_encuestas(zona_id, creada_en);
-- Cada recorrido (un sector) con los DOS precios que puso el Gerente y su punto en el mapa.
CREATE TABLE IF NOT EXISTS tabulador_encuesta_filas (
  id TEXT PRIMARY KEY,
  encuesta_id TEXT NOT NULL,
  lugar TEXT NOT NULL,
  grupo TEXT,
  precio_moto INTEGER CHECK (precio_moto IS NULL OR precio_moto > 0),
  precio_carro INTEGER CHECK (precio_carro IS NULL OR precio_carro > 0),
  lat REAL,
  lng REAL,
  radio_km REAL,
  -- 1 cuando el Gerente ya la aprobó y sus precios quedaron cobrándose en la app.
  aplicada INTEGER NOT NULL DEFAULT 0 CHECK (aplicada IN (0, 1)),
  aplicada_en TEXT
);
CREATE INDEX IF NOT EXISTS tabulador_encuesta_filas_de ON tabulador_encuesta_filas(encuesta_id, lugar);
-- Un voto por persona (su celular) y por recorrido: puede repetirlo y se queda con el último.
CREATE TABLE IF NOT EXISTS tabulador_encuesta_votos (
  id TEXT PRIMARY KEY,
  fila_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL,
  de_acuerdo INTEGER NOT NULL CHECK (de_acuerdo IN (0, 1)),
  sugerido_moto INTEGER,
  sugerido_carro INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (fila_id, telefono)
);
CREATE INDEX IF NOT EXISTS tabulador_encuesta_votos_fila ON tabulador_encuesta_votos(fila_id);

-- C-TABULADOR-SERVIDOR: la salida de referencia de cada ciudad (Alta Vista en Puerto Ordaz, el casco de
-- El Vigía). Desde ahí se mide la distancia de cada sector y desde ahí rige su precio fijo.
CREATE TABLE IF NOT EXISTS tabulador_salidas (
  zona_id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  radio_km REAL NOT NULL CHECK (radio_km > 0)
);

-- C-TABULADOR-SECTORES (8 dic 2026, Richard: el tabulador de Ciudad Guayana «exacto y serio»): las
-- ciudades que cobran el precio del tabulador TAL CUAL (más caro o más barato que el calculado), en los
-- dos sentidos (salida → sector y sector → salida). Sin fila: la regla de siempre, el menor (C-PRECIO-ZONA).
CREATE TABLE IF NOT EXISTS tabulador_ciudades (
  zona_id TEXT PRIMARY KEY,
  exacto INTEGER NOT NULL DEFAULT 1 CHECK (exacto IN (0, 1)),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-TABULADOR-EXACTO-SERVICIO (14 dic 2026, Richard por Gerencia: la lista de carro de El Vigía «aprobada
-- para que la cargue de emergencia»): el tabulador exacto de UN solo servicio en una ciudad (el carro de
-- El Vigía cobra la ruta tal cual y la moto de la misma ciudad sigue con el menor). Sin fila: lo de la
-- ciudad (`tabulador_ciudades`) o la regla de siempre.
CREATE TABLE IF NOT EXISTS tabulador_exacto_servicio (
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  exacto INTEGER NOT NULL DEFAULT 1 CHECK (exacto IN (0, 1)),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, servicio_id)
);

-- C-LISTA-PRECIOS (14 dic 2026, Richard: «que usted suba un PDF y que se cargue de forma automática por
-- dentro los precios… en tiempo real»): el precio de NOCHE de una ruta fija, cuando la lista lo trae.
-- De noche esa ruta cobra este precio en vez del de día con el recargo de la ciudad.
CREATE TABLE IF NOT EXISTS rutas_precio_noche (
  ruta_id TEXT PRIMARY KEY,
  precio INTEGER NOT NULL CHECK (precio > 0),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-TARIFA-MADRUGADA (17 dic 2026, Richard: «en el día 3 dólares y después de las 12 de la noche 5… que se
-- actualice en tiempo real»): el precio de MADRUGADA de una ruta fija. En la madrugada de la ciudad esa
-- ruta cobra este precio (en vez del de noche o del recargo). Se cambia en el panel, sin publicar código.
CREATE TABLE IF NOT EXISTS rutas_precio_madrugada (
  ruta_id TEXT PRIMARY KEY,
  precio INTEGER NOT NULL CHECK (precio > 0),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-TARIFA-MADRUGADA: la madrugada de una ciudad y un servicio: sus horas (de 0 a 5 por defecto) y su
-- recargo en puntos básicos (NULL = en la madrugada cobra la noche de siempre). Fuera de la tarifa
-- versionada a propósito: una tarifa nueva nunca la borra. Sin fila: la noche de siempre.
CREATE TABLE IF NOT EXISTS tarifas_madrugada (
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  recargo_pb INTEGER CHECK (recargo_pb IS NULL OR recargo_pb BETWEEN 0 AND 20000),
  desde_h INTEGER NOT NULL DEFAULT 0 CHECK (desde_h BETWEEN 0 AND 23),
  hasta_h INTEGER NOT NULL DEFAULT 5 CHECK (hasta_h BETWEEN 0 AND 23),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, servicio_id)
);

-- C-TABULADOR-NUCLEO (17 dic 2026): con el tabulador exacto, el grupo de la hoja que es la ciudad misma
-- («Carreras cortas» en El Vigía): sus lugares cuentan como el núcleo. Sin fila: solo el centro.
CREATE TABLE IF NOT EXISTS tabulador_nucleo (
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  grupo TEXT NOT NULL,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, servicio_id)
);

-- C-LISTA-PRECIOS: cada lista subida y aplicada (quién, cuándo, el antes y el después de cada ruta y la
-- tarifa de antes), para el historial y el botón de volver a la anterior. Nunca se borra.
CREATE TABLE IF NOT EXISTS tabulador_cargas (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL CHECK (servicio_id IN ('moto', 'carro')),
  actor_id TEXT NOT NULL,
  archivo TEXT,
  filas_json TEXT NOT NULL,
  tarifa_antes_id TEXT,
  tarifa_nueva_id TEXT,
  estado TEXT NOT NULL DEFAULT 'aplicada' CHECK (estado IN ('aplicada', 'revertida')),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  revertida_por TEXT,
  revertida_en TEXT
);
CREATE INDEX IF NOT EXISTS tabulador_cargas_zona ON tabulador_cargas(zona_id, servicio_id, creada_en);

-- C-LUGARES-PROPIOS (27 nov 2026, Richard): los lugares que la ciudad conoce por su nombre y que Google
-- no tiene o pone mal («KM 9», «Pedeca»). El equipo los carga en el panel: nombre, otros nombres (JSON,
-- «km9», «kilómetro 9»), el punto puesto a mano en el mapa y, si tiene, la ruta del tabulador que da su
-- precio. El buscador de destino los pone primero, solo en su ciudad. Nunca se borran: se apagan.
-- C-SECTOR-EN-OFERTA (16 dic 2026): el barrio que dio Google para una celda de unos 110 m (lat y lng
-- con tres decimales), para no pagarlo dos veces. Sin personas: solo el punto redondeado y el barrio.
-- También cuenta las llamadas del día (tope en sectorPunto.ts).
CREATE TABLE IF NOT EXISTS sectores_google (
  celda TEXT PRIMARY KEY,
  zona_id TEXT,
  sector TEXT,
  localidad TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS sectores_google_dia ON sectores_google(creado_en);

CREATE TABLE IF NOT EXISTS lugares_propios (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  otros_nombres TEXT NOT NULL DEFAULT '[]',
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
  ruta_id TEXT,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS lugares_propios_ciudad ON lugares_propios(zona_id) WHERE activo = 1;

-- C-ESTOY-AQUI (27 nov 2026): medir los lugares propios en la calle. El equipo crea una tarea de
-- medición (lugares de UNA ciudad) y la asigna a conductores; el conductor toca «Estoy aquí» en cada
-- lugar y la medición queda pendiente. Nada cambia sin que el equipo la apruebe en el panel.
CREATE TABLE IF NOT EXISTS mediciones_tareas (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  titulo TEXT NOT NULL,
  nota TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada')),
  creada_por TEXT,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrada_por TEXT,
  cerrada_en TEXT
);
CREATE INDEX IF NOT EXISTS mediciones_tareas_ciudad ON mediciones_tareas(zona_id, estado);
CREATE TABLE IF NOT EXISTS mediciones_tarea_lugares (
  tarea_id TEXT NOT NULL,
  lugar_id TEXT NOT NULL,
  orden INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tarea_id, lugar_id)
);
CREATE TABLE IF NOT EXISTS mediciones_tarea_asignados (
  tarea_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  asignado_por TEXT,
  asignado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tarea_id, conductor_id)
);
CREATE INDEX IF NOT EXISTS mediciones_asignados_conductor ON mediciones_tarea_asignados(conductor_id);
CREATE TABLE IF NOT EXISTS mediciones_lugar (
  id TEXT PRIMARY KEY,
  tarea_id TEXT NOT NULL,
  lugar_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
  precision_m REAL NOT NULL CHECK (precision_m > 0 AND precision_m <= 15),
  tomada_en TEXT NOT NULL,
  recibida_en TEXT NOT NULL DEFAULT (datetime('now')),
  antes_lat REAL NOT NULL,
  antes_lng REAL NOT NULL,
  distancia_m INTEGER NOT NULL CHECK (distancia_m >= 0),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  revisada_por TEXT,
  revisada_en TEXT,
  motivo TEXT
);
CREATE INDEX IF NOT EXISTS mediciones_lugar_tarea ON mediciones_lugar(tarea_id, estado);
-- C-TRES-FOTOS (Richard, 27 nov 2026): las tres fotos obligatorias de cada medición (entrada o fachada,
-- letrero o algo reconocible, vista desde la calle), tomadas con la cámara y cada una con su hora y su
-- GPS. Volver a tomar una la reemplaza. C-FOTOS-PUBLICAS: al aprobar la medición pasan a públicas
-- («Así se ve el lugar» en la app de clientes y en Driver); el equipo puede quitar cualquiera.
CREATE TABLE IF NOT EXISTS mediciones_fotos (
  id TEXT PRIMARY KEY,
  medicion_id TEXT NOT NULL,
  lugar_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'letrero', 'calle')),
  clave TEXT NOT NULL,
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
  precision_m REAL,
  tomada_en TEXT NOT NULL,
  recibida_en TEXT NOT NULL DEFAULT (datetime('now')),
  publica INTEGER NOT NULL DEFAULT 0 CHECK (publica IN (0, 1)),
  quitada_por TEXT,
  quitada_en TEXT,
  UNIQUE (medicion_id, tipo)
);
CREATE INDEX IF NOT EXISTS mediciones_fotos_lugar ON mediciones_fotos(lugar_id, publica);
CREATE INDEX IF NOT EXISTS mediciones_fotos_conductor ON mediciones_fotos(conductor_id);
CREATE INDEX IF NOT EXISTS mediciones_lugar_conductor ON mediciones_lugar(conductor_id);

CREATE TABLE IF NOT EXISTS cotizaciones_viaje (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  tarifa_id TEXT NOT NULL REFERENCES tarifas_viaje(id),
  origen_lat REAL NOT NULL, origen_lng REAL NOT NULL, origen_direccion TEXT NOT NULL,
  destino_lat REAL NOT NULL, destino_lng REAL NOT NULL, destino_direccion TEXT NOT NULL,
  distancia_m INTEGER NOT NULL CHECK (distancia_m >= 0),
  duracion_s INTEGER NOT NULL CHECK (duracion_s >= 0),
  multiplicador_pb INTEGER NOT NULL DEFAULT 10000,
  desglose_json TEXT NOT NULL,
  -- Copia de la tarifa con que se cotizó: la espera y la cancelación usan ESA, aunque cambie después.
  tarifa_json TEXT NOT NULL DEFAULT '{}',
  total INTEGER NOT NULL CHECK (total >= 0),
  moneda TEXT NOT NULL,
  vence_en TEXT NOT NULL,
  usada_en TEXT,
  operacion_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-VIAJE-PARADAS (14 nov 2026): las paradas intermedias cotizadas, en orden ([{lat,lng,direccion}]).
  paradas_json TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS cotizaciones_viaje_cliente ON cotizaciones_viaje(cliente_id, creado_en);

-- C-VIAJE-PARADAS (14 nov 2026, todos los países): paradas intermedias de un viaje, como «Agregar
-- parada» de Uber y DiDi. Nacen con el viaje (de la cotización) y el pasajero las puede cambiar
-- mientras el viaje no termine; el conductor marca cuándo llega y cuándo sigue (la espera de más se
-- cobra por minuto). Una parada quitada se queda como historia.
CREATE TABLE IF NOT EXISTS paradas_viaje (
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  orden INTEGER NOT NULL CHECK (orden BETWEEN 1 AND 99),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  direccion TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_parada', 'visitada', 'quitada')),
  llego_en TEXT,
  salio_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (operacion_id, orden)
);

-- C-VIAJE-PARADAS: cada cambio de paradas hecho con el viaje ya pedido (quién, qué precio había y
-- cuál quedó). El precio lo calcula siempre el servidor con la tarifa copiada en la cotización.
CREATE TABLE IF NOT EXISTS cambios_viaje (
  id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  actor TEXT NOT NULL CHECK (actor IN ('cliente', 'conductor', 'soporte')),
  actor_id TEXT REFERENCES usuarios(id),
  total_antes INTEGER NOT NULL,
  total_despues INTEGER NOT NULL,
  paradas_json TEXT NOT NULL DEFAULT '[]',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CAMBIAR-DESTINO (2 dic 2026): 'paradas' o 'destino'; con destino, de dónde a dónde (JSON).
  -- Llegan a la base de producción por COLUMNAS (esquema.ts).
  tipo TEXT NOT NULL DEFAULT 'paradas',
  destino_json TEXT
);
CREATE INDEX IF NOT EXISTS cambios_viaje_operacion ON cambios_viaje(operacion_id);

-- C-MOVER-RECOGIDA (9 dic 2026): cada «Llamar» del viaje (número oculto), para auditar el viaje.
CREATE TABLE IF NOT EXISTS llamadas_viaje (
  id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  de_usuario TEXT NOT NULL REFERENCES usuarios(id),
  de_rol TEXT NOT NULL CHECK (de_rol IN ('cliente', 'conductor')),
  estado TEXT NOT NULL,
  estado_viaje TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS llamadas_viaje_operacion ON llamadas_viaje(operacion_id);

-- C-SMS-RESPALDO-VIAJE (16 dic 2026, Richard por Gerencia): el SMS de respaldo al pasajero que no tiene
-- avisos activos (el conductor le escribió o marcó «Llegué» y el aviso no llegó a ningún teléfono). Una
-- fila por viaje y motivo: la llave reserva el envío ANTES de mandarlo (nunca dos por el mismo motivo)
-- y la cuenta por persona en 24 h es el freno diario. El texto y el resultado van en sms_enviados.
CREATE TABLE IF NOT EXISTS sms_respaldo_viaje (
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  motivo TEXT NOT NULL CHECK (motivo IN ('mensaje', 'llego')),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  enviado INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (operacion_id, motivo)
);
CREATE INDEX IF NOT EXISTS sms_respaldo_viaje_persona ON sms_respaldo_viaje(usuario_id, creado_en);

-- C-PIN-MATA-MAPA (8 dic 2026, orden de Richard, todos los países): dónde empezó de verdad un viaje
-- de pasajeros y a qué distancia del punto marcado. Con el PIN correcto del pasajero el viaje
-- empieza a cualquier distancia (el PIN prueba que el conductor está con la persona correcta). Si
-- empieza a más de 1 km, el precio se recalcula desde el punto real con la tarifa del viaje y el
-- pasajero lo acepta en su app antes de empezar (precio_estado). Una fila por viaje.
CREATE TABLE IF NOT EXISTS inicios_viaje (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  lat REAL,
  lng REAL,
  distancia_recogida_m INTEGER,
  con_pin INTEGER NOT NULL DEFAULT 0,
  precio_estado TEXT CHECK (precio_estado IN ('pendiente', 'aceptado', 'rechazado')),
  propuesta_lat REAL,
  propuesta_lng REAL,
  propuesta_distancia_m INTEGER,
  total_antes INTEGER,
  total_nuevo INTEGER,
  desglose_json TEXT,
  ruta_distancia_m INTEGER,
  ruta_duracion_s INTEGER,
  ruta_fuente TEXT,
  iniciado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-PIN-CON-SALIDA (20 dic 2026, orden de Richard, todos los países): cada vez que el conductor
-- escribe un código que no coincide queda aquí lo que escribió, el código que valía en ese momento y
-- a qué se parece (un dígito, dígitos cruzados, un código anterior, el de otro viaje del pasajero).
-- Antes solo había un contador y nadie podía saber por qué falló un código (caso de El Vigía del 20 dic).
CREATE TABLE IF NOT EXISTS intentos_codigo_viaje (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  escrito TEXT NOT NULL,
  codigo_vigente TEXT NOT NULL,
  parecido TEXT NOT NULL DEFAULT 'otro',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS intentos_codigo_viaje_operacion ON intentos_codigo_viaje(operacion_id);

-- C-PIN-CON-SALIDA: «Ya estoy con mi conductor». El pasajero confirma desde su app que va con ese
-- conductor y el viaje empieza sin código. Una fila por viaje; vale solo para el conductor anotado.
CREATE TABLE IF NOT EXISTS abordajes_confirmados (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  confirmado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard, todos los países): el código del viaje es una
-- opción que el cliente enciende en su perfil, como «Verify your rides» de Uber. Sin fila = apagado
-- (así nacen las cuentas y así quedaron las que ya existían). modo: 'siempre' o 'noche' (9 p. m. a
-- 6 a. m. en la hora de la ciudad del viaje). Se borra con la cuenta.
CREATE TABLE IF NOT EXISTS codigo_viaje_cliente (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  modo TEXT NOT NULL CHECK (modo IN ('siempre', 'noche')),
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-VIAJE-SIN-PIN: «No estoy en el vehículo». El pasajero avisa desde su app que el viaje empezó sin
-- él. Una fila por viaje: queda para el equipo (alerta antifraude) y el dinero de Divoox de ese viaje
-- (regalo, Saldo Divoox, promociones) va a revisión en vez de pagarse solo.
CREATE TABLE IF NOT EXISTS reportes_no_abordo (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT REFERENCES usuarios(id),
  reportado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, todos los países): el cobro de un viaje que no sale solo
-- (empezó lejos sin el sí del pasajero, o el pasajero avisó que no iba). Una fila por viaje. Mientras
-- esté «pendiente» no se captura la tarjeta, no se acredita al conductor y la comisión sigue apartada.
CREATE TABLE IF NOT EXISTS cobros_viaje_revision (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  metodo_pago TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto >= 0),
  moneda TEXT NOT NULL,
  motivos TEXT NOT NULL DEFAULT '[]',
  detalle TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
  -- La decisión que está en marcha: el viaje sigue «pendiente» hasta que todo el dinero se movió. Una vez
  -- que empezó un rechazo solo se puede terminar ese rechazo (la tarjeta ya pudo volver al pasajero).
  decision TEXT CHECK (decision IN ('aprobar', 'rechazar')),
  -- Desde cuándo la está moviendo alguien (vence sola si el proceso se cayó).
  decidiendo_en TEXT,
  nota TEXT NOT NULL DEFAULT '',
  resuelto_por TEXT,
  resuelto_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cobros_viaje_revision_estado ON cobros_viaje_revision(estado, creado_en);

-- C-LLEGUE-LEJOS (9 dic 2026, orden de Richard, todos los países): «Llegué» se puede tocar aunque el
-- GPS diga que el conductor está lejos del punto (un GPS del pasajero metido en un monte, un campus).
-- Aquí queda dónde lo tocó y a qué distancia. Si fue a más de 300 m y el viaje NO empieza con el
-- PIN, el cobro por cancelación o «no se presentó» no sale solo: queda aquí para revisión del equipo
-- (cargo_estado 'revision'). Una fila por viaje.
CREATE TABLE IF NOT EXISTS llegadas_viaje (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  lat REAL,
  lng REAL,
  distancia_m INTEGER,
  precision_m INTEGER,
  lejos INTEGER NOT NULL DEFAULT 0,
  cargo_motivo TEXT CHECK (cargo_motivo IN ('cancelacion', 'no_se_presento')),
  cargo_monto INTEGER,
  cargo_moneda TEXT,
  cargo_estado TEXT CHECK (cargo_estado IN ('revision', 'cobrado', 'perdonado')),
  -- C-LLEGUE-LEJOS-HONESTO: desde cuándo corre la espera de verdad cuando «Llegué» fue lejos (el
  -- pasajero confirmó que lo ve, o el GPS del conductor ya lo puso en el punto). NULL = todavía no.
  en_punto_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-VIAJE-SIN-SENAL (12 dic 2026, orden de Richard, todos los países y servicios con conductor): cada
-- paso del viaje (llegué, iniciar, terminar, no se presentó) que la app guardó sin conexión y mandó
-- cuando volvió la señal. Guarda la lectura del GPS de ESE momento (con su precisión), a cuántos
-- metros quedó del punto, cuánto tardó en llegar y si la lectura servía. Es lo que revisa el equipo.
CREATE TABLE IF NOT EXISTS pasos_sin_senal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  conductor_id TEXT NOT NULL,
  paso TEXT NOT NULL CHECK (paso IN ('llegue', 'iniciar', 'terminar', 'no-se-presento')),
  lat REAL,
  lng REAL,
  precision_m INTEGER,
  distancia_m INTEGER,
  demora_s INTEGER NOT NULL,
  calidad TEXT NOT NULL CHECK (calidad IN ('ok', 'sin_lectura', 'lectura_vieja', 'simulada')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pasos_sin_senal_operacion ON pasos_sin_senal(operacion_id);

-- C-CARRO-DINAMICA (14 nov 2026, todos los países): el multiplicador de la tarifa dinámica de un
-- servicio en una ciudad. UNA fila por servicio y ciudad; el reloj la escribe SOLO cuando el
-- multiplicador cambia (nunca por mirar), y el equipo puede fijarla a mano por un rato o apagarla.
CREATE TABLE IF NOT EXISTS dinamica_zona (
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  multiplicador_pb INTEGER NOT NULL DEFAULT 10000 CHECK (multiplicador_pb BETWEEN 10000 AND 30000),
  demanda INTEGER NOT NULL DEFAULT 0,
  oferta INTEGER NOT NULL DEFAULT 0,
  modo TEXT NOT NULL DEFAULT 'auto' CHECK (modo IN ('auto', 'manual', 'apagada')),
  -- Hasta cuándo vale el multiplicador: lo fijado a mano (después vuelve a automático) o el recargo
  -- automático (el reloj lo renueva mientras siga la demanda; si el reloj se para, el recargo se cae solo).
  vale_hasta TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (servicio_id, zona_id)
);

-- Divoox Moto · M2 (28 oct 2026): lo que el pasajero debe por cancelar tarde o no presentarse en un
-- viaje en efectivo. No se puede cobrar en el momento: se suma a su siguiente viaje (como Namma
-- Yatri). Una sola deuda por viaje y motivo.
-- C-PAGO-MOVIL-VIAJE (13 nov 2026, Venezuela): el pasajero paga por pago móvil a la cuenta del
-- conductor y el conductor confirma en su app si le llegó (confirmación MANUAL: nunca «verificado por
-- el banco»). Si no le llegó, se abre un caso en la bandeja de dinero. La comisión sale igual del prepago.
CREATE TABLE IF NOT EXISTS viajes_pago_movil (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('recibido', 'no_recibido')),
  referencia TEXT NOT NULL DEFAULT '',
  monto INTEGER,
  moneda TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-PAGO-DIVIDIDO (30 nov 2026, todos los países con pago en mano): el conductor confirma la parte en
-- efectivo de un viaje («sí me pagó» o «no me pagó»), igual que el Pago Móvil. Una fila por viaje.
-- «no_recibido» abre un caso del equipo; el pago del conductor no se toca mientras se revisa.
CREATE TABLE IF NOT EXISTS viajes_efectivo (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('recibido', 'no_recibido')),
  monto INTEGER,
  moneda TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deudas_pasajero (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  motivo TEXT NOT NULL CHECK (motivo IN ('cancelacion', 'no_se_presento')),
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'cobrada', 'perdonada')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelta_en TEXT,
  -- El viaje en el que se cobró (M7): se suma a la cuenta final de ese viaje.
  cobrada_en TEXT,
  UNIQUE (operacion_id, motivo)
);
CREATE INDEX IF NOT EXISTS deudas_pasajero_cliente ON deudas_pasajero(cliente_id, estado);

-- Divoox Moto · M6 (28 oct 2026): seguridad del viaje. Cada toque del botón de emergencia queda
-- aquí (con la ubicación) y le llega al equipo; el enlace para compartir el viaje se guarda solo
-- como huella (nunca el código) y deja de servir cuando el viaje termina.
CREATE TABLE IF NOT EXISTS emergencias_viaje (
  id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  actor_id TEXT NOT NULL REFERENCES usuarios(id),
  rol TEXT NOT NULL CHECK (rol IN ('pasajero', 'conductor')),
  lat REAL, lng REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  atendida_en TEXT,
  atendida_por TEXT REFERENCES usuarios(id),
  nota TEXT NOT NULL DEFAULT '',
  -- C-PANICO-PREGUNTA (16 dic 2026): lo que respondió la persona a «¿Estás bien?» ('bien' | 'ayuda'),
  -- cuántas veces tocó el botón en ese viaje (5 minutos = un caso), cuándo subió a rojo y cómo se cerró.
  respuesta TEXT,
  respondida_en TEXT,
  toques INTEGER NOT NULL DEFAULT 1,
  ultimo_toque_en TEXT,
  escalada_en TEXT,
  cierre TEXT,
  -- C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026): lo mismo que en incidentes_repartidor.
  en_curso INTEGER,
  tomada_en TEXT,
  tomada_por TEXT,
  abrio_llamada INTEGER,
  no_contesta_en TEXT,
  no_contesta_por TEXT,
  -- C-EMERGENCIA-UBICACION-CON-HORA (26 dic 2026): de cuándo es lat/lng (vacío = hora desconocida).
  ubicacion_en TEXT
);
CREATE INDEX IF NOT EXISTS emergencias_viaje_abiertas ON emergencias_viaje(atendida_en, creado_en);

-- C-PANICO-ALERTAS-ZONA (16 dic 2026, Richard por Gerencia): las alertas de pánico de la ciudad van a
-- quien tiene el permiso panico.zona Y las aceptó él mismo desde su panel (nunca un número sin permiso
-- de su dueño). Una fila por persona: el Gerente de Zona ('gerente', id del agente) o su Gerente de
-- Operaciones ('operaciones', id de gerentes_operaciones). El correo es opcional (el de Operaciones
-- no tiene otro). Mirar no escribe: solo el interruptor.
CREATE TABLE IF NOT EXISTS panico_alertas_zona (
  sujeto_tipo TEXT NOT NULL CHECK (sujeto_tipo IN ('gerente', 'operaciones')),
  sujeto_id TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 0 CHECK (activo IN (0, 1)),
  correo TEXT,
  aceptado_en TEXT,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (sujeto_tipo, sujeto_id)
);
-- A quién se avisó de cada pánico, por qué canal y si llegó (lo ve la tarjeta del caso). El estado
-- del WhatsApp lo sube el aviso de entrega de Meta (enviado → entregado → leído, o fallido).
CREATE TABLE IF NOT EXISTS panico_avisos (
  id TEXT PRIMARY KEY,
  emergencia_id TEXT NOT NULL,
  sujeto_tipo TEXT NOT NULL,
  sujeto_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('whatsapp', 'sms', 'correo', 'panel')),
  estado TEXT NOT NULL CHECK (estado IN ('enviado', 'entregado', 'leido', 'fallido', 'omitido')),
  motivo TEXT,
  referencia TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS panico_avisos_emergencia ON panico_avisos(emergencia_id);
CREATE INDEX IF NOT EXISTS panico_avisos_referencia ON panico_avisos(referencia);
CREATE TABLE IF NOT EXISTS viajes_compartidos (
  huella TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  creado_por TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Divoox Moto · M8 (28 oct 2026): cada lado califica al otro al terminar el viaje (como Uber e
-- inDrive). Una sola calificación por lado y viaje. La del pasajero cuenta en el promedio del
-- conductor junto con las de Comida.
CREATE TABLE IF NOT EXISTS calificaciones_viaje (
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  de TEXT NOT NULL CHECK (de IN ('pasajero', 'conductor')),
  autor_id TEXT NOT NULL REFERENCES usuarios(id),
  estrellas INTEGER NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
  comentario TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (operacion_id, de)
);

-- Flex · C-FLEX-TASA (28 oct 2026, Venezuela): la tasa del día (bolívares por dólar). Una fila por
-- día y fuente: «bcv» (la oficial, leída de su página pública) o la de una empresa («empresa:<id>»).
CREATE TABLE IF NOT EXISTS tasas_cambio (
  pais TEXT NOT NULL,
  fecha TEXT NOT NULL,
  fuente TEXT NOT NULL,
  tasa REAL NOT NULL CHECK (tasa > 0),
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pais, fecha, fuente)
);

-- C-TASA-MODOS (14 nov 2026, Venezuela): cómo sale la tasa de referencia de cada país. Una fila por
-- país; sin fila, «oficial» (la del Banco Central, automática). «flotante» = la oficial más
-- `ajuste_pct` (tope ±30 %); «fija» = `tasa_fija`, que no vence hasta que el equipo la cambie.
CREATE TABLE IF NOT EXISTS tasas_modo (
  pais TEXT PRIMARY KEY,
  modo TEXT NOT NULL DEFAULT 'oficial' CHECK (modo IN ('oficial', 'flotante', 'fija')),
  ajuste_pct REAL CHECK (ajuste_pct IS NULL OR (ajuste_pct >= -30 AND ajuste_pct <= 30)),
  tasa_fija REAL CHECK (tasa_fija IS NULL OR tasa_fija > 0),
  cambiado_por TEXT,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tiendas · C-TIENDAS-CATALOGO (28 oct 2026, todos los países): la FICHA del producto (una vez) y la
-- OFERTA de cada tienda (precio, si hay, existencias, pasillo), como DoorDash, Uber Eats, Rappi e
-- Instacart. Hoy cada comercio es su propia tienda; la ficha queda lista para cadenas. Nunca se borra
-- un producto: se agota (`disponible = 0` o `agotado_hasta`).
CREATE TABLE IF NOT EXISTS catalogo_productos (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES restaurantes(id),
  sku TEXT NOT NULL,
  codigo_barras TEXT NOT NULL DEFAULT '',
  nombre_es TEXT NOT NULL DEFAULT '',
  nombre_en TEXT NOT NULL DEFAULT '',
  marca TEXT NOT NULL DEFAULT '',
  tamano REAL,
  unidad_tamano TEXT NOT NULL DEFAULT 'each',
  unidades INTEGER NOT NULL DEFAULT 1 CHECK (unidades >= 1),
  categoria1 TEXT NOT NULL,
  categoria2 TEXT NOT NULL DEFAULT '',
  imagen TEXT NOT NULL DEFAULT '',
  descripcion TEXT NOT NULL DEFAULT '',
  vendido_por TEXT NOT NULL DEFAULT 'each' CHECK (vendido_por IN ('each', 'weight')),
  peso_promedio REAL,
  unidad_peso TEXT NOT NULL DEFAULT '',
  restriccion TEXT NOT NULL DEFAULT '' CHECK (restriccion IN ('', 'alcohol', 'tobacco', 'otc_medicine', 'prescription')),
  abv REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (comercio_id, sku)
);
-- catalogo_productos_barras: retirado el 26 nov 2026 (C-INDICES-SIN-USO; ninguna consulta lo usa, ver apps/servidor/src/indicesRetirados.ts).
CREATE INDEX IF NOT EXISTS catalogo_productos_categoria ON catalogo_productos(comercio_id, categoria1);
CREATE TABLE IF NOT EXISTS catalogo_ofertas (
  comercio_id TEXT NOT NULL REFERENCES restaurantes(id),
  producto_id TEXT NOT NULL REFERENCES catalogo_productos(id),
  precio INTEGER NOT NULL CHECK (precio >= 0),
  precio_oferta INTEGER CHECK (precio_oferta IS NULL OR precio_oferta >= 0),
  disponible INTEGER NOT NULL DEFAULT 1 CHECK (disponible IN (0, 1)),
  existencias INTEGER CHECK (existencias IS NULL OR existencias >= 0),
  pasillo TEXT NOT NULL DEFAULT '',
  agotado_hasta TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (comercio_id, producto_id)
);
-- C-QRBOTT-SYNC (29 nov 2026): de dónde salió cada producto de una tienda que se conecta con su sistema
-- (hoy QRBott). Sin fila = lo cargó la tienda en Divoox. `externo_id` es el id del producto en el otro
-- sistema: la sincronización actualiza por él y nunca duplica.
CREATE TABLE IF NOT EXISTS catalogo_origen (
  producto_id TEXT PRIMARY KEY REFERENCES catalogo_productos(id),
  comercio_id TEXT NOT NULL REFERENCES restaurantes(id),
  origen TEXT NOT NULL CHECK (origen IN ('qrbott')),
  externo_id TEXT NOT NULL,
  sincronizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (comercio_id, origen, externo_id)
);
-- C-QRBOTT-SYNC: la conexión de una tienda con su sistema (hoy QRBott). La llave vive en
-- claves_restaurante (solo su huella); aquí, el estado y la última sincronización que ve el equipo.
CREATE TABLE IF NOT EXISTS conexiones_comercio (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  sistema TEXT NOT NULL CHECK (sistema IN ('qrbott')),
  estado TEXT NOT NULL DEFAULT 'esperando' CHECK (estado IN ('esperando', 'conectada', 'desconectada')),
  clave_id TEXT REFERENCES claves_restaurante(id),
  tienda_externa_id TEXT,
  productos INTEGER NOT NULL DEFAULT 0,
  ultima_sync_en TEXT,
  ultimo_resumen TEXT,
  ultimo_error TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (restaurante_id, sistema)
);
-- C-CATALOGO-FOTO (29 nov 2026): lo gastado al leer productos con IA (millonésimas de dólar), por día
-- y por tienda. El tope del día se mira ANTES de cada llamada.
CREATE TABLE IF NOT EXISTS catalogo_ia_gasto (
  dia TEXT NOT NULL,
  comercio_id TEXT NOT NULL,
  microdolares INTEGER NOT NULL DEFAULT 0,
  llamadas INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, comercio_id)
);

-- C-PERMISO-IA-COMERCIO (22 dic 2026, Apple 5.1.2(i)): el «sí» o el «no» de cada comercio a que la
-- foto de su menú o de su lista de precios la lea un proveedor de inteligencia artificial. Sin un
-- «sí» guardado, el servidor no manda la foto. Se borra con la cuenta del dueño.
CREATE TABLE IF NOT EXISTS comercio_permiso_ia (
  restaurante_id TEXT PRIMARY KEY,
  acepto INTEGER NOT NULL,
  usuario_id TEXT NOT NULL DEFAULT '',
  texto_version TEXT NOT NULL DEFAULT '',
  decidido_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-VIAJE-TARJETA (29 oct 2026), como Uber: el viaje con tarjeta se AUTORIZA al pedir por el precio
-- fijo y se CAPTURA al terminar (nunca más de lo autorizado). Cancelar libera la autorización o cobra
-- solo el cargo. La propina después del viaje es un cobro aparte con la tarjeta guardada.
CREATE TABLE IF NOT EXISTS cobros_viaje (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  stripe_pago TEXT NOT NULL,
  autorizado INTEGER NOT NULL DEFAULT 0 CHECK (autorizado >= 0),
  capturado INTEGER,
  propina INTEGER NOT NULL DEFAULT 0 CHECK (propina >= 0),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'autorizado', 'capturado', 'anulado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-CONCILIACION-VIAJES (16 nov 2026): la conciliación diaria de viajes con tarjeta lee solo las filas
-- del día, por estos dos índices (el segundo solo guarda los viajes con tarjeta ya terminados).
CREATE INDEX IF NOT EXISTS cobros_viaje_dia ON cobros_viaje(actualizado_en);
CREATE INDEX IF NOT EXISTS viajes_tarjeta_terminados ON viajes(terminado_en)
  WHERE metodo_pago = 'tarjeta' AND estado = 'terminado';

-- C-IDENTIDAD-UNICA (29 oct 2026, pedido de Richard): correos y teléfonos de cuentas cerradas por mala
-- conducta. Quien se registre con uno de ellos (escrito de cualquier forma) no entra. Nunca se borra.
CREATE TABLE IF NOT EXISTS bloqueos_identidad (
  tipo TEXT NOT NULL CHECK (tipo IN ('correo', 'telefono')),
  valor TEXT NOT NULL,
  usuario_origen TEXT REFERENCES usuarios(id),
  motivo TEXT NOT NULL DEFAULT '',
  creado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tipo, valor)
);

-- C-KYC-AUTO (29 oct 2026): la huella de la cara (128 números) de cada repartidor verificado por el motor
-- y la de las cuentas cerradas por mala conducta, para reconocer a quien vuelve con otro correo. Solo la
-- huella, nunca la foto; se borra al cerrar la cuenta salvo que se haya cerrado por mala conducta.
CREATE TABLE IF NOT EXISTS huellas_caras (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  huella_json TEXT NOT NULL,
  mala_conducta INTEGER NOT NULL DEFAULT 0,
  creada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS huellas_caras_mala ON huellas_caras(mala_conducta);

-- C-ENVIOS (30 oct 2026), como Uber Courier: el paquete de un envío de persona a persona (va sobre el
-- motor de viajes). Quien recibe tiene un PIN de entrega; el conductor toma la foto al recogerlo.
CREATE TABLE IF NOT EXISTS envios_persona (
  operacion_id TEXT PRIMARY KEY REFERENCES operaciones(id),
  descripcion TEXT NOT NULL,
  valor_declarado INTEGER NOT NULL CHECK (valor_declarado >= 0),
  destinatario_nombre TEXT NOT NULL,
  destinatario_telefono TEXT NOT NULL,
  pin_entrega TEXT NOT NULL CHECK (length(pin_entrega) = 4),
  intentos_pin INTEGER NOT NULL DEFAULT 0,
  foto_recogida TEXT,
  recogido_en TEXT,
  entregado_en TEXT
);

-- C-VIAJE-PROGRAMADO (14 nov 2026, todos los países): un viaje o envío reservado para más tarde,
-- como Uber Reserve. El id es el de la operación que nacerá a la hora de buscar conductor (la
-- cotización ya apunta a él: el precio queda fijo). El reloj lee solo las pendientes por el índice
-- parcial y no escribe nada si ninguna vence. programado_para va en UTC (formato de datetime()).
CREATE TABLE IF NOT EXISTS viajes_programados (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  cotizacion_id TEXT NOT NULL REFERENCES cotizaciones_viaje(id),
  servicio_id TEXT NOT NULL,
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  programado_para TEXT NOT NULL,
  metodo_pago TEXT NOT NULL,
  metodo_pago_ref TEXT,
  paquete_json TEXT,
  estado TEXT NOT NULL DEFAULT 'programado' CHECK (estado IN ('programado', 'activado', 'cancelado', 'fallido')),
  motivo TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT
);
CREATE INDEX IF NOT EXISTS viajes_programados_vencen ON viajes_programados(programado_para) WHERE estado = 'programado';
CREATE INDEX IF NOT EXISTS viajes_programados_cliente ON viajes_programados(cliente_id, estado);

-- C-CHAT-VIAJE (14 nov 2026, todos los países): mensajes entre pasajero y conductor durante el viaje,
-- con el mismo patrón que el chat del pedido de Comida. Sin teléfonos ni enlaces; al terminar el viaje
-- ellos dejan de verlo (queda para soporte).
CREATE TABLE IF NOT EXISTS mensajes_viaje (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  de_usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS mensajes_viaje_idx ON mensajes_viaje(operacion_id, id);

-- C-MOTO-CIUDAD (30 oct 2026): interruptores de cada servicio de viajes por ciudad, como Uber: el
-- código para empezar (siempre, solo de noche o nunca) y la selfie del conductor con el casco puesto.
CREATE TABLE IF NOT EXISTS ajustes_viaje_zona (
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  servicio_id TEXT NOT NULL,
  pin TEXT NOT NULL DEFAULT 'siempre' CHECK (pin IN ('siempre', 'noche', 'nunca')),
  selfie_casco INTEGER NOT NULL DEFAULT 0,
  actualizado_por TEXT REFERENCES usuarios(id),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, servicio_id)
);
-- La selfie con el casco puesto: vale 12 horas; la foto es privada (solo el equipo).
CREATE TABLE IF NOT EXISTS selfies_casco (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  clave TEXT NOT NULL,
  tomada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS selfies_casco_usuario ON selfies_casco(usuario_id, tomada_en);

-- C-VIAJE-SEGURIDAD-2 (30 oct 2026), como el kit de seguridad de Uber: hasta 5 contactos de confianza
-- por pasajero, que reciben el enlace del viaje en vivo (siempre, solo de noche o nunca).
CREATE TABLE IF NOT EXISTS contactos_confianza (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (cliente_id, telefono)
);
CREATE TABLE IF NOT EXISTS ajustes_seguridad (
  cliente_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  compartir TEXT NOT NULL DEFAULT 'nunca' CHECK (compartir IN ('nunca', 'siempre', 'noche'))
);
-- Avisos durante el viaje (por ahora, el desvío de la ruta): uno por viaje y tipo, con la respuesta.
CREATE TABLE IF NOT EXISTS alertas_viaje (
  id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('desvio')),
  lat REAL, lng REAL,
  respuesta TEXT NOT NULL DEFAULT '' CHECK (respuesta IN ('', 'bien', 'ayuda')),
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  respondida_en TEXT,
  UNIQUE (operacion_id, tipo)
);

-- Cada decisión del motor, para que el equipo vea el porqué.
CREATE TABLE IF NOT EXISTS verificaciones_auto (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  decision TEXT NOT NULL CHECK (decision IN ('verificado', 'revision', 'repetir', 'sin_respuesta')),
  motivos_json TEXT NOT NULL DEFAULT '[]',
  similitud REAL,
  parecidas_json TEXT NOT NULL DEFAULT '[]',
  creada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS verificaciones_auto_usuario ON verificaciones_auto(usuario_id, creada_en);

-- C-CORREO-ENTREGA: enlace propio de la foto de una entrega para el correo al cliente (vence a los 7 días).
CREATE TABLE IF NOT EXISTS fotos_entrega_publicas (
  token TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS fotos_entrega_publicas_pedido ON fotos_entrega_publicas(pedido_id);

-- C-MENU-HORARIO: franja diaria de una categoría del menú (desayuno de 07:00 a 11:00).
CREATE TABLE IF NOT EXISTS horarios_categoria (
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  categoria TEXT NOT NULL,
  abre TEXT NOT NULL,
  cierra TEXT NOT NULL,
  PRIMARY KEY (restaurante_id, categoria)
);

-- C-PILOTO (30 oct 2026): participantes autorizados del piloto en producción controlada y su registro.
-- Sin claves foráneas a usuarios: una fila del piloto nunca traba el borrado de un usuario de prueba.
CREATE TABLE IF NOT EXISTS piloto_participantes (
  usuario_id TEXT PRIMARY KEY,
  nota TEXT NOT NULL DEFAULT '',
  agregado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS piloto_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id TEXT NOT NULL,
  accion TEXT NOT NULL,
  autor_id TEXT,
  nota TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS piloto_eventos_fecha ON piloto_eventos(creado_en);
-- C-PILOTO-SERVICIOS: un servicio encendido «solo piloto» en una ciudad (el público lo sigue viendo «muy pronto»).
CREATE TABLE IF NOT EXISTS servicios_piloto (
  servicio_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (servicio_id, zona_id)
);
-- C-CUENTA-PRUEBA (21 nov 2026): un servicio encendido en una ciudad SOLO para las cuentas marcadas de
-- prueba (usuarios.es_prueba). El público de esa ciudad sigue sin verlo ni poder pedirlo.
CREATE TABLE IF NOT EXISTS servicios_prueba (
  servicio_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (servicio_id, zona_id)
);

-- ───────── Divoox Rewards · Fase 2 · MODO SOMBRA (30 oct 2026) ─────────
-- Tablas nuevas e independientes: nada del despacho, la billetera, los puntos ni el destacado las lee.
-- Reversión: apagar REWARDS_MODO; estas tablas se ignoran (o se vacían) sin tocar nada más.
CREATE TABLE IF NOT EXISTS reputacion_diaria (
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  fecha TEXT NOT NULL,
  version TEXT NOT NULL,
  puntaje REAL NOT NULL,
  provisional INTEGER NOT NULL DEFAULT 0 CHECK (provisional IN (0, 1)),
  peso_ventana REAL NOT NULL,
  componentes_json TEXT NOT NULL,
  por_servicio_json TEXT NOT NULL DEFAULT '{}',
  experiencia_json TEXT NOT NULL DEFAULT '{}',
  nivel_calculado TEXT NOT NULL CHECK (nivel_calculado IN ('inicial', 'plata', 'oro', 'diamante')),
  nivel_con_gracia TEXT NOT NULL CHECK (nivel_con_gracia IN ('inicial', 'plata', 'oro', 'diamante')),
  debajo_desde TEXT,
  elegibilidad TEXT NOT NULL CHECK (elegibilidad IN ('ok', 'en_riesgo', 'sin_datos')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (repartidor_id, fecha)
);
CREATE TABLE IF NOT EXISTS rewards_presupuesto (
  zona_id TEXT NOT NULL,
  mes TEXT NOT NULL,
  programa TEXT NOT NULL,
  tope_centavos INTEGER NOT NULL CHECK (tope_centavos >= 0),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, mes, programa)
);
-- Una reserva por hito: la clave impide reservar dos veces el mismo hito.
CREATE TABLE IF NOT EXISTS rewards_reservas (
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  programa TEXT NOT NULL,
  hito_unidades INTEGER NOT NULL,
  zona_id TEXT NOT NULL,
  mes TEXT NOT NULL,
  monto_centavos INTEGER NOT NULL CHECK (monto_centavos > 0),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (repartidor_id, programa, hito_unidades)
);
CREATE INDEX IF NOT EXISTS rewards_reservas_zona ON rewards_reservas(zona_id, mes, programa);
CREATE TABLE IF NOT EXISTS rewards_hitos (
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  programa TEXT NOT NULL,
  hito_unidades INTEGER NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('progreso', 'sin_presupuesto', 'condicionado', 'ganado', 'pagado', 'cancelado')),
  monto_centavos INTEGER NOT NULL,
  unidades_contadas INTEGER NOT NULL DEFAULT 0,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (repartidor_id, programa, hito_unidades)
);
CREATE TABLE IF NOT EXISTS rewards_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  repartidor_id TEXT NOT NULL,
  programa TEXT NOT NULL,
  hito_unidades INTEGER NOT NULL,
  de TEXT,
  a TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-PUNTOS-POR-COMISION (6 dic 2026, orden de Richard vía Gerencia; docs/PUNTOS-Y-PREMIOS.md).
-- Un punto = 0,10 USD de comisión de Divoox pagada con el saldo del conductor. Una fila por
-- comisión del libro (clave: el id de esa fila): contarla dos veces no suma dos veces.
CREATE TABLE IF NOT EXISTS puntos_movimientos (
  libro_id TEXT PRIMARY KEY,
  repartidor_id TEXT NOT NULL,
  origen TEXT NOT NULL,
  operacion_id TEXT,
  pedido_id TEXT,
  comision_centavos INTEGER NOT NULL CHECK (comision_centavos >= 0),
  moneda TEXT NOT NULL,
  zona_id TEXT,
  centipuntos INTEGER NOT NULL CHECK (centipuntos >= 0),
  anulado INTEGER NOT NULL DEFAULT 0 CHECK (anulado IN (0, 1)),
  motivo TEXT NOT NULL DEFAULT '',
  hecho_en TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS puntos_movimientos_repartidor ON puntos_movimientos(repartidor_id, anulado);
-- Valor del punto por ciudad y moneda (centavos de comisión por punto); «*» vale para todas.
-- Sin fila: 10 centavos de dólar.
CREATE TABLE IF NOT EXISTS puntos_valor (
  zona_id TEXT NOT NULL,
  moneda TEXT NOT NULL,
  centavos_por_punto INTEGER NOT NULL CHECK (centavos_por_punto > 0),
  autor_id TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, moneda)
);
-- Los premios de los ocho hitos (Richard decide los montos). Sin fila, la propuesta del código.
CREATE TABLE IF NOT EXISTS puntos_premios (
  hito_puntos INTEGER PRIMARY KEY,
  premio_centavos INTEGER NOT NULL CHECK (premio_centavos >= 0),
  nivel_minimo TEXT NOT NULL CHECK (nivel_minimo IN ('inicial', 'plata', 'oro', 'diamante')),
  autor_id TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- De cuánto a cuánto pasó cada conductor al sistema por comisión (y quién lo hizo, si fue a mano).
CREATE TABLE IF NOT EXISTS puntos_auditoria (
  id TEXT PRIMARY KEY,
  repartidor_id TEXT NOT NULL,
  antes INTEGER NOT NULL,
  despues INTEGER NOT NULL,
  motivo TEXT NOT NULL,
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS puntos_auditoria_repartidor ON puntos_auditoria(repartidor_id);
CREATE TABLE IF NOT EXISTS apelaciones_repartidor (
  id TEXT PRIMARY KEY,
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  unidad_tipo TEXT NOT NULL CHECK (unidad_tipo IN ('pedido', 'viaje', 'ruta', 'oferta')),
  unidad_id TEXT NOT NULL,
  motivo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'aceptada', 'rechazada')),
  resuelta_por TEXT REFERENCES usuarios(id),
  resuelta_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (repartidor_id, unidad_tipo, unidad_id)
);

-- C-TERMINOS-ACTUALIZADOS (31 oct 2026): qué versión de los términos aceptó cada persona y cuándo.
-- Sin llave foránea a usuarios (como piloto_*): borrar una cuenta no se traba por esto.
CREATE TABLE IF NOT EXISTS terminos_aceptados (
  usuario_id TEXT NOT NULL,
  version TEXT NOT NULL,
  aceptado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, version)
);

-- C-PASE-WEB (31 oct 2026, LG1): pase de un solo uso (2 minutos) para que la app abra el panel web
-- dentro de la misma app sin volver a entrar. Se guarda solo el hash del código.
CREATE TABLE IF NOT EXISTS pases_web (
  codigo_hash TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  vence_en TEXT NOT NULL
);

-- C-FLEX-RASTREAR (31 oct 2026, LG3): números de seguimiento que una persona sigue en su app
-- (los que no son suyos solo muestran el estado, sin dirección ni nombres).
CREATE TABLE IF NOT EXISTS paquetes_seguidos (
  usuario_id TEXT NOT NULL,
  codigo TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, codigo)
);
CREATE INDEX IF NOT EXISTS paquetes_seguidos_codigo ON paquetes_seguidos(codigo);

-- C-FLEX-COMPRADOR (21 dic 2026, orden de Richard): el comprador de un paquete de Flex y su
-- conductor se escriben dentro de la app, sin ver el número del otro, solo mientras el paquete va en
-- una ruta activa. Una fila por mensaje; al borrar la cuenta el texto queda vacío (como mensajes_viaje).
CREATE TABLE IF NOT EXISTS flex_mensajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  envio_id TEXT NOT NULL REFERENCES envios(id),
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  de_usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  de_rol TEXT NOT NULL CHECK (de_rol IN ('comprador', 'conductor')),
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flex_mensajes_envio ON flex_mensajes(envio_id, id);
-- Hasta qué mensaje vio cada uno (se escribe al abrir el chat, nunca al mirar la ficha).
CREATE TABLE IF NOT EXISTS flex_mensajes_vistos (
  envio_id TEXT NOT NULL REFERENCES envios(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  hasta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (envio_id, usuario_id)
);
-- La llamada por la app (LiveKit, C-LLAMADA-APP) entre el comprador y su conductor: misma máquina de
-- estados que llamadas_viaje (app_llamando, app_en_curso, app_rechazada, app_colgada, app_terminada).
CREATE TABLE IF NOT EXISTS flex_llamadas (
  id TEXT PRIMARY KEY,
  envio_id TEXT NOT NULL REFERENCES envios(id),
  ruta_id TEXT NOT NULL REFERENCES rutas_flex(id),
  de_usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  de_rol TEXT NOT NULL CHECK (de_rol IN ('comprador', 'conductor')),
  estado TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flex_llamadas_envio ON flex_llamadas(envio_id, creado_en);

-- C-TELEFONO-VUELTA (1 nov 2026): códigos por SMS para confirmar el teléfono al volver (solo el hash).
CREATE TABLE IF NOT EXISTS codigos_telefono (
  usuario_id TEXT PRIMARY KEY,
  telefono TEXT NOT NULL,
  codigo_hash TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  enviados_hoy INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CODIGO-CANALES: por dónde salió el último código («whatsapp» o «sms»; también en COLUMNAS).
  canal TEXT,
  -- C-WHATSAPP-ENTREGA: el mensaje de WhatsApp de este código y cuándo salió su respaldo por SMS (COLUMNAS).
  referencia TEXT,
  respaldo_en TEXT,
  -- C-TELEFONO-SIN-CANAL: cuándo el código no pudo salir por ningún canal (la puerta se abre; COLUMNAS).
  sin_canal_en TEXT,
  -- C-CODIGO-LLEGA (6 dic 2026): «Verificar por WhatsApp». El código corto (hash), el número para el que
  -- se pidió, cuándo, sus fallos, cuántos se pidieron en el día y el aparato (para el regalo). COLUMNAS.
  wa_codigo_hash TEXT,
  wa_telefono TEXT,
  wa_creado_en TEXT,
  wa_intentos INTEGER NOT NULL DEFAULT 0,
  wa_generados_hoy INTEGER NOT NULL DEFAULT 0,
  wa_dia TEXT,
  wa_aparato TEXT
);
-- C-CODIGO-LLEGA (6 dic 2026): los mensajes «Mi código Divoox» que no sirvieron, por número (solo su
-- huella sha256, nunca el número en claro), para el tope del día. Se limpia sola a los dos días.
CREATE TABLE IF NOT EXISTS verificar_whatsapp_fallos (
  numero_hash TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS verificar_whatsapp_fallos_numero ON verificar_whatsapp_fallos(numero_hash, creado_en);
CREATE INDEX IF NOT EXISTS verificar_whatsapp_fallos_dia ON verificar_whatsapp_fallos(creado_en);
-- C-CODIGO-LLEGA (6 dic 2026): el envío del enlace «confirma tu celular» a todos los sin verificar de un
-- rol, en tanda lenta (la corre el reloj). Estados: corriendo, parada (a mano), frenada (sola: fallos,
-- calidad del número o interruptor apagado) y terminada. `ultimo_id` = hasta dónde llegó.
CREATE TABLE IF NOT EXISTS tandas_verificar_celular (
  id TEXT PRIMARY KEY,
  rol TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'corriendo',
  motivo TEXT,
  total INTEGER NOT NULL DEFAULT 0,
  enviados INTEGER NOT NULL DEFAULT 0,
  fallidos INTEGER NOT NULL DEFAULT 0,
  omitidos INTEGER NOT NULL DEFAULT 0,
  ultimo_id TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS tandas_verificar_celular_estado ON tandas_verificar_celular(estado, creado_en);
-- C-TELEFONO-TOPES (22 nov 2026): cada código por SMS que salió, para los topes por número, por red (IP) y
-- del día, que valen aunque la persona cambie de cuenta. Una fila por envío; los índices son los que leen los topes.
CREATE TABLE IF NOT EXISTS envios_codigo_telefono (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  telefono TEXT NOT NULL,
  ip TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CODIGO-CANALES: por dónde salió («whatsapp» o «sms»; también en COLUMNAS).
  canal TEXT
);
CREATE INDEX IF NOT EXISTS envios_codigo_telefono_numero ON envios_codigo_telefono(telefono, creado_en);
CREATE INDEX IF NOT EXISTS envios_codigo_telefono_ip ON envios_codigo_telefono(ip, creado_en);
CREATE INDEX IF NOT EXISTS envios_codigo_telefono_dia ON envios_codigo_telefono(creado_en);

-- C-CAMBIAR-CELULAR (24 dic 2026): cada cambio de número de celular de una cuenta (de cuál a cuál).
-- Lo usa el tope diario de cambios y lo mira soporte. Se borra con la cuenta.
CREATE TABLE IF NOT EXISTS cambios_telefono (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  anterior TEXT NOT NULL DEFAULT '',
  nuevo TEXT NOT NULL,
  ip TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cambios_telefono_usuario ON cambios_telefono(usuario_id, creado_en);

-- C-FLEX-INVITAR-CONDUCTOR (1 nov 2026, como Onfleet y Spoke): la empresa invita a su conductor con
-- nombre y celular o correo; queda vinculado solo cuando él acepta en Divoox Driver. Solo el hash del enlace.
CREATE TABLE IF NOT EXISTS invitaciones_conductor (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  nombre TEXT NOT NULL,
  telefono_canonico TEXT,
  correo_canonico TEXT,
  vinculo TEXT NOT NULL CHECK (vinculo IN ('propio', 'red', 'hibrido')),
  token_hash TEXT NOT NULL UNIQUE,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptada', 'rechazada', 'cancelada')),
  usuario_id TEXT REFERENCES usuarios(id),
  invitado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  vence_en TEXT NOT NULL DEFAULT (datetime('now', '+14 days')),
  respondida_en TEXT
);
CREATE INDEX IF NOT EXISTS invitaciones_conductor_empresa ON invitaciones_conductor(empresa_id, estado);
CREATE INDEX IF NOT EXISTS invitaciones_conductor_telefono ON invitaciones_conductor(telefono_canonico, estado);
CREATE INDEX IF NOT EXISTS invitaciones_conductor_correo ON invitaciones_conductor(correo_canonico, estado);

-- C-CASOS-CAPTURAS (1 nov 2026): capturas de pantalla en los casos de ayuda. Privadas: se ven solo con
-- un enlace firmado (8 días). Nacen sueltas (mensaje_id NULL) y se atan al mensaje al enviarlo.
CREATE TABLE IF NOT EXISTS ticket_adjuntos (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  mensaje_id TEXT REFERENCES ticket_mensajes(id),
  clave TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ticket_adjuntos_ticket ON ticket_adjuntos(ticket_id, mensaje_id);

-- C-GANAR-POR-TIEMPO (1 nov 2026, como «Earn by Time» de DoorDash): el pedido que tomó un repartidor
-- en modo «por tiempo» guarda la tarifa vigente y la hora en que aceptó; al entregar se le garantiza
-- la hora activa (lo que falte se suma al bono del pedido).
CREATE TABLE IF NOT EXISTS pagos_por_tiempo (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  centavos_hora INTEGER NOT NULL,
  centavos_milla INTEGER NOT NULL DEFAULT 0,
  aceptado_en TEXT NOT NULL DEFAULT (datetime('now')),
  garantizado INTEGER,
  complemento INTEGER
);

-- C-ANUNCIOS (R-T2, 1 nov 2026, como «Sponsored Listings» de DoorDash; evidencia REA ev_a6fcb13f…):
-- el restaurante paga solo por los pedidos que llegan desde su anuncio (no por vistas ni toques),
-- con un presupuesto semanal. Apagado mientras el precio por pedido esté en cero (config 'anuncios').
CREATE TABLE IF NOT EXISTS campanas_anuncio (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL UNIQUE REFERENCES restaurantes(id),
  activa INTEGER NOT NULL DEFAULT 0,
  presupuesto_semanal INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS anuncios_dia (
  campana_id TEXT NOT NULL REFERENCES campanas_anuncio(id),
  dia TEXT NOT NULL,
  impresiones INTEGER NOT NULL DEFAULT 0,
  toques INTEGER NOT NULL DEFAULT 0,
  pedidos INTEGER NOT NULL DEFAULT 0,
  gasto INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (campana_id, dia)
);
-- El pedido que llegó desde un anuncio, con el precio vigente al pedir. Se cobra al entregar.
CREATE TABLE IF NOT EXISTS pedidos_anuncio (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  campana_id TEXT NOT NULL REFERENCES campanas_anuncio(id),
  centavos INTEGER NOT NULL,
  cobrado_en TEXT
);

-- C-PROMO-RESTAURANTE (BRE-5, 2 nov 2026, como «Promotions» de DoorDash Merchant): promociones
-- que arma y paga el restaurante. Se aplican solas y salen de su pago (pedidos.pago_restaurante).
CREATE TABLE IF NOT EXISTS promociones_restaurante (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('porcentaje', 'envio_gratis', 'gasta_ahorra')),
  valor INTEGER NOT NULL DEFAULT 0,
  minimo_subtotal INTEGER NOT NULL DEFAULT 0,
  tope_centavos INTEGER NOT NULL DEFAULT 0,
  usos_max INTEGER,
  inicia_en TEXT NOT NULL,
  vence_en TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS promociones_restaurante_rest ON promociones_restaurante(restaurante_id, activa);
-- La promoción que se aplicó a cada pedido, con su copia (si el restaurante la cambia después, el
-- pedido se recalcula con la de entonces) y lo que descontó.
CREATE TABLE IF NOT EXISTS pedidos_promocion (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  promocion_id TEXT NOT NULL REFERENCES promociones_restaurante(id),
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  promocion_json TEXT NOT NULL,
  descuento INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS pedidos_promocion_promo ON pedidos_promocion(promocion_id);

-- C-MODO-DESTINO (BRE-6, 2 nov 2026, como «Driver Destinations» de Uber): el destino del repartidor
-- (solo recibe ofertas que lo acercan) y cuántas veces lo encendió cada día de su ciudad.
-- C-REGRESO-PASAJERO (25 nov 2026): `tipo` es «destino» (lo de siempre) o «regreso» a su ciudad base.
-- Una sola fila por conductor: encender uno apaga el otro. `uso_contado`: el uso del regreso ya se
-- contó (se cuenta al aceptar el primer viaje, no al encender). Llegan con COLUMNAS en bases viejas.
CREATE TABLE IF NOT EXISTS modo_destino (
  repartidor_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  direccion TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  encendido_en TEXT NOT NULL DEFAULT (datetime('now')),
  apagado_en TEXT,
  motivo TEXT,
  tipo TEXT NOT NULL DEFAULT 'destino',
  uso_contado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS usos_modo_destino (
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  dia TEXT NOT NULL,
  usos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (repartidor_id, dia)
);
-- C-REGRESO-PASAJERO (25 nov 2026): los usos del regreso por día de su ciudad (aparte de los del modo
-- destino: no se gastan entre sí). Tope 2, contado al aceptar el primer viaje de cada regreso.
-- Sin claves foráneas a usuarios: borrar una cuenta no paga búsquedas de más (C-LECTURAS-VUELTA-RUTAS);
-- borrarCuenta.ts limpia los usos y la auditoría guarda quién cambió los números.
CREATE TABLE IF NOT EXISTS usos_regreso (
  repartidor_id TEXT NOT NULL,
  dia TEXT NOT NULL,
  usos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (repartidor_id, dia)
);
-- Los números del regreso por país (sin fila, los de siempre: 25 km, 45°, 5 km, +3 km).
CREATE TABLE IF NOT EXISTS ajustes_regreso_pais (
  pais TEXT PRIMARY KEY,
  km_minimo REAL NOT NULL,
  angulo_maximo REAL NOT NULL,
  acerca_minimo_km REAL NOT NULL,
  extra_recogida_km REAL NOT NULL,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-PLUS (R-T3, 1 nov 2026, como DashPass): la suscripción del cliente. Se cobra con una
-- suscripción de Stripe; solo el aviso firmado «invoice.paid» la activa y le pone vencimiento.
CREATE TABLE IF NOT EXISTS suscripciones_plus (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  stripe_suscripcion TEXT UNIQUE,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'activa', 'terminada')),
  vence_en TEXT,
  cancela_al_final INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Lo que Divoox Plus descontó en cada pedido (para el reporte; el total ya va en pedidos.descuento).
CREATE TABLE IF NOT EXISTS pedidos_plus (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  descuento INTEGER NOT NULL
);

-- C-TARJETAS-REGALO (R-T4, 1 nov 2026, como las tarjetas de regalo de DoorDash y Uber Eats):
-- se compra con tarjeta, le llega a quien la recibe un código por correo y al canjearlo queda como
-- saldo de regalo para sus pedidos. El saldo se calcula: canjeado menos lo usado en pedidos no
-- cancelados (si un pedido se cancela por cualquier camino, el saldo vuelve solo).
CREATE TABLE IF NOT EXISTS tarjetas_regalo (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  centavos INTEGER NOT NULL CHECK (centavos > 0),
  comprador_id TEXT NOT NULL REFERENCES usuarios(id),
  para_correo TEXT NOT NULL,
  para_nombre TEXT NOT NULL DEFAULT '',
  mensaje TEXT NOT NULL DEFAULT '',
  stripe_pago TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagada', 'canjeada')),
  canjeada_por TEXT REFERENCES usuarios(id),
  canjeada_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS tarjetas_regalo_canjeada ON tarjetas_regalo(canjeada_por);
-- C-REFERIDOS (CLI-7, 2 nov 2026): «Invita a un amigo». Un código por cliente; un amigo usa un solo
-- código y antes de su primer pedido; los créditos suman al saldo de regalo (una vez cada uno).
CREATE TABLE IF NOT EXISTS codigos_referido (
  usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  codigo TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS referidos (
  id TEXT PRIMARY KEY,
  invitado_id TEXT NOT NULL UNIQUE REFERENCES usuarios(id),
  invitador_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'premiado')),
  para_amigo INTEGER NOT NULL DEFAULT 0,
  para_quien_invita INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  premiado_en TEXT,
  -- C-REFERIDOS-SIN-TRAMPA: por qué un vínculo pendiente ya no puede dar premio (misma_persona, sin_presupuesto, tope_mes).
  cierre TEXT,
  CHECK (invitado_id <> invitador_id)
);
CREATE INDEX IF NOT EXISTS referidos_invitador ON referidos(invitador_id);
CREATE TABLE IF NOT EXISTS creditos_regalo (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  centavos INTEGER NOT NULL CHECK (centavos > 0),
  motivo TEXT NOT NULL,
  referencia TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS creditos_regalo_usuario ON creditos_regalo(usuario_id);
CREATE TABLE IF NOT EXISTS pedidos_saldo_regalo (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  centavos INTEGER NOT NULL CHECK (centavos > 0)
);
CREATE INDEX IF NOT EXISTS pedidos_saldo_regalo_usuario ON pedidos_saldo_regalo(usuario_id);
-- C-TIENDAS-PESO-REAL (SIG-3, 2 nov 2026): lo que se autorizó en la tarjeta cuando el pedido lleva
-- productos por peso (el total estimado más un margen del 15 % de los pesables). El peso real que
-- escribe la tienda puede subir el total hasta aquí, nunca más; al entregar se captura el total real.
CREATE TABLE IF NOT EXISTS autorizaciones_pedido (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  autorizado INTEGER NOT NULL CHECK (autorizado >= 0),
  margen INTEGER NOT NULL CHECK (margen >= 0),
  pesado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-CONTROL-DUAL (SIG-4, 2 nov 2026): el dinero hecho a mano por encima del umbral de su moneda queda
-- aquí esperando que OTRA persona del equipo (perfil Total o Finanzas) lo apruebe. Nunca se borra.
CREATE TABLE IF NOT EXISTS aprobaciones_dinero (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('devolucion_pedido', 'reembolso_recarga', 'ajuste_billetera', 'fondo_punto', 'confirmar_liquidacion', 'excedente_devuelto', 'umbral', 'excusa_conciliacion', 'recarga_local', 'autorizacion_cobrar', 'autorizacion_sin_cobro', 'saldo_conductor', 'saldo_restaurante', 'recarga_restaurante')),
  objeto TEXT NOT NULL,
  monto INTEGER NOT NULL,
  moneda TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  datos TEXT NOT NULL,
  pedido_por TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'ejecutando', 'aprobada', 'rechazada', 'fallida')),
  revisado_por TEXT REFERENCES usuarios(id),
  revisado_en TEXT,
  nota TEXT,
  resultado TEXT,
  error TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (revisado_por IS NULL OR revisado_por <> pedido_por OR estado = 'rechazada')
);
CREATE INDEX IF NOT EXISTS aprobaciones_dinero_estado ON aprobaciones_dinero(estado, creado_en);
-- C-CONTROL-DUAL (SIG-4x, 3 nov 2026): lo movido a mano SIN segunda firma (bajo el límite), para
-- sumar lo de la misma persona y lo del mismo objeto en 24 h: fraccionar no salta el control.
CREATE TABLE IF NOT EXISTS dinero_manual (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL,
  objeto TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS dinero_manual_usuario ON dinero_manual(usuario_id, moneda, creado_en);
CREATE INDEX IF NOT EXISTS dinero_manual_objeto ON dinero_manual(objeto, moneda, creado_en);
-- C-FOTOS-SIN-METADATOS (SIG-6, 2 nov 2026): la ubicación que traía DENTRO una foto de prueba
-- (entrega, recogida, Flex) antes de quitarle los datos ocultos. La foto guardada ya no la lleva.
CREATE TABLE IF NOT EXISTS fotos_gps (
  clave TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  creada_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-DINERO-30-DIAS (NXT-1, 3 nov 2026): la pieza «dinero» del canario mira los últimos 30 días. Un
-- día que no cuadró solo deja de ponerla en rojo con una excepción aquí: motivo, quién y cuándo, y
-- las cifras que se excusaron (si el día se recalcula con otra diferencia, vuelve el rojo). La
-- excusa la da una cuenta Total o Finanzas con su contraseña. Nunca se borra ni se toca la fila de
-- `conciliaciones`.
CREATE TABLE IF NOT EXISTS conciliacion_excepciones (
  id TEXT PRIMARY KEY,
  dia TEXT NOT NULL,
  pedidos INTEGER NOT NULL,
  vendido INTEGER NOT NULL,
  detalle TEXT NOT NULL,
  motivo TEXT NOT NULL CHECK (length(motivo) >= 10),
  creado_por TEXT NOT NULL,
  creado_por_nombre TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (dia, pedidos, vendido, detalle)
);
CREATE INDEX IF NOT EXISTS conciliacion_excepciones_dia ON conciliacion_excepciones(dia);
-- La única diferencia conocida de producción, autorizada por Richard el 16 oct 2026 (ver
-- docs/EVALUACION-BLOQUEO-CONCILIACION.md y scripts/produccion/verificar-publicacion.mjs): la compra
-- de prueba de 7,18 USD marcada como entregada a mano el 15 oct. Solo si las cifras son EXACTAMENTE
-- esas (1 pedido, 718 centavos); cualquier otra diferencia ese día sigue en rojo.
INSERT OR IGNORE INTO conciliacion_excepciones (id, dia, pedidos, vendido, detalle, motivo, creado_por, creado_por_nombre)
  SELECT 'nxt1-2026-10-15', dia, pedidos, vendido, detalle,
    'Compra de prueba de 7,18 USD del 12 oct, marcada como entregada a mano el 15 oct, autorizada por Richard el 16 oct 2026 (EVALUACION-BLOQUEO-CONCILIACION).',
    'equipo', 'Soporte Divoox (NXT-1)'
  FROM conciliaciones
  WHERE dia = '2026-10-15' AND pedidos = 1 AND vendido = 718 AND cuadra = 0
    -- ETP-3: y el detalle guardado EXACTO de ese día (leído de producción el 3 nov 2026).
    AND detalle = '{"restaurantesEsperado":87,"restaurantesAbonado":0,"repartidoresEsperado":520,"repartidoresAbonado":0,"stripeEsperado":0,"stripeCapturado":0,"cuadraRestaurantes":"NO","cuadraRepartidores":"NO","cuadraStripe":"sí"}';

-- C-FLOTA-PROPIA (10 nov 2026): repartidores propios de un restaurante. Reciben solo sus pedidos.
CREATE TABLE IF NOT EXISTS flota_restaurante (
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'retirado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  retirado_en TEXT,
  PRIMARY KEY (restaurante_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS flota_restaurante_usuario ON flota_restaurante(usuario_id, estado);

CREATE TABLE IF NOT EXISTS invitaciones_flota (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  nombre TEXT NOT NULL,
  correo_canonico TEXT,
  telefono_canonico TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptada', 'rechazada', 'cancelada')),
  usuario_id TEXT REFERENCES usuarios(id),
  invitado_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  vence_en TEXT NOT NULL DEFAULT (datetime('now', '+14 days')),
  respondida_en TEXT
);
CREATE INDEX IF NOT EXISTS invitaciones_flota_restaurante ON invitaciones_flota(restaurante_id, estado);
-- invitaciones_flota_correo: retirado el 26 nov 2026 (C-INDICES-SIN-USO; ninguna consulta lo usa, ver apps/servidor/src/indicesRetirados.ts).

-- C-CANCELAR-LISTO (10 nov 2026): el restaurante pide a soporte cancelar un pedido ya listo.
CREATE TABLE IF NOT EXISTS solicitudes_cancelacion (
  id TEXT PRIMARY KEY,
  pedido_id TEXT NOT NULL REFERENCES pedidos(id),
  restaurante_id TEXT NOT NULL REFERENCES restaurantes(id),
  pedida_por TEXT REFERENCES usuarios(id),
  motivo TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  paga_comida TEXT NOT NULL DEFAULT 'por_definir' CHECK (paga_comida IN ('restaurante', 'cliente', 'divoox', 'por_definir')),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  ticket_id TEXT,
  nota_soporte TEXT NOT NULL DEFAULT '',
  resuelta_por TEXT REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelta_en TEXT
);
CREATE INDEX IF NOT EXISTS solicitudes_cancelacion_pedido ON solicitudes_cancelacion(pedido_id, estado);
CREATE INDEX IF NOT EXISTS solicitudes_cancelacion_estado ON solicitudes_cancelacion(estado, creado_en);
-- Una sola solicitud pendiente por pedido (dos toques seguidos no crean dos).
CREATE UNIQUE INDEX IF NOT EXISTS solicitudes_cancelacion_una_pendiente ON solicitudes_cancelacion(pedido_id) WHERE estado = 'pendiente';

-- C-COMIDA-VE-CIRCUITO (13 nov 2026, Venezuela): «sí me llegó / no me llegó» del pago móvil de un
-- pedido de comida (una fila por pedido), con la corrección única de 30 minutos (pieza común con
-- viajes_pago_movil). Confirmación MANUAL del repartidor, nunca del banco.
CREATE TABLE IF NOT EXISTS pedidos_pago_movil (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  repartidor_id TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL CHECK (estado IN ('recibido', 'no_recibido')),
  referencia TEXT NOT NULL DEFAULT '',
  monto INTEGER,
  moneda TEXT,
  corregido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-VIAJES-HISTORIAL (rama fase-carro-1, 13 nov 2026) — todos los países. «Mis viajes» del conductor
-- se lee por este índice (parcial: solo operaciones que tuvieron conductor). La ayuda de un viaje
-- (objeto olvidado, cobro, conductor, seguridad, otro) abre un ticket; un caso por viaje y motivo.
CREATE INDEX IF NOT EXISTS operaciones_conductor ON operaciones(conductor_id, creado_en) WHERE conductor_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS ayuda_viajes (
  operacion_id TEXT NOT NULL REFERENCES operaciones(id),
  motivo TEXT NOT NULL CHECK (motivo IN ('objeto_olvidado', 'cobro', 'conductor', 'seguridad', 'otro')),
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT REFERENCES usuarios(id),
  detalle TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (operacion_id, motivo)
);
CREATE INDEX IF NOT EXISTS ayuda_viajes_conductor ON ayuda_viajes(conductor_id, creado_en) WHERE motivo = 'objeto_olvidado';
-- ═══════════════ DIVOOX FLEX · FASE 7 (13 nov 2026) — bloque propio ═══════════════
-- C-FLEX-RECARGA-LOCAL: la empresa declara una recarga pagada fuera de Stripe (pago móvil,
-- transferencia, Zelle o efectivo) con su referencia y la foto del comprobante; el equipo de Divoox
-- la acredita UNA vez (o la rechaza con motivo). Apagado por país (config fin_recargas_locales:<país>).
CREATE TABLE IF NOT EXISTS recargas_locales_empresa (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  metodo TEXT NOT NULL CHECK (metodo IN ('pago_movil', 'transferencia', 'zelle', 'efectivo')),
  referencia TEXT NOT NULL,
  banco TEXT NOT NULL DEFAULT '',
  fecha_pago TEXT,
  comprobante_clave TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'acreditada', 'rechazada')),
  motivo TEXT NOT NULL DEFAULT '',
  idempotencia TEXT NOT NULL UNIQUE,
  creado_por TEXT REFERENCES usuarios(id),
  revisado_por TEXT REFERENCES usuarios(id),
  revision_token TEXT,
  revisado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- La misma referencia de pago no se declara dos veces en la misma empresa (salvo si se rechazó).
CREATE UNIQUE INDEX IF NOT EXISTS recargas_locales_referencia ON recargas_locales_empresa(empresa_id, metodo, referencia) WHERE estado != 'rechazada';
-- La lista de la empresa (por fecha) y la cola del equipo (solo las pendientes: índice parcial chico).
-- Una foto de comprobante sirve para UNA sola declaración (revisión del 13 nov).
CREATE UNIQUE INDEX IF NOT EXISTS recargas_locales_comprobante ON recargas_locales_empresa(comprobante_clave);
CREATE INDEX IF NOT EXISTS recargas_locales_empresa_fecha ON recargas_locales_empresa(empresa_id, creado_en);
CREATE INDEX IF NOT EXISTS recargas_locales_pendientes ON recargas_locales_empresa(creado_en) WHERE estado = 'pendiente';
-- C-FLEX-RUTA-CALLES: kilómetros, duración y hora estimada por parada de una ruta, pedidos a Google
-- UNA vez al confirmar el orden (nunca al mirar). Una fila por ruta; se reescribe solo si cambia el orden.
CREATE TABLE IF NOT EXISTS rutas_flex_calles (
  ruta_id TEXT PRIMARY KEY REFERENCES rutas_flex(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  huella_orden TEXT NOT NULL,
  fuente TEXT NOT NULL CHECK (fuente IN ('google', 'estimada')),
  metros INTEGER NOT NULL CHECK (metros >= 0),
  segundos INTEGER NOT NULL CHECK (segundos >= 0),
  tramos_json TEXT NOT NULL DEFAULT '[]',
  consultas INTEGER NOT NULL DEFAULT 0,
  calculado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-MODERACION (16 nov 2026, todos los países; regla 1.2 de Apple, como Uber, DoorDash y Rappi):
-- (Sin REFERENCES a usuarios a propósito: cada llave más encarece borrar una cuenta, C-LECTURAS-VUELTA.)
-- reportar un mensaje del chat (pedido, viaje, paquete de Flex, C-FLEX-MODERACION, o Camiones), el aviso de un camión, una reseña o la respuesta del restaurante; el
-- filtro de palabras ofensivas también deja aquí lo que marcó (reporta_id NULL). Quien fue reportado
-- nunca ve quién lo reportó: esta tabla solo la lee el equipo interno.
CREATE TABLE IF NOT EXISTS reportes_contenido (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('mensaje_pedido', 'mensaje_viaje', 'mensaje_flex', 'mensaje_camion', 'ficha_camion', 'resena', 'respuesta_resena')),
  ref TEXT NOT NULL,
  objeto TEXT NOT NULL CHECK (objeto IN ('pedido', 'viaje', 'paquete', 'carga', 'camion')),
  objeto_id TEXT NOT NULL,
  autor_id TEXT,
  reporta_id TEXT,
  motivo TEXT NOT NULL CHECK (motivo IN ('ofensivo', 'acoso', 'spam', 'otro', 'filtro')),
  nota TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'resuelto')),
  accion TEXT CHECK (accion IN ('ocultar', 'publicar', 'avisar', 'suspender', 'descartar')),
  resuelto_por TEXT,
  resuelto_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Una persona reporta una vez cada cosa (y el filtro, una vez): reportar otra vez no escribe nada.
CREATE UNIQUE INDEX IF NOT EXISTS reportes_contenido_uno ON reportes_contenido(tipo, ref, COALESCE(reporta_id, ''));
CREATE INDEX IF NOT EXISTS reportes_contenido_bandeja ON reportes_contenido(estado, creado_en);
-- El tope de reportes por persona y por minuto, y borrar la nota al borrar la cuenta.
CREATE INDEX IF NOT EXISTS reportes_contenido_quien ON reportes_contenido(reporta_id, creado_en);

-- Lo que el equipo (o el filtro) ocultó: una reseña, la respuesta del restaurante o un mensaje.
-- Ocultar no borra: el texto sigue en su tabla para soporte y se puede volver a publicar.
CREATE TABLE IF NOT EXISTS contenido_oculto (
  tipo TEXT NOT NULL CHECK (tipo IN ('mensaje_pedido', 'mensaje_viaje', 'mensaje_flex', 'mensaje_camion', 'ficha_camion', 'resena', 'respuesta_resena')),
  ref TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tipo, ref)
);

-- Bloquear a otra persona (cliente ↔ repartidor o conductor): no se le vuelve a ofrecer su pedido ni
-- su viaje, y quien bloqueó deja de ver sus mensajes y de recibir sus avisos. El bloqueado no se entera.
CREATE TABLE IF NOT EXISTS bloqueos_usuario (
  usuario_id TEXT NOT NULL,
  bloqueado_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, bloqueado_id)
);
CREATE INDEX IF NOT EXISTS bloqueos_usuario_inverso ON bloqueos_usuario(bloqueado_id);

-- C-CONDUCTOR-CONFIANZA (16 nov 2026, todos los países): el conductor de confianza del cliente (hasta
-- 3). Al pedir Moto, Carro o un envío, el viaje se le ofrece primero a él por un minuto; si no lo
-- toma, pasa a los demás. Se marca desde un viaje terminado con ese conductor.
CREATE TABLE IF NOT EXISTS conductores_confianza (
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (cliente_id, conductor_id)
) WITHOUT ROWID;
-- La lista de clientes fijos del conductor.
CREATE INDEX IF NOT EXISTS conductores_confianza_conductor ON conductores_confianza(conductor_id);

-- C-VIAJE-DIRECTO (17 dic 2026, todos los países): el viaje que el pasajero le pidió DIRECTO a un
-- conductor por su código (la fila de taxis: ya está con él). Va solo a ese conductor por un minuto;
-- si no lo toma, pasa a los demás y `avisado_en` marca que el pasajero ya lo supo. De aquí salen los
-- topes (por pasajero al día y por conductor a la hora). Sin REFERENCES a propósito
-- (C-LECTURAS-VUELTA-RUTAS): cada clave hacia usuarios encarece todo borrado de cuenta; las filas se
-- borran en borrarCuenta.ts.
CREATE TABLE IF NOT EXISTS viajes_directos (
  operacion_id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  avisado_en TEXT
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS viajes_directos_cliente ON viajes_directos(cliente_id, creado_en);
CREATE INDEX IF NOT EXISTS viajes_directos_conductor ON viajes_directos(conductor_id, creado_en);

-- C-VIAJES-FIJOS (16 nov 2026, todos los países): los viajes fijos (rutinas) del cliente: días de la
-- semana, hora de ida y de vuelta en la hora local de la ciudad. Cada salida nace como un viaje
-- programado 24 horas antes (precio fijo). Se pausan, se saltan días y se borran sin perder la
-- historia. proxima_revision_en (UTC) dice cuándo el reloj tiene que volver a mirarla: el reloj solo
-- lee las vencidas por el índice parcial.
CREATE TABLE IF NOT EXISTS rutinas_viaje (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  servicio_id TEXT NOT NULL CHECK (servicio_id IN ('moto', 'carro', 'envios')),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  categoria TEXT NOT NULL DEFAULT 'estandar',
  origen_lat REAL NOT NULL,
  origen_lng REAL NOT NULL,
  origen_direccion TEXT NOT NULL,
  destino_lat REAL NOT NULL,
  destino_lng REAL NOT NULL,
  destino_direccion TEXT NOT NULL,
  dias TEXT NOT NULL,
  hora_ida TEXT NOT NULL,
  hora_vuelta TEXT,
  metodo_pago TEXT NOT NULL DEFAULT 'efectivo',
  conductor_id TEXT REFERENCES usuarios(id),
  menor_nombre TEXT,
  pin_menor TEXT,
  paquete_json TEXT,
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'pausada', 'borrada')),
  pausada_hasta TEXT,
  proxima_revision_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS rutinas_viaje_cliente ON rutinas_viaje(cliente_id, estado);
CREATE INDEX IF NOT EXISTS rutinas_viaje_conductor ON rutinas_viaje(conductor_id) WHERE conductor_id IS NOT NULL AND estado != 'borrada';
CREATE INDEX IF NOT EXISTS rutinas_viaje_revisar ON rutinas_viaje(proxima_revision_en) WHERE estado != 'borrada';

-- Cada salida de un viaje fijo, una sola vez por día y sentido (la llave lo garantiza aunque dos
-- vueltas del reloj corran a la vez): creada (con su viaje programado), saltada por el cliente o
-- fallida. conductor_no_puede_en: el conductor de confianza avisó que no puede (va a cualquiera).
CREATE TABLE IF NOT EXISTS rutina_salidas (
  rutina_id TEXT NOT NULL REFERENCES rutinas_viaje(id),
  fecha TEXT NOT NULL,
  sentido TEXT NOT NULL CHECK (sentido IN ('ida', 'vuelta')),
  hora TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('creada', 'saltada', 'fallida')),
  programado_id TEXT,
  conductor_id TEXT,
  conductor_no_puede_en TEXT,
  motivo TEXT,
  aviso_conductor_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (rutina_id, fecha, sentido)
) WITHOUT ROWID;
-- El aviso previo al conductor (30 minutos antes): el reloj lee solo las que faltan por avisar.
CREATE INDEX IF NOT EXISTS rutina_salidas_avisar ON rutina_salidas(hora) WHERE estado = 'creada' AND aviso_conductor_en IS NULL AND conductor_id IS NOT NULL;
-- La agenda del conductor.
CREATE INDEX IF NOT EXISTS rutina_salidas_conductor ON rutina_salidas(conductor_id, hora) WHERE conductor_id IS NOT NULL;

-- C-CUPON-DIVOOX (17 nov 2026, piloto de El Vigía y Tucaní, como el código de bienvenida y el «tu
-- primer viaje gratis» de Uber, DiDi, inDrive y Rappi): regalos que PAGA DIVOOX, no el conductor.
-- El cliente paga en mano solo la diferencia; lo que cubre el regalo se le acredita al conductor en
-- su saldo prepago. Cada cupón tiene un PRESUPUESTO total: lo apartado más lo cobrado nunca lo pasa
-- (se comprueba en la misma sentencia que aparta el uso) y al agotarse se apaga solo. Topes del
-- código en apps/servidor/src/regalosDivoox.ts (TOPES_REGALO), nunca solo en el panel.
CREATE TABLE IF NOT EXISTS cupones_divoox (
  codigo TEXT PRIMARY KEY,
  nombre_es TEXT NOT NULL DEFAULT '',
  nombre_en TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL CHECK (tipo IN ('monto', 'gratis')),
  valor INTEGER NOT NULL CHECK (valor > 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  servicios TEXT NOT NULL DEFAULT '[]',
  zonas TEXT NOT NULL DEFAULT '[]',
  vence_en TEXT,
  presupuesto INTEGER NOT NULL CHECK (presupuesto > 0),
  bienvenida INTEGER NOT NULL DEFAULT 0,
  tope_diario_conductor INTEGER NOT NULL DEFAULT 6,
  -- C-CUPON-USOS: cuántas personas pueden usarlo como mucho (NULL = solo manda el presupuesto).
  usos_maximos INTEGER,
  activo INTEGER NOT NULL DEFAULT 0,
  apagado_motivo TEXT,
  agotado_en TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Los códigos que el cliente agregó a su cuenta («Agregar código»): se aplican solos.
CREATE TABLE IF NOT EXISTS cupones_divoox_guardados (
  cliente_id TEXT NOT NULL,
  codigo TEXT NOT NULL REFERENCES cupones_divoox(codigo),
  guardado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (cliente_id, codigo)
) WITHOUT ROWID;
-- C-CUPON-COMIDA (25 dic 2026): vales de UN solo uso que pagan la COMIDA de un restaurante (Divoox
-- ya se la compró), nunca la carrera. `apartado` + su pedido dice si está en curso, usado o libre
-- otra vez (pedido cancelado); cliente_id es el número interno de quien lo usó.
CREATE TABLE IF NOT EXISTS cupones_comida (
  codigo TEXT PRIMARY KEY,
  lote TEXT NOT NULL,
  restaurante_id TEXT NOT NULL,
  valor INTEGER NOT NULL CHECK (valor > 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  nota TEXT NOT NULL DEFAULT '',
  vence_en TEXT,
  estado TEXT NOT NULL DEFAULT 'libre' CHECK (estado IN ('libre', 'apartado', 'anulado')),
  pedido_id TEXT,
  cliente_id TEXT,
  cubierto INTEGER,
  apartado_en TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cupones_comida_pedido ON cupones_comida(pedido_id) WHERE pedido_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS cupones_comida_lote ON cupones_comida(lote);
-- C-CUPON-COMIDA-GERENTE (26 dic 2026): cada lote que compra un Gerente de Zona (o el equipo) con su
-- combo, lo que vale, cuántos y la captura del pago al comercio. El dinero no pasa por Divoox: el
-- Gerente le paga al comercio y aquí queda anotado. Solo guarda; nunca mueve una caja.
CREATE TABLE IF NOT EXISTS lotes_cupon_comida (
  lote TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  combo TEXT NOT NULL DEFAULT '',
  valor INTEGER NOT NULL CHECK (valor > 0),
  moneda TEXT NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  vence_en TEXT,
  origen TEXT NOT NULL DEFAULT 'gerente' CHECK (origen IN ('gerente', 'equipo')),
  -- El último día que sirve, en la fecha local de la ciudad del comercio (vence_en es ese fin de día
  -- en UTC).
  vence_dia TEXT,
  agente_id TEXT,
  captura TEXT,
  -- sha-256 de la imagen: la misma captura no respalda dos compras aunque se suba dos veces.
  captura_huella TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Rastro de la anulación de los que no se usaron.
  anulado_en TEXT,
  anulado_por TEXT,
  anulados INTEGER
);
CREATE INDEX IF NOT EXISTS lotes_cupon_comida_agente ON lotes_cupon_comida(agente_id, creado_en);
CREATE INDEX IF NOT EXISTS lotes_cupon_comida_huella ON lotes_cupon_comida(captura_huella);
CREATE INDEX IF NOT EXISTS lotes_cupon_comida_creado ON lotes_cupon_comida(creado_en, lote);
-- Cada uso: apartado al pedir, cobrado al terminar (y acreditado al conductor) o liberado si no
-- hubo viaje. telefono y aparato van en huella (sha-256), nunca en claro.
CREATE TABLE IF NOT EXISTS usos_cupon_divoox (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL REFERENCES cupones_divoox(codigo),
  cliente_id TEXT NOT NULL,
  telefono TEXT NOT NULL,
  aparato TEXT NOT NULL,
  servicio TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  operacion_id TEXT NOT NULL UNIQUE,
  conductor_id TEXT,
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'apartado' CHECK (estado IN ('apartado', 'cobrado', 'liberado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  tomado_en TEXT,
  cerrado_en TEXT,
  motivo TEXT
);
CREATE INDEX IF NOT EXISTS usos_cupon_divoox_codigo ON usos_cupon_divoox(codigo, estado);
CREATE INDEX IF NOT EXISTS usos_cupon_divoox_conductor ON usos_cupon_divoox(conductor_id, tomado_en) WHERE conductor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS usos_cupon_divoox_abiertos ON usos_cupon_divoox(creado_en) WHERE estado = 'apartado';
-- Un uso por cupón y por cuenta, por teléfono y por aparato (los liberados no cuentan).
CREATE UNIQUE INDEX IF NOT EXISTS usos_cupon_divoox_cliente ON usos_cupon_divoox(codigo, cliente_id) WHERE estado <> 'liberado';
CREATE UNIQUE INDEX IF NOT EXISTS usos_cupon_divoox_telefono ON usos_cupon_divoox(codigo, telefono) WHERE estado <> 'liberado';
CREATE UNIQUE INDEX IF NOT EXISTS usos_cupon_divoox_aparato ON usos_cupon_divoox(codigo, aparato) WHERE estado <> 'liberado';
-- Lo que Divoox le pagó al conductor por pago móvil de lo acreditado por regalos (sale de su prepago).
CREATE TABLE IF NOT EXISTS pagos_regalo_conductor (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL,
  pais TEXT NOT NULL,
  referencia TEXT NOT NULL UNIQUE,
  pagado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Antifraude: cada intento frenado y cada patrón raro, para el reporte del superadmin.
CREATE TABLE IF NOT EXISTS alertas_regalo (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  codigo TEXT,
  operacion_id TEXT,
  cliente_id TEXT,
  conductor_id TEXT,
  detalle TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS alertas_regalo_fecha ON alertas_regalo(creado_en);
-- C-BASE-CARGA (18 dic 2026): el saldo del conductor pregunta «¿tuvo una alerta de regalo en 30 días?»
-- en cada apertura de Driver; sin este índice leía todas las alertas del mes (317 filas por vez).
CREATE INDEX IF NOT EXISTS alertas_regalo_conductor ON alertas_regalo(conductor_id, creado_en);

-- C-SALDO-CONDUCTOR (17 nov 2026, piloto de El Vigía y Tucaní): el equipo le carga saldo prepago a un
-- conductor a mano (regalo de arranque, pagó por pago móvil) y el saldo de regalo para conductores
-- nuevos por ciudad, con presupuesto. Cada carga entra al libro (bolsillo prepago) con su autor; el
-- monto pasa por la doble firma del dinero (control dual) y por el tope del código.
CREATE TABLE IF NOT EXISTS cargas_saldo_conductor (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  tipo TEXT NOT NULL CHECK (tipo IN ('manual', 'regalo_nuevo', 'regalo_a_saldo')),
  motivo TEXT NOT NULL DEFAULT '',
  comprobante TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-REGALO-CONDUCTOR-TOPE-VENCE: cuándo vence el regalo de arranque si no se usa (vacío = no vence).
  vence_en TEXT
);
CREATE INDEX IF NOT EXISTS cargas_saldo_conductor_quien ON cargas_saldo_conductor(conductor_id, creado_en);
-- Un solo regalo de arranque por conductor, para siempre.
CREATE UNIQUE INDEX IF NOT EXISTS cargas_saldo_regalo_nuevo ON cargas_saldo_conductor(conductor_id) WHERE tipo = 'regalo_nuevo';
-- C-RELOJ-LIVIANO (15 dic 2026): lo regalado en cada ciudad (total y últimas 24 h) se lee por aquí, sin
-- recorrer todos los regalos por cada ciudad (el aviso del 80 % leía unas 100.000 filas por hora).
CREATE INDEX IF NOT EXISTS cargas_saldo_regalo_zona ON cargas_saldo_conductor(zona_id, creado_en) WHERE tipo = 'regalo_nuevo';
-- C-FIADO-RECIBO (26 dic 2026, Richard, caso C-6 de Gerencia) — todos los países. Tres tablas nuevas
-- al lado de la carga manual; ninguna columna de las que existían cambia.
-- `fiados_conductor`: el saldo que Divoox entregó a crédito. La fila de una carga «Fiado» nace en el
-- mismo lote que la carga, con SU mismo id; `origen = 'paso'` es una carga manual vieja que el equipo
-- pasó a fiado (una sola vez: la llave lo impide). Anular conserva la fila.
CREATE TABLE IF NOT EXISTS fiados_conductor (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  origen TEXT NOT NULL CHECK (origen IN ('carga', 'paso')),
  nota TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  anulado_en TEXT,
  anulado_por TEXT,
  anulado_motivo TEXT
);
CREATE INDEX IF NOT EXISTS fiados_conductor_quien ON fiados_conductor(conductor_id, moneda);
CREATE INDEX IF NOT EXISTS fiados_conductor_zona ON fiados_conductor(zona_id, creado_en);
-- `pagos_fiado`: lo que la persona pagó de su fiado. No mueve saldo ni ganancias: solo baja la deuda.
-- La captura del comprobante es obligatoria y privada (almacén de fotos, solo el equipo).
CREATE TABLE IF NOT EXISTS pagos_fiado (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  captura TEXT NOT NULL CHECK (captura != ''),
  referencia TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  anulado_en TEXT,
  anulado_por TEXT,
  anulado_motivo TEXT
);
CREATE INDEX IF NOT EXISTS pagos_fiado_quien ON pagos_fiado(conductor_id, moneda);
CREATE INDEX IF NOT EXISTS pagos_fiado_referencia ON pagos_fiado(referencia) WHERE referencia != '';
-- `recibos_saldo`: un recibo por cada carga manual, paso a fiado, pago y anulación. `numero` es el
-- consecutivo que ve la persona (R-000123); `llave` es la del enlace público (256 bits al azar) y se
-- guarda para poder reabrir el MISMO enlace desde el historial. `motivo` es un código de lista fija.
CREATE TABLE IF NOT EXISTS recibos_saldo (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  llave TEXT NOT NULL UNIQUE,
  clase TEXT NOT NULL CHECK (clase IN ('carga', 'paso_a_fiado', 'pago_fiado', 'anulacion_fiado', 'anulacion_pago')),
  referencia TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  motivo TEXT NOT NULL,
  debe_despues INTEGER,
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (clase, referencia)
);
CREATE INDEX IF NOT EXISTS recibos_saldo_quien ON recibos_saldo(conductor_id, creado_en);
-- C-CREDITO-CONDUCTOR (8 dic 2026, Richard): hasta cuánto puede quedar en negativo el saldo prepago de
-- un conductor de la ciudad para pagar la COMISIÓN de una carrera. Sin fila: el límite de fábrica
-- (10 USD donde el saldo va en dólares; 0 en otra moneda). 0 apaga el crédito en la ciudad.
CREATE TABLE IF NOT EXISTS credito_conductor_ciudad (
  zona_id TEXT PRIMARY KEY,
  limite INTEGER NOT NULL CHECK (limite >= 0),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS regalo_conductor_nuevo (
  zona_id TEXT PRIMARY KEY,
  monto INTEGER NOT NULL CHECK (monto > 0),
  presupuesto INTEGER NOT NULL CHECK (presupuesto > 0),
  activo INTEGER NOT NULL DEFAULT 0,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-REGALO-CONDUCTOR-TOPE-VENCE (26 nov 2026): lo más que se regala en un día en la ciudad y los
  -- días que vale el regalo si no se usa. Vacío = sin tope del día / no vence.
  tope_diario INTEGER CHECK (tope_diario IS NULL OR tope_diario > 0),
  vigencia_dias INTEGER CHECK (vigencia_dias IS NULL OR vigencia_dias > 0),
  -- Desde cuándo está encendido: solo lo reciben las cuentas creadas desde ese momento (conductores NUEVOS).
  encendido_en TEXT
);

-- C-REFERIDOS-EQUIPOS (17 nov 2026, piloto de El Vigía y Tucaní, como los programas de referidos de
-- Uber, DiDi e inDrive): programas de referidos de conductores y de clientes por país o ciudad, con
-- presupuesto; equipos con un líder y su enlace; y cada premio dado (uno por invitado y por papel).
CREATE TABLE IF NOT EXISTS programas_referido (
  tipo TEXT NOT NULL CHECK (tipo IN ('conductor', 'cliente')),
  ambito TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 0,
  reglas TEXT NOT NULL,
  presupuesto INTEGER NOT NULL CHECK (presupuesto > 0),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tipo, ambito)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS premios_referido (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('conductor', 'cliente')),
  ambito TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('invitado', 'invitador')),
  beneficiario_id TEXT NOT NULL,
  invitado_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL,
  pais TEXT NOT NULL,
  forma TEXT NOT NULL CHECK (forma IN ('saldo', 'cupon', 'credito')),
  referencia TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Un premio por invitado y por papel, para siempre.
CREATE UNIQUE INDEX IF NOT EXISTS premios_referido_unico ON premios_referido(tipo, rol, invitado_id);
CREATE INDEX IF NOT EXISTS premios_referido_programa ON premios_referido(tipo, ambito);

-- C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026, orden de Richard) — todos los países, Venezuela primero.
-- El conductor comparte su enlace; el cliente que se registra con él queda unido a ese conductor y el
-- conductor gana un porcentaje de la comisión que Divoox cobra en los viajes PAGADOS de ese cliente
-- (con cualquier conductor, también con él), durante unos meses, como saldo prepago no retirable.
-- Un solo nivel. Todos los números por país o ciudad, desde el panel. Nace APAGADO.
CREATE TABLE IF NOT EXISTS programa_clientes_conductor (
  ambito TEXT PRIMARY KEY,
  activo INTEGER NOT NULL DEFAULT 0,
  porcentaje INTEGER NOT NULL CHECK (porcentaje BETWEEN 1 AND 100),
  meses INTEGER NOT NULL CHECK (meses BETWEEN 1 AND 24),
  tope_mes INTEGER CHECK (tope_mes IS NULL OR tope_mes > 0),
  minimo INTEGER NOT NULL CHECK (minimo > 0),
  presupuesto INTEGER NOT NULL CHECK (presupuesto >= 0),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
-- Un cliente queda unido a UN conductor, una sola vez. «rechazado» = no da nada (misma persona…).
CREATE TABLE IF NOT EXISTS clientes_de_conductor (
  cliente_id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'rechazado')),
  motivo TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (cliente_id <> conductor_id)
);
CREATE INDEX IF NOT EXISTS clientes_de_conductor_conductor ON clientes_de_conductor(conductor_id, creado_en);
-- Lo ganado por cada viaje (una fila por viaje). `parte` en centésimas de centavo: el 40 % de 12
-- centavos son 480, no se pierde nada al redondear. Se acredita al saldo al juntar el mínimo.
CREATE TABLE IF NOT EXISTS ganancias_clientes_conductor (
  operacion_id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  ambito TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  comision INTEGER NOT NULL CHECK (comision > 0),
  parte INTEGER NOT NULL CHECK (parte > 0),
  mes TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ganancias_clientes_conductor_mes ON ganancias_clientes_conductor(conductor_id, mes);
CREATE INDEX IF NOT EXISTS ganancias_clientes_conductor_ambito ON ganancias_clientes_conductor(ambito);
CREATE INDEX IF NOT EXISTS premios_referido_beneficiario ON premios_referido(beneficiario_id, creado_en);
CREATE TABLE IF NOT EXISTS referidos_conductor (
  invitado_id TEXT PRIMARY KEY,
  invitador_id TEXT NOT NULL,
  equipo_id TEXT,
  zona_id TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'premiado', 'vencido', 'rechazado')),
  motivo TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT,
  CHECK (invitado_id <> invitador_id)
);
CREATE INDEX IF NOT EXISTS referidos_conductor_invitador ON referidos_conductor(invitador_id);
CREATE INDEX IF NOT EXISTS referidos_conductor_pendientes ON referidos_conductor(creado_en) WHERE estado = 'pendiente';
CREATE TABLE IF NOT EXISTS equipos (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  lider_id TEXT NOT NULL,
  codigo TEXT NOT NULL UNIQUE,
  activo INTEGER NOT NULL DEFAULT 1,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS equipos_zona ON equipos(zona_id);
CREATE INDEX IF NOT EXISTS equipos_lider ON equipos(lider_id);
-- Quien se registra con el enlace del líder queda en su equipo para siempre, con fecha.
-- C-MIS-COMERCIOS (1 dic 2026): los comercios del equipo de un Gerente de Zona. Una cuenta de comercio
-- (usuarios.rol = 'restaurante') está en UN solo equipo: entra con su código al registrarse ('codigo'),
-- la liga el equipo de Divoox ('equipo') o le compra saldo al Gerente ('saldo').
CREATE TABLE IF NOT EXISTS comercios_equipo (
  usuario_id TEXT PRIMARY KEY,
  equipo_id TEXT NOT NULL,
  origen TEXT NOT NULL DEFAULT 'codigo' CHECK (origen IN ('codigo', 'equipo', 'saldo')),
  por TEXT,
  desde TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS comercios_equipo_equipo ON comercios_equipo(equipo_id, desde);
-- C-CLIENTES-GERENTE-OFICIAL (2 dic 2026, Gerencia con Richard): el CLIENTE nuevo que llega sin código a
-- una ciudad con Gerente oficial (config `gerente_oficial:<zona>`) queda anotado bajo ese Gerente para que
-- lo vea en «Mi equipo» y le ayude. NO es `miembros_equipo` (esa cuenta conductores y la comisión del
-- equipo) y no da ganancias: es solo para ayudar. Se borra con la cuenta del cliente o del Gerente.
CREATE TABLE IF NOT EXISTS clientes_de_gerente (
  cliente_id TEXT PRIMARY KEY,
  gerente_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS clientes_de_gerente_gerente ON clientes_de_gerente(gerente_id, creado_en);
CREATE TABLE IF NOT EXISTS miembros_equipo (
  usuario_id TEXT PRIMARY KEY,
  equipo_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS miembros_equipo_equipo ON miembros_equipo(equipo_id, creado_en);
-- C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard): el Socio de Flota tiene su código, su enlace /join y
-- su QR. Quien se registra con ese código queda en SU flota (flota_socio) Y sigue en el equipo del Gerente de
-- Zona de su ciudad (miembros_equipo, por la ciudad): no se le quita nada al Gerente. No es una línea con jefe:
-- el socio solo MIRA su flota (no aprueba verificaciones ni saca a nadie). Sin tope de conductores.
CREATE TABLE IF NOT EXISTS socios_flota (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  codigo TEXT NOT NULL UNIQUE,
  -- Su cuenta de Divoox (para entrar a «Mi flota»); vacía hasta que el equipo la une.
  usuario_id TEXT,
  activo INTEGER NOT NULL DEFAULT 1,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS socios_flota_usuario ON socios_flota(usuario_id);
CREATE TABLE IF NOT EXISTS flota_socio (
  usuario_id TEXT PRIMARY KEY,
  socio_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flota_socio_socio ON flota_socio(socio_id, creado_en);
-- C-FLOTA-REGIMEN (16 dic 2026, Richard por Gerencia): cada alta y baja de la flota, con quién la hizo, cuándo,
-- por dónde (su código o el superadmin) y lo que pasó con su saldo al entrar (el regalo que se puso en cero y
-- lo suyo, que queda a su favor). Nunca se borra: es el historial.
CREATE TABLE IF NOT EXISTS flota_altas (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  socio_id TEXT NOT NULL,
  accion TEXT NOT NULL CHECK (accion IN ('alta', 'baja')),
  via TEXT NOT NULL CHECK (via IN ('codigo', 'admin')),
  autor_id TEXT,
  promo_borrado INTEGER NOT NULL DEFAULT 0,
  saldo_propio INTEGER NOT NULL DEFAULT 0,
  moneda TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flota_altas_socio ON flota_altas(socio_id, creado_en);
CREATE INDEX IF NOT EXISTS flota_altas_usuario ON flota_altas(usuario_id, creado_en);
-- C-FLOTA-REGIMEN: el recordatorio del miércoles y el corte del jueves, UNA fila por conductor y semana (con el
-- interruptor flota_cobro_semanal encendido). Un «corte» con deuda pausa al conductor hasta que lo que entre como
-- pago desde ese momento la cubra. La semana es el viernes que la abre (hora de Venezuela).
-- Decisiones de Richard (16 dic 2026): el corte cuenta solo lo trabajado desde la fecha de inicio
-- (config flota_cobro_desde) y desde que entró a la flota; «comision» es eso, «monto» lo que falta pagar
-- (su dinero a favor paga primero). El 3 % del socio sale de «comision» cuando el corte quedó pagado, el
-- jueves siguiente, como saldo a su favor (participacion_en = cuándo se le pagó).
CREATE TABLE IF NOT EXISTS flota_cortes (
  id TEXT PRIMARY KEY,
  semana TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('recordatorio', 'corte')),
  conductor_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto >= 0),
  comision INTEGER NOT NULL DEFAULT 0 CHECK (comision >= 0),
  socio_id TEXT,
  pais TEXT,
  moneda TEXT NOT NULL,
  participacion_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS flota_cortes_una_vez ON flota_cortes(conductor_id, semana, tipo);
CREATE INDEX IF NOT EXISTS flota_cortes_por_pagar ON flota_cortes(tipo, participacion_en);
-- C-FLOTA-REGIMEN: la fecha de inicio del cobro de las flotas (UTC), editable en Configuración. De fábrica, el
-- viernes 18 dic 2026 a las 00:00 de Venezuela (orden de Richard: lo de antes es de gracia).
INSERT OR IGNORE INTO config (clave, valor) VALUES ('flota_cobro_desde', '2026-12-18 04:00:00');
-- C-LINEAS-TAXI (19 nov 2026): una LÍNEA de taxi o mototaxi es un equipo con líder (equipos) más estos datos.
-- Separada de los referidos: entrar a una línea no da premios. Un conductor, una sola línea (miembros_equipo).
CREATE TABLE IF NOT EXISTS lineas (
  equipo_id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'taxi',
  contacto2_nombre TEXT NOT NULL DEFAULT '',
  contacto2_telefono TEXT NOT NULL DEFAULT '',
  conductores_estimados INTEGER,
  telefono_verificado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Las solicitudes del formulario público «Registra tu línea»: nadie crea una línea sin aprobación del equipo.
CREATE TABLE IF NOT EXISTS solicitudes_linea (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  conductores INTEGER NOT NULL DEFAULT 0,
  lider_nombre TEXT NOT NULL,
  lider_telefono TEXT NOT NULL,
  contacto2_nombre TEXT NOT NULL DEFAULT '',
  contacto2_telefono TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente',
  motivo TEXT,
  equipo_id TEXT,
  resuelta_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelta_en TEXT
);
CREATE INDEX IF NOT EXISTS solicitudes_linea_estado ON solicitudes_linea(estado, creado_en);
-- C-LIDER-INVITADO: la línea que espera a un líder que todavía no tiene cuenta de Driver. Cuando se
-- registra con ese celular o correo y abre «Mi línea», la línea se crea sola. Una sola vez.
CREATE TABLE IF NOT EXISTS invitaciones_lider (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  conductores INTEGER,
  lider TEXT NOT NULL,
  lider_telefono_canonico TEXT,
  lider_correo TEXT,
  contacto2_nombre TEXT NOT NULL,
  contacto2_telefono TEXT NOT NULL,
  solicitud_id TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  equipo_id TEXT,
  creado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  usada_en TEXT
);
-- El conductor que pide entrar a una línea (con su código o eligiéndola); el líder acepta o rechaza con un toque.
CREATE TABLE IF NOT EXISTS pedidos_linea (
  usuario_id TEXT PRIMARY KEY,
  equipo_id TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT
);
CREATE INDEX IF NOT EXISTS pedidos_linea_equipo ON pedidos_linea(equipo_id, estado);
-- Cada emergencia avisada a una línea (tope por conductor y por día; ver lineas.ts).
CREATE TABLE IF NOT EXISTS emergencias_linea (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  equipo_id TEXT NOT NULL,
  avisos INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS emergencias_linea_usuario ON emergencias_linea(usuario_id, creado_en);
-- Huella del aparato con el que entra cada persona (antifraude de referidos y regalos; solo sha-256).
CREATE TABLE IF NOT EXISTS aparatos_usuario (
  usuario_id TEXT NOT NULL,
  huella TEXT NOT NULL,
  visto_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, huella)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS aparatos_usuario_huella ON aparatos_usuario(huella);
-- C-RASTRO (22 nov 2026, Richard) — todos los países. El rastro de actividad de cada cuenta, para el
-- equipo (nunca público). `rastro_cuenta`: el alta y cada entrada, con la app, su versión, la
-- plataforma y el país y la ciudad APROXIMADOS de la red (la dirección IP no se guarda). Una fila por
-- alta y una por entrada; nada por mirar. Se borra con la cuenta.
CREATE TABLE IF NOT EXISTS rastro_cuenta (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('alta', 'entrada')),
  app TEXT,
  version TEXT,
  plataforma TEXT,
  pais_red TEXT,
  region_red TEXT,
  ciudad_red TEXT,
  red TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS rastro_cuenta_usuario ON rastro_cuenta(usuario_id, creado_en);
-- Cada paso del registro que la cuenta alcanzó, UNA vez (la primera), con su hora: dice dónde lo
-- dejó y alimenta el embudo de cuentas. Se borra con la cuenta.
CREATE TABLE IF NOT EXISTS embudo_cuenta (
  usuario_id TEXT NOT NULL,
  paso TEXT NOT NULL,
  app TEXT,
  plataforma TEXT,
  pais TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, paso)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS embudo_cuenta_dia ON embudo_cuenta(creado_en);
-- C-FOTO-CARA-A-LA-VISTA (23 nov 2026): los hitos del conductor alrededor de la foto de la cara y de la
-- conexión (vio la tarjeta, abrió la cámara, la subida falló, no lo dejamos conectarse…). UNA fila por
-- cuenta, hito y motivo, la primera vez (nunca una por vistazo). Se borra con la cuenta.
CREATE TABLE IF NOT EXISTS hitos_cuenta (
  usuario_id TEXT NOT NULL,
  hito TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  app TEXT,
  version TEXT,
  plataforma TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, hito, motivo)
) WITHOUT ROWID;
-- Los pasos de ANTES de crear la cuenta (abrió, empezó a llenar, revisó): solo contadores por día,
-- app, plataforma, país y paso. No guarda persona, aparato ni dirección IP.
CREATE TABLE IF NOT EXISTS embudo_anonimo (
  dia TEXT NOT NULL,
  app TEXT NOT NULL,
  plataforma TEXT NOT NULL,
  pais TEXT NOT NULL,
  paso TEXT NOT NULL,
  personas INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, app, plataforma, pais, paso)
) WITHOUT ROWID;
-- C-INTENTOS-ACCESO (24 nov 2026, Richard) — todos los países. Los intentos de crear cuenta, entrar y
-- recuperar la contraseña que NO terminaron bien (los buenos ya quedan en rastro_cuenta): correo
-- escrito, paso, código del error, app y red aproximada. Sin IP ni contraseña. Una fila por intento
-- fallido, con tope diario; se guardan 30 días. Solo lo ve el equipo en el panel.
CREATE TABLE IF NOT EXISTS intentos_acceso (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  accion TEXT NOT NULL,
  paso TEXT,
  correo TEXT,
  codigo TEXT NOT NULL,
  detalle TEXT,
  app TEXT,
  version TEXT,
  plataforma TEXT,
  pais_red TEXT,
  ciudad_red TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS intentos_acceso_fecha ON intentos_acceso(creado_en);
-- C-BANNERS (17 nov 2026, Richard) — todos los países. El administrador de banners del inicio de la app:
-- dos lugares (cabecera y promociones), sin límite de banners. Nada sale al público sin «Aprobar y
-- publicar» (estado publicado). Destino al tocar, ciudades y países, fechas, peso y orden. La app los
-- lee por GET /datos/banners (solo lectura, con caché corta: mirar no escribe).
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  -- C-TUTORIALES-VIDEO: la app donde sale (el cliente o el conductor). La rehace esquemaBanners.ts.
  app TEXT NOT NULL DEFAULT 'cliente' CHECK (app IN ('cliente', 'conductor')),
  lugar TEXT NOT NULL CHECK (lugar IN ('cabecera', 'promociones')),
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado', 'pausado')),
  imagen TEXT NOT NULL DEFAULT '',
  titulo_es TEXT NOT NULL DEFAULT '',
  titulo_en TEXT NOT NULL DEFAULT '',
  texto_es TEXT NOT NULL DEFAULT '',
  texto_en TEXT NOT NULL DEFAULT '',
  destino_tipo TEXT NOT NULL DEFAULT 'servicio' CHECK (destino_tipo IN ('servicio', 'restaurante', 'tienda', 'cupon', 'video', 'pantalla', 'guia')),
  destino_valor TEXT NOT NULL DEFAULT '',
  codigo TEXT NOT NULL DEFAULT '',
  -- Listas en JSON: ids de zonas (ciudades) y códigos de país. Las dos vacías = sale en todas partes.
  zonas TEXT NOT NULL DEFAULT '[]',
  paises TEXT NOT NULL DEFAULT '[]',
  inicio TEXT,
  fin TEXT,
  peso INTEGER NOT NULL DEFAULT 1 CHECK (peso BETWEEN 1 AND 100),
  orden INTEGER NOT NULL DEFAULT 0,
  idea TEXT NOT NULL DEFAULT '',
  creado_por TEXT,
  aprobado_por TEXT,
  aprobado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Sin índice extra: la tabla es chica y la ruta pública la lee una vez por minuto (caché en memoria).
-- El tope diario de imágenes con IA vive en `config` (claves ia_banners:<día>), sin tabla propia.

-- C-TUTORIALES-VIDEO (13 dic 2026): el video de cada tutorial del «Manual de arranque», por idioma
-- (la lista de tutoriales vive en el código: packages/compartido/src/tutoriales.ts). El archivo y la
-- carátula viven en el almacén del sitio (tutoriales/…); aquí solo la dirección y sus datos.
CREATE TABLE IF NOT EXISTS tutoriales_videos (
  tutorial TEXT NOT NULL,
  idioma TEXT NOT NULL CHECK (idioma IN ('es', 'en')),
  archivo TEXT NOT NULL,
  portada TEXT NOT NULL DEFAULT '',
  bytes INTEGER NOT NULL,
  segundos INTEGER NOT NULL DEFAULT 0,
  ancho INTEGER NOT NULL DEFAULT 0,
  alto INTEGER NOT NULL DEFAULT 0,
  subido_por TEXT,
  subido_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tutorial, idioma)
) WITHOUT ROWID;
-- Cuántas veces se abrió y se terminó cada tutorial, por día e idioma: una escritura al abrir y una
-- al terminar, como mucho (nunca por segundo visto).
CREATE TABLE IF NOT EXISTS tutoriales_vistas (
  dia TEXT NOT NULL,
  tutorial TEXT NOT NULL,
  idioma TEXT NOT NULL,
  abiertos INTEGER NOT NULL DEFAULT 0,
  terminados INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, tutorial, idioma)
) WITHOUT ROWID;

-- C-CAMILA (17 nov 2026, piloto de El Vigía y Tucaní, después el mundo): «Camila Campos», la
-- asistente de soporte de Divoox para conductores y líderes de equipo. UN cerebro y UNA memoria por
-- persona (tablas WITHOUT ROWID: sin índice aparte de su llave, para que el canario lea poco): la persona se une por su cuenta, su correo verificado o su teléfono verificado, venga por
-- el chat de la web, el de la app Driver o el correo (SMS y WhatsApp quedan listos y apagados).
CREATE TABLE IF NOT EXISTS camila_personas (
  id TEXT PRIMARY KEY,
  usuario_id TEXT,
  correo TEXT COLLATE NOCASE,
  telefono TEXT,
  visitante_hash TEXT,
  nombre TEXT NOT NULL DEFAULT '',
  idioma TEXT NOT NULL DEFAULT 'es',
  pais TEXT NOT NULL DEFAULT '',
  -- La ciudad (de su cuenta de conductor): el equipo de una ciudad solo ve las conversaciones de la suya.
  zona_id TEXT,
  resumen TEXT NOT NULL DEFAULT '',
  canal_ultimo TEXT NOT NULL DEFAULT 'web',
  mensajes INTEGER NOT NULL DEFAULT 0,
  -- Una persona del equipo tomó el hilo: Camila no contesta hasta esta hora (o hasta que se lo devuelvan).
  humano_hasta TEXT,
  humano_id TEXT,
  aviso_ia_dado INTEGER NOT NULL DEFAULT 0,
  -- C-CAMILA-REPORTE-CONVERSADO: el contacto que la persona DIJO en el chat para que le avisen (sin
  -- verificar; nunca sirve para entrar ni para unir fichas). Con él Camila la recuerda al volver.
  contacto_correo TEXT,
  contacto_telefono TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS camila_personas_usuario ON camila_personas(usuario_id) WHERE usuario_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS camila_personas_correo ON camila_personas(correo) WHERE correo IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS camila_personas_telefono ON camila_personas(telefono) WHERE telefono IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS camila_personas_visitante ON camila_personas(visitante_hash) WHERE visitante_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS camila_mensajes (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('web', 'app', 'correo', 'sms', 'whatsapp')),
  autor TEXT NOT NULL CHECK (autor IN ('persona', 'camila', 'equipo')),
  autor_id TEXT,
  texto TEXT NOT NULL,
  herramienta TEXT,
  -- C-CAMILA-REPORTAR: la persona reportó esta respuesta de Camila (contenido generado por IA).
  reportado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Solo referencias de soporte. Las verificaciones siguen su circuito privado.
CREATE TABLE IF NOT EXISTS soporte_medios_wa (
  mensaje_id TEXT PRIMARY KEY REFERENCES camila_mensajes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK(tipo IN ('image','audio','video','document')),
  media_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS camila_mensajes_hilo ON camila_mensajes(persona_id, creado_en);
-- C-CAMILA-ESCUCHA (26 dic 2026): cada audio (y después cada foto, video o documento) que Camila recibe
-- deja UNA fila con lo que pasó: si llegó, si se bajó, si se transcribió y qué se entendió. El archivo no
-- se guarda; `texto` es lo transcrito o leído (el mismo mensaje del hilo). De aquí cuenta el panel.
CREATE TABLE IF NOT EXISTS camila_medios (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  canal TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK(tipo IN ('audio','image','video','document')),
  media_id TEXT,
  estado TEXT NOT NULL,
  detalle TEXT,
  mime TEXT,
  bytes INTEGER,
  duracion_ms INTEGER,
  idioma TEXT,
  texto TEXT,
  dudosos INTEGER NOT NULL DEFAULT 0,
  motor TEXT,
  microdolares INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS camila_medios_dia ON camila_medios(creado_en);
CREATE INDEX IF NOT EXISTS camila_medios_persona ON camila_medios(persona_id, creado_en);
-- C-CAMILA-AUDIO-SIN-ESPERA (27 dic 2026): la nota de voz que se está atendiendo. Se apunta antes de
-- contestarle al aviso y se borra al terminar; el reloj retoma la que quedó cortada. Sin nombre ni teléfono.
CREATE TABLE IF NOT EXISTS whatsapp_en_curso (
  wamid TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  media_id TEXT,
  -- El id con que su mensaje entra al hilo: así otra vuelta sabe si ya entró.
  mensaje_id TEXT NOT NULL,
  marca TEXT NOT NULL,
  -- 1 cuando ya se oyó; `texto` es lo oído (NULL si no se pudo).
  oido INTEGER NOT NULL DEFAULT 0,
  texto TEXT,
  tomas INTEGER NOT NULL DEFAULT 0,
  -- Quién lo atiende ahora y desde cuándo (vence sola).
  reserva TEXT,
  reservado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS camila_casos (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  resumen TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT 'ayuda',
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT,
  cerrado_por TEXT
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_casos_abiertos ON camila_casos(estado, creado_en);
-- C-CAMILA-CIERRE-ROBOT (29 nov 2026): el aviso «si no nos escribes, cerramos tu caso mañana» y el
-- cierre por el robot de un caso sin noticias de la persona. Una fila por caso (tabla nueva: ninguna
-- columna nueva en tablas viejas).
CREATE TABLE IF NOT EXISTS camila_casos_cierre (
  caso_id TEXT PRIMARY KEY,
  avisado_en TEXT,
  cerrado_en TEXT
) WITHOUT ROWID;
-- C-CAMILA-RETOMA (12 dic 2026): la pasada del reloj sobre los casos que Camila no pudo contestar.
-- Una fila por caso: cada caso se intenta UNA sola vez (nunca dos respuestas a la misma pregunta).
CREATE TABLE IF NOT EXISTS camila_casos_retomados (
  caso_id TEXT PRIMARY KEY,
  en TEXT NOT NULL DEFAULT (datetime('now')),
  resultado TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS camila_sin_respuesta (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  pregunta TEXT NOT NULL,
  idioma TEXT NOT NULL DEFAULT 'es',
  propuesta_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_sin_respuesta_pendientes ON camila_sin_respuesta(propuesta_id, creado_en);
-- Lo que Camila sabe además de Docs: SOLO lo aprobado por el equipo (estado «aprobada»).
CREATE TABLE IF NOT EXISTS camila_conocimiento (
  id TEXT PRIMARY KEY,
  pregunta_es TEXT NOT NULL DEFAULT '',
  pregunta_en TEXT NOT NULL DEFAULT '',
  respuesta_es TEXT NOT NULL DEFAULT '',
  respuesta_en TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'aprobada', 'rechazada')),
  veces INTEGER NOT NULL DEFAULT 1,
  semana TEXT NOT NULL DEFAULT '',
  decidido_por TEXT,
  decidido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
-- C-CAMILA-PROBLEMAS (24 dic 2026): los problemas que se repiten en los casos y tickets ya cerrados,
-- por tema, país y tipo de usuario, y la solución que el equipo aprobó para cada uno. Sin persona:
-- ni nombre, ni contacto, ni texto de nadie (los títulos y la solución pasan el filtro del código).
CREATE TABLE IF NOT EXISTS camila_problemas (
  id TEXT PRIMARY KEY,
  tema TEXT NOT NULL,
  pais TEXT NOT NULL DEFAULT '',
  papel TEXT NOT NULL DEFAULT 'visitante' CHECK (papel IN ('cliente', 'conductor', 'comercio', 'empresa', 'visitante')),
  titulo_es TEXT NOT NULL DEFAULT '',
  titulo_en TEXT NOT NULL DEFAULT '',
  frases TEXT NOT NULL DEFAULT '',
  sensible INTEGER NOT NULL DEFAULT 0,
  veces INTEGER NOT NULL DEFAULT 0,
  cuentas INTEGER NOT NULL DEFAULT 0,
  confirmados INTEGER NOT NULL DEFAULT 0,
  presuntos INTEGER NOT NULL DEFAULT 0,
  primera_vez TEXT NOT NULL,
  ultima_vez TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'sin' CHECK (estado IN ('sin', 'propuesta', 'aprobada', 'apagada')),
  respuesta_es TEXT NOT NULL DEFAULT '',
  respuesta_en TEXT NOT NULL DEFAULT '',
  fuente TEXT NOT NULL DEFAULT '',
  usos INTEGER NOT NULL DEFAULT 0,
  fallos INTEGER NOT NULL DEFAULT 0,
  decidido_por TEXT,
  decidido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS camila_problemas_unico ON camila_problemas(tema, pais, papel);
CREATE INDEX IF NOT EXISTS camila_problemas_veces ON camila_problemas(veces);
CREATE INDEX IF NOT EXISTS camila_problemas_vivas ON camila_problemas(estado, papel, pais);
-- Cada caso o ticket se mira UNA sola vez: su fila es la marca. `cuenta` es una casilla numérica de
-- la cuenta (no su identificador), solo para contar cuentas distintas.
CREATE TABLE IF NOT EXISTS camila_problema_casos (
  fuente TEXT NOT NULL CHECK (fuente IN ('caso', 'ticket')),
  origen_id TEXT NOT NULL,
  problema_id TEXT,
  cuenta INTEGER NOT NULL DEFAULT 0,
  resuelto TEXT NOT NULL DEFAULT '' CHECK (resuelto IN ('', 'confirmado', 'presunto')),
  dia TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (fuente, origen_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_problema_casos_dia ON camila_problema_casos(problema_id, dia);
-- El gasto de IA de cada día, en millonésimas de dólar: el tope diario se mira aquí antes de cada llamada.
CREATE TABLE IF NOT EXISTS camila_gasto (
  dia TEXT PRIMARY KEY,
  microdolares INTEGER NOT NULL DEFAULT 0,
  llamadas INTEGER NOT NULL DEFAULT 0,
  regalos INTEGER NOT NULL DEFAULT 0,
  avisado INTEGER NOT NULL DEFAULT 0,
  -- Capturas de reportes de fallo guardadas hoy (tope por día) y si ya salió el resumen diario de fallos.
  capturas INTEGER NOT NULL DEFAULT 0,
  resumen_fallos INTEGER NOT NULL DEFAULT 0,
  -- Fichas anónimas nuevas del chat de la web y correos de «caso nuevo» al equipo, con tope por día.
  anonimos INTEGER NOT NULL DEFAULT 0,
  casos INTEGER NOT NULL DEFAULT 0,
  -- El último fallo del modelo de IA de hoy (Gemini caído, modelo retirado, saldo agotado): lo ve el canario.
  error_en TEXT,
  error TEXT
) WITHOUT ROWID;
-- Cuántos códigos se mandaron HOY a cada dirección de destino (tope por dirección y por día: nadie usa
-- «unir el chat a tu correo» para llenarle el buzón a un tercero). La tarea diaria `camila_limpieza` del reloj borra los días anteriores.
CREATE TABLE IF NOT EXISTS camila_codigos_dia (
  correo TEXT NOT NULL COLLATE NOCASE,
  dia TEXT NOT NULL,
  enviados INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (correo, dia)
) WITHOUT ROWID;
-- A qué conductores aprobados ya se les contó a su líder (una sola vez). El equipo y su código viven
-- en `equipos` y `miembros_equipo` (C-REFERIDOS-EQUIPOS): aquí no se duplica nada.
CREATE TABLE IF NOT EXISTS camila_avisos_lider (
  conductor_id TEXT PRIMARY KEY,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
-- El código de 6 dígitos para unir el chat de la web con un correo (verificar que es suyo).
CREATE TABLE IF NOT EXISTS camila_codigos (
  persona_id TEXT PRIMARY KEY,
  correo TEXT NOT NULL COLLATE NOCASE,
  codigo_hash TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  vence_en TEXT NOT NULL
) WITHOUT ROWID;

-- C-CAMILA-FALLOS (18 nov 2026, Richard): Camila es la fuente para autorrepararnos. Cuando alguien
-- describe algo que falla, abre un REPORTE DE FALLO: pregunta como un técnico, pide una captura y adjunta
-- sola el contexto. Los reportes parecidos se agrupan en UN fallo con contador (camila_fallos).
CREATE TABLE IF NOT EXISTS camila_fallos (
  id TEXT PRIMARY KEY,
  huella TEXT NOT NULL UNIQUE,
  codigo TEXT NOT NULL,
  tipo TEXT NOT NULL,
  titulo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'nuevo' CHECK (estado IN ('nuevo', 'arreglado')),
  reportes INTEGER NOT NULL DEFAULT 0,
  primera_vez TEXT NOT NULL DEFAULT (datetime('now')),
  ultima_vez TEXT NOT NULL DEFAULT (datetime('now')),
  -- Cuántos reportes de este fallo ya leyó una sesión de desarrollo por la puerta con token.
  entregados INTEGER NOT NULL DEFAULT 0,
  arreglado_en TEXT,
  arreglado_por TEXT,
  nota_arreglo TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_fallos_recientes ON camila_fallos(estado, ultima_vez);
CREATE TABLE IF NOT EXISTS camila_reportes_fallo (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  fallo_id TEXT,
  tipo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'preguntando' CHECK (estado IN ('preguntando', 'captura', 'completo', 'cancelado')),
  paso INTEGER NOT NULL DEFAULT 0,
  inicial TEXT NOT NULL,
  -- Las preguntas que se le hicieron (fijadas al abrir el reporte) y lo que contestó, como DATO.
  preguntas_json TEXT NOT NULL DEFAULT '[]',
  respuestas_json TEXT NOT NULL DEFAULT '[]',
  -- Lo que Camila adjunta sola: versión de la app, aparato, idioma, ciudad, viaje o pedido, errores, hora.
  contexto_json TEXT NOT NULL DEFAULT '{}',
  -- La captura vive en el almacén privado (camila-fallos/<reporte>): se borra a los 90 días o con la cuenta.
  captura_clave TEXT,
  captura_tipo TEXT,
  avisado_arreglo INTEGER NOT NULL DEFAULT 0,
  -- C-CAMILA-REPORTE-CONVERSADO (19 nov 2026): lo que el reporte reunió conversando (qué pasó, dónde,
  -- nombre y contacto, y qué se pidió ya), el resumen del caso, lo que se leyó en la captura y las vueltas.
  campos_json TEXT NOT NULL DEFAULT '{}',
  resumen TEXT NOT NULL DEFAULT '',
  captura_lectura TEXT NOT NULL DEFAULT '',
  turnos INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- El último movimiento: un reporte abierto sin movimiento en 30 minutos se cierra solo.
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  completo_en TEXT
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_reportes_persona ON camila_reportes_fallo(persona_id, estado);
-- Como mucho UN reporte abierto por persona.
CREATE UNIQUE INDEX IF NOT EXISTS camila_reportes_abierto ON camila_reportes_fallo(persona_id) WHERE estado IN ('preguntando', 'captura');
CREATE INDEX IF NOT EXISTS camila_reportes_fallo_id ON camila_reportes_fallo(fallo_id);
-- C-CAMILA-REPORTE-CONVERSADO: las imágenes que la persona adjunta en el chat. Nacen PENDIENTES (en el
-- borrador del mensaje, sin mensaje_id) y se unen a su mensaje al enviarlo. Privadas: solo las ve su
-- dueña y el equipo. Se borran a los 90 días, con la cuenta, o al día si nunca se enviaron.
CREATE TABLE IF NOT EXISTS camila_adjuntos (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  clave TEXT NOT NULL,
  tipo TEXT NOT NULL,
  mensaje_id TEXT,
  reporte_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_adjuntos_persona ON camila_adjuntos(persona_id, mensaje_id);
CREATE INDEX IF NOT EXISTS camila_adjuntos_mensaje ON camila_adjuntos(mensaje_id) WHERE mensaje_id IS NOT NULL;
-- C-CAMILA-CORREO-HILO (20 nov 2026): los correos que entran a la conversación de Camila. Una fila por
-- correo recibido (su identificador evita atenderlo dos veces y sirve para contestar en el mismo
-- hilo). El texto vive en camila_mensajes; aquí solo van las cabeceras del hilo. Un solo índice.
CREATE TABLE IF NOT EXISTS camila_correos (
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  message_id TEXT NOT NULL UNIQUE,
  -- La dirección tal como la escribió quien manda (la respuesta sale a esa, no a su forma canónica).
  de TEXT NOT NULL DEFAULT '',
  asunto TEXT NOT NULL DEFAULT '',
  referencias TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS camila_correos_persona ON camila_correos(persona_id, creado_en);
-- La cuenta del día de la entrada de correo (una fila por día): topes y canario. Una escritura por correo.
CREATE TABLE IF NOT EXISTS camila_correo_dia (
  dia TEXT PRIMARY KEY,
  recibidos INTEGER NOT NULL DEFAULT 0,
  atendidos INTEGER NOT NULL DEFAULT 0,
  ignorados INTEGER NOT NULL DEFAULT 0,
  error_en TEXT,
  error TEXT
) WITHOUT ROWID;
-- Preguntas de diagnóstico que el equipo agrega por tipo de fallo. Camila usa solo las aprobadas.
CREATE TABLE IF NOT EXISTS camila_preguntas (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  pregunta_es TEXT NOT NULL,
  pregunta_en TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'aprobada', 'retirada')),
  propuesta_por TEXT,
  decidido_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
-- C-OCHO-ICONOS-SIEMPRE (18 nov 2026): «Avísame cuando llegue» de un servicio que todavía no abre en
-- la zona. Se escribe SOLO al tocar el botón; una fila por dueño (cuenta, o huella del aparato sin
-- cuenta), servicio y zona (o coordenadas redondeadas si la zona no se conoce). Sin índices de más.
CREATE TABLE IF NOT EXISTS avisos_servicio (
  dueno TEXT NOT NULL,
  servicio TEXT NOT NULL,
  zona_clave TEXT NOT NULL DEFAULT '',
  usuario_id TEXT,
  aparato TEXT,
  zona_id TEXT,
  lat REAL,
  lng REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (dueno, servicio, zona_clave)
) WITHOUT ROWID;
-- Para el tope diario de filas nuevas (una lectura corta por toque, no un recorrido de la tabla).
CREATE INDEX IF NOT EXISTS avisos_servicio_dia ON avisos_servicio(creado_en);

-- C-BUSCADOR-SIN-RESULTADO (12 dic 2026, orden de Richard): lo que la gente busca en Docs y no
-- encuentra, para sumar sinónimos y guías que faltan. Sin datos personales: solo la palabra (sin
-- acentos ni mayúsculas) y el idioma. Una fila por palabra con su contador, no una por búsqueda.
CREATE TABLE IF NOT EXISTS docs_busquedas_sin_resultado (
  termino TEXT NOT NULL,
  idioma TEXT NOT NULL,
  veces INTEGER NOT NULL DEFAULT 1,
  primera_en TEXT NOT NULL DEFAULT (datetime('now')),
  ultima_en TEXT NOT NULL DEFAULT (datetime('now')),
  atendida_en TEXT,
  PRIMARY KEY (termino, idioma)
) WITHOUT ROWID;
-- Para el tope diario de palabras tocadas (una lectura corta, no un recorrido de la tabla).
CREATE INDEX IF NOT EXISTS docs_busquedas_sin_resultado_dia ON docs_busquedas_sin_resultado(ultima_en);

-- =====================================================================================
-- C-AGENTE-DIVOOX (18 nov 2026) — todos los países con prepago; arranca en Venezuela.
-- El Agente Divoox es una persona de confianza de la ciudad que PAGA en efectivo las ganancias de
-- los conductores y les VENDE saldo. Ficha: docs/investigaciones-rea/2026-11-18-agente-divoox-redes-de-agentes.md.
-- Su cuenta NO vive en `usuarios`: tiene su propia tabla y sus propias sesiones, así una sesión de
-- agente no abre ninguna otra ruta del sistema (privilegio mínimo por construcción).
-- Sus disparadores (apartar, devolver, bajar el fondo, acreditar) los crea el servidor al arrancar:
-- apps/servidor/src/esquemaAgentes.ts (el divisor de la plataforma corta mal los disparadores).
-- =====================================================================================
CREATE TABLE IF NOT EXISTS agentes (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
  telefono TEXT,
  idioma TEXT NOT NULL DEFAULT 'es',
  zona_id TEXT NOT NULL,
  direccion TEXT NOT NULL DEFAULT '',
  horario TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'suspendido')),
  clave_hash TEXT,
  -- Topes del agente (centavos): por pago, pagos por día, por venta y ventas sin entregar a Divoox.
  tope_pago INTEGER NOT NULL DEFAULT 10000 CHECK (tope_pago > 0),
  tope_dia INTEGER NOT NULL DEFAULT 50000 CHECK (tope_dia > 0),
  tope_venta INTEGER NOT NULL DEFAULT 10000 CHECK (tope_venta > 0),
  tope_deuda INTEGER NOT NULL DEFAULT 50000 CHECK (tope_deuda > 0),
  -- Por debajo de esto se avisa al equipo (una vez cada 12 horas).
  aviso_fondo INTEGER NOT NULL DEFAULT 5000 CHECK (aviso_fondo >= 0),
  avisado_fondo_en TEXT,
  -- C-CAJA-SIN-NEGATIVO (9 dic 2026): «Avisarme cuando el fondo baje de» en bolívares (céntimos). Sin
  -- valor se usa aviso_fondo (USD) a la tasa del día.
  aviso_fondo_bs INTEGER,
  -- Códigos de cobro mal escritos seguidos; al llegar al tope el panel de pagos queda bloqueado.
  codigos_fallidos INTEGER NOT NULL DEFAULT 0,
  bloqueado_en TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-AGENTE-PIN (30 nov 2026): huella del PIN de 4 números que confirma cada pago, venta y anulación.
  pin_hash TEXT,
  pin_fallidos INTEGER NOT NULL DEFAULT 0,
  -- C-AGENTE-LIMITES: tope de lo vendido en 24 horas (sin valor = el de fábrica).
  tope_venta_dia INTEGER,
  -- C-AGENTE-ROL: la cuenta de Divoox desde la que el equipo lo nombró agente (si la hay).
  usuario_id TEXT,
  -- C-AGENTE-COMISION-10: comisión propia del agente en puntos básicos (sin valor = la de su ciudad).
  comision_bp INTEGER,
  -- C-AGENTES-CERCA: dónde atiende (para «Agentes cerca de ti» en Driver).
  lat REAL,
  lng REAL,
  -- C-PALANCA-KYC (11 dic 2026): «Puede verificar conductores (KYC)». El Gerente de Zona nace encendido.
  puede_kyc INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS agentes_zona ON agentes(zona_id, estado);

-- Sesión corta del agente (el token nunca se guarda: solo su huella). `verificada` = pasó el segundo paso.
CREATE TABLE IF NOT EXISTS agentes_sesiones (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  verificada INTEGER NOT NULL DEFAULT 0,
  codigo_hash TEXT,
  codigo_expira_en TEXT,
  codigo_intentos INTEGER NOT NULL DEFAULT 0,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  vista_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  -- C-GERENTE-OPERACIONES (8 dic 2026): la sesión es de un Gerente de Operaciones de ese Gerente
  -- (sin valor = la del propio Gerente de Zona).
  operador_id TEXT
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS agentes_sesiones_agente ON agentes_sesiones(agente_id);

-- Enlace de un solo uso para que el agente cree (o cambie) su contraseña. Solo la huella.
CREATE TABLE IF NOT EXISTS agentes_enlaces (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  expira_en TEXT NOT NULL,
  usado_en TEXT
) WITHOUT ROWID;

-- El libro del agente: su fondo (lo que Divoox le dio para pagar) y lo que debe por saldo vendido.
-- Solo crece; la referencia es única (repetir una operación no la duplica).
CREATE TABLE IF NOT EXISTS agente_libro (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  cuenta TEXT NOT NULL CHECK (cuenta IN ('fondo', 'deuda')),
  monto INTEGER NOT NULL CHECK (monto <> 0),
  concepto TEXT NOT NULL,
  referencia TEXT NOT NULL UNIQUE,
  motivo TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CARGAR-SALDO-GERENTE: la captura del pago (privada, en el almacén) y, si pagó en bolívares, lo que
  -- pagó y la tasa con que se convirtió.
  captura TEXT,
  bolivares INTEGER,
  tasa REAL
);
CREATE INDEX IF NOT EXISTS agente_libro_cuenta ON agente_libro(agente_id, cuenta);

-- C-GERENTE-DOS-CAJAS (8 dic 2026, Richard): el fondo para pagar a los conductores, en BOLÍVARES tal
-- cual los transfirió Divoox (céntimos). Aquí solo van las cargas y devoluciones; lo pagado sale de los
-- retiros y cobros que el Gerente marcó pagados (con la tasa BCV del día del pago). Lo anotado no se
-- cambia ni se borra.
CREATE TABLE IF NOT EXISTS gerente_fondo_bs (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  monto INTEGER NOT NULL CHECK (monto <> 0),
  concepto TEXT NOT NULL CHECK (concepto IN ('carga', 'devolucion')),
  referencia TEXT NOT NULL UNIQUE,
  captura TEXT,
  -- Si Divoox le mandó dólares a esta caja: los dólares (centavos) y la tasa con que se pasaron a Bs.
  usd INTEGER,
  tasa REAL,
  motivo TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS gerente_fondo_bs_agente ON gerente_fondo_bs(agente_id, creado_en);

-- Cada acción del agente en su panel (entrar, buscar un código, pagar, vender, fallos).
CREATE TABLE IF NOT EXISTS agente_acciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agente_id TEXT NOT NULL,
  accion TEXT NOT NULL,
  objeto TEXT NOT NULL DEFAULT '',
  detalle TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS agente_acciones_agente ON agente_acciones(agente_id, id);

-- C-PROMO-GERENTE (6 dic 2026, orden de Richard vía Gerencia) — todos los países. El saldo promocional
-- del Gerente de Zona: un libro APARTE de su venta de saldo. Divoox se lo carga (o le retira lo no
-- usado) y él lo da a conductores o clientes con un motivo. Nunca entra en ventas_saldo_agente ni en
-- agente_libro: no cuenta para su comisión del 10 % ni para su entrega del lunes. Solo se agregan
-- filas (los disparadores de esquemaAgentes.ts impiden cambiarlas, borrarlas o quedar en negativo).
CREATE TABLE IF NOT EXISTS promo_gerente_libro (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  concepto TEXT NOT NULL CHECK (concepto IN ('carga', 'retiro', 'entrega', 'devolucion')),
  monto INTEGER NOT NULL CHECK (monto <> 0),
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  persona_id TEXT,
  persona_tipo TEXT CHECK (persona_tipo IS NULL OR persona_tipo IN ('conductor', 'cliente')),
  motivo TEXT NOT NULL,
  prueba TEXT NOT NULL DEFAULT '',
  autor_id TEXT NOT NULL,
  referencia TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS promo_gerente_libro_agente ON promo_gerente_libro(agente_id, creado_en);
CREATE INDEX IF NOT EXISTS promo_gerente_libro_persona ON promo_gerente_libro(persona_id, creado_en);

-- C-GERENTE-OPERACIONES (8 dic 2026, orden de Richard) — todos los países. El Gerente de Operaciones
-- trabaja para un Gerente de Zona y opera su zona con sus mismas herramientas, pero nunca ve el dinero
-- del Gerente (ganancias, comisiones, deuda con Divoox, entrega semanal). Entra con su propio celular,
-- código por WhatsApp y su propio PIN. No tiene código de equipo propio. `parte_bp`: su parte de las
-- ganancias semanales del Gerente en puntos básicos (1000 = 10 %); la paga el Gerente de su bolsillo.
-- Topes diarios opcionales (sin valor = sin tope propio). Quitar no borra: estado 'quitado'.
CREATE TABLE IF NOT EXISTS gerentes_operaciones (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL,
  idioma TEXT NOT NULL DEFAULT 'es',
  parte_bp INTEGER NOT NULL DEFAULT 0 CHECK (parte_bp BETWEEN 0 AND 5000),
  tope_venta_dia INTEGER CHECK (tope_venta_dia IS NULL OR tope_venta_dia > 0),
  tope_pago_dia INTEGER CHECK (tope_pago_dia IS NULL OR tope_pago_dia > 0),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'pausado', 'quitado')),
  pin_hash TEXT,
  pin_fallidos INTEGER NOT NULL DEFAULT 0,
  bloqueado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cambiado_en TEXT,
  -- C-PALANCA-KYC (11 dic 2026): el gerente de operaciones nace APAGADO; lo enciende el superadministrador.
  puede_kyc INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS gerentes_operaciones_agente ON gerentes_operaciones(agente_id, estado);

-- La firma de cada movimiento del panel del Gerente: quién lo hizo (`operador_id` sin valor = el propio
-- Gerente de Zona). `efectivo`: lo que cambia el efectivo en mano de esa persona (+ venta en efectivo,
-- − pago en efectivo, − entrega al Gerente, + efectivo que el Gerente le da). Solo crece.
CREATE TABLE IF NOT EXISTS operaciones_firmas (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  operador_id TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('venta', 'venta_comercio', 'pago', 'retiro', 'promo', 'registro', 'verificacion', 'anulacion', 'entrega', 'adelanto')),
  objeto TEXT NOT NULL DEFAULT '',
  persona TEXT NOT NULL DEFAULT '',
  monto INTEGER NOT NULL DEFAULT 0,
  efectivo INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS operaciones_firmas_agente ON operaciones_firmas(agente_id, creado_en);
CREATE INDEX IF NOT EXISTS operaciones_firmas_operador ON operaciones_firmas(operador_id, creado_en);
CREATE INDEX IF NOT EXISTS operaciones_firmas_objeto ON operaciones_firmas(objeto);

-- C-GERENTE-OPERACIONES (8 dic 2026): cuándo entra y sale cada Gerente de Operaciones. Una fila por
-- sesión: la entrada, su último uso (se toca cada cinco minutos como mucho) y la salida con su motivo
-- (salió, otro aparato, pausado, quitado, PIN nuevo, celular cambiado). Sin salida y con uso reciente
-- = conectado ahora. Solo lo ve su Gerente de Zona.
CREATE TABLE IF NOT EXISTS operaciones_conexiones (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  operador_id TEXT NOT NULL,
  entrada_en TEXT NOT NULL DEFAULT (datetime('now')),
  ultima_en TEXT NOT NULL DEFAULT (datetime('now')),
  salida_en TEXT,
  motivo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS operaciones_conexiones_operador ON operaciones_conexiones(operador_id, entrada_en);

-- C-OPERACIONES-PERFIL (8 dic 2026, Richard): el alta pide solo nombre, WhatsApp y ciudad; lo demás lo
-- llena el Gerente de Operaciones en «Mi perfil»: su foto, la foto de su cédula y de su RIF (claves del
-- almacén, privadas), correo, dirección donde atiende con su punto, horario y su pago móvil para cobrar
-- el saldo que vende (banco, teléfono afiliado, cédula y titular). Nada bloquea entrar ni trabajar; sin
-- pago móvil (donde el país lo usa) no vende saldo. Una fila por persona.
CREATE TABLE IF NOT EXISTS operaciones_perfil (
  operador_id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  foto TEXT,
  cedula_foto TEXT,
  rif_foto TEXT,
  correo TEXT,
  direccion TEXT,
  lat REAL,
  lng REAL,
  horario TEXT,
  pm_banco TEXT,
  pm_telefono TEXT,
  pm_documento TEXT,
  pm_titular TEXT,
  actualizado_en TEXT
);
CREATE INDEX IF NOT EXISTS operaciones_perfil_agente ON operaciones_perfil(agente_id);

-- El servicio se enciende por ciudad (apagado de fábrica). Mínimo del cobro y tope diario por conductor.
CREATE TABLE IF NOT EXISTS agentes_ciudad (
  zona_id TEXT PRIMARY KEY,
  activo INTEGER NOT NULL DEFAULT 0,
  -- En qué se entrega el efectivo en esa ciudad: dólares (solo enteros; el resto queda en la
  -- billetera) o bolívares (monto exacto a la tasa del día FIJADA al pedir el código).
  paga_en TEXT NOT NULL DEFAULT 'USD' CHECK (paga_en IN ('USD', 'VES')),
  minimo INTEGER NOT NULL DEFAULT 500 CHECK (minimo >= 100),
  tope_conductor_dia INTEGER NOT NULL DEFAULT 20000 CHECK (tope_conductor_dia > 0),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-AGENTE-COMISION (30 nov 2026): comisión del agente sobre lo vendido, en centésimas de punto
  -- (250 = 2,5 %). SIN VALOR hasta que Richard la decida: sin valor no se calcula ninguna comisión.
  comision_bp INTEGER,
  -- C-AGENTE-DOBLE-FIRMA: desde este monto (centavos) un fondo necesita la firma de otra persona.
  doble_firma_desde INTEGER,
  -- C-SALDO-PREPAGO-GERENTE (8 dic 2026): cómo cobra el Gerente su comisión cuando su saldo para vender
  -- es prepago: 'sumar_saldo' (cada lunes a su saldo), 'pago_aparte' o 'descuento_carga'.
  comision_saldo TEXT NOT NULL DEFAULT 'sumar_saldo',
  -- C-EFECTIVO-EN (9 dic 2026): en qué se entrega el efectivo del código de cobro ('USD' o 'VES'). Sin
  -- valor hereda paga_en. paga_en sigue decidiendo el modo de la venta de saldo.
  efectivo_en TEXT CHECK (efectivo_en IS NULL OR efectivo_en IN ('USD', 'VES')),
  -- C-VENTA-MINIMA-GERENTE (13 dic 2026, Richard): lo menos que vende el Gerente de una vez, en
  -- centavos de dólar. Sin valor rige el de fábrica (2 dólares). No es el mínimo del cobro en efectivo.
  venta_minima INTEGER CHECK (venta_minima IS NULL OR venta_minima >= 100),
  -- C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard): quién confirma las recargas por pago móvil de la
  -- ciudad. Sin valor, el Gerente de Zona de la ciudad.
  recargas_agente_id TEXT
) WITHOUT ROWID;

-- C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard): el conductor le pagó por pago móvil al responsable de su
-- ciudad y tocó «Ya pagué». Monto en centavos de dólar de saldo; en bolívares, la tasa y los bolívares
-- quedan FIJADOS al pedir. «Sí llegó» acredita con la venta de saldo de siempre (venta_id).
CREATE TABLE IF NOT EXISTS recargas_pago_movil (
  id TEXT PRIMARY KEY,
  -- Sin REFERENCES, como ventas_saldo_agente: borrar una cuenta no recorre esta tabla (C-LECTURAS).
  conductor_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  agente_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  pagado_en TEXT NOT NULL CHECK (pagado_en IN ('USD', 'VES')),
  tasa REAL,
  tasa_fecha TEXT,
  bs INTEGER,
  referencia TEXT NOT NULL,
  banco_origen TEXT NOT NULL,
  captura TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  motivo TEXT,
  venta_id TEXT,
  atendida_por TEXT,
  atendida_en TEXT,
  recordada_en TEXT,
  escalada_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-RECARGA-MONTO-RECIBIDO: lo que llegó de verdad al banco (en la moneda en que pagó, unidad menor)
  -- y los centavos de saldo acreditados. Sin valor = de antes: llegó y se acreditó lo pedido.
  recibido INTEGER,
  acreditado INTEGER,
  -- C-RECARGA-SIN-COMPROBANTE (30 dic 2026): 'gerente' = la escribió el Gerente porque el comprobante
  -- del conductor nunca llegó. Sin valor = la envió el conductor.
  origen TEXT,
  CHECK (pagado_en = 'USD' OR (tasa IS NOT NULL AND bs IS NOT NULL))
);
-- Una referencia no se usa dos veces con el mismo responsable (salvo la que dijo «No llegó»).
CREATE UNIQUE INDEX IF NOT EXISTS recargas_pm_referencia ON recargas_pago_movil (agente_id, referencia) WHERE estado <> 'rechazada';
CREATE INDEX IF NOT EXISTS recargas_pm_pendientes ON recargas_pago_movil (estado, creado_en);
CREATE INDEX IF NOT EXISTS recargas_pm_agente ON recargas_pago_movil (agente_id, estado, creado_en);
CREATE INDEX IF NOT EXISTS recargas_pm_conductor ON recargas_pago_movil (conductor_id, creado_en);
-- C-RECARGA-MONTO-RECIBIDO: «Últimas atendidas» de Gerencia, sin recorrer la tabla.
CREATE INDEX IF NOT EXISTS recargas_pm_atendidas ON recargas_pago_movil (atendida_en) WHERE atendida_en IS NOT NULL;

-- C-BORRADO-RECARGAS: una carpeta del almacén que no se pudo borrar al borrar una cuenta queda aquí
-- (sin datos de la persona) y la tarea «fotos» del reloj la reintenta cada hora hasta borrarla.
CREATE TABLE IF NOT EXISTS archivos_por_borrar (
  carpeta TEXT PRIMARY KEY,
  intentos INTEGER NOT NULL DEFAULT 1,
  ultimo_error TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;

-- C-RECARGA-PAGO-MOVIL: el aviso diario «sin saldo» o «sin pago móvil» sale una vez por día.
CREATE TABLE IF NOT EXISTS recargas_pm_avisos (
  agente_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  dia TEXT NOT NULL,
  PRIMARY KEY (agente_id, tipo, dia)
) WITHOUT ROWID;

-- «Cobrar en efectivo»: el conductor aparta un monto de sus ganancias y recibe un código de un solo
-- uso. Monto en centavos de dólar; si la ciudad paga en bolívares, la tasa queda FIJADA aquí.
CREATE TABLE IF NOT EXISTS cobros_efectivo (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  paga_en TEXT NOT NULL CHECK (paga_en IN ('USD', 'VES')),
  ref_tasa REAL,
  ref_fecha TEXT,
  ref_monto INTEGER,
  codigo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'pagado', 'vencido', 'cancelado')),
  expira_en TEXT NOT NULL,
  agente_id TEXT REFERENCES agentes(id),
  pagado_en TEXT,
  cerrado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (estado <> 'pagado' OR (agente_id IS NOT NULL AND pagado_en IS NOT NULL))
);
-- Uno vivo a la vez por conductor, y un código vivo no se repite.
CREATE UNIQUE INDEX IF NOT EXISTS cobros_efectivo_vivo ON cobros_efectivo(conductor_id) WHERE estado = 'activo';
CREATE UNIQUE INDEX IF NOT EXISTS cobros_efectivo_codigo ON cobros_efectivo(codigo) WHERE estado = 'activo';

-- C-RETIRO-PAGO-MOVIL (7 dic 2026): el retiro de ganancias que paga el Gerente de Zona por pago
-- móvil, en los países sin retiro por Stripe (hoy Venezuela). Centavos enteros de la moneda de la
-- billetera. Los disparadores (apartar, devolver, lo cerrado no cambia) viven en
-- esquemaRetirosPagoMovil.ts. Pagado exige quién, la captura y la hora.
CREATE TABLE IF NOT EXISTS retiros_pago_movil (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  banco TEXT NOT NULL,
  cedula TEXT NOT NULL,
  telefono TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagado', 'anulado')),
  agente_id TEXT,
  captura TEXT,
  referencia TEXT NOT NULL DEFAULT '',
  pago_tasa REAL,
  pago_monto_local INTEGER,
  motivo TEXT NOT NULL DEFAULT '',
  pagado_en TEXT,
  cerrado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-CAJA-GERENTE (8 dic 2026): lo que el Gerente dice que muestra su captura (centavos de la moneda
  -- en que transfirió: bolívares si hubo tasa, si no dólares) y la revisión del equipo cuando no cuadra
  -- ('ok' = la captura sí corresponde; 'no_coincide' = no vale como pagado en su caja).
  monto_captura INTEGER,
  revision TEXT,
  revisado_por TEXT,
  revisado_en TEXT,
  CHECK (estado <> 'pagado' OR (agente_id IS NOT NULL AND captura IS NOT NULL AND pagado_en IS NOT NULL))
);
-- Uno por pagar a la vez por conductor: dos toques nunca apartan dos veces.
CREATE UNIQUE INDEX IF NOT EXISTS retiros_pago_movil_vivo ON retiros_pago_movil(conductor_id) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS retiros_pago_movil_zona ON retiros_pago_movil(zona_id, estado, creado_en);
CREATE INDEX IF NOT EXISTS retiros_pago_movil_conductor ON retiros_pago_movil(conductor_id, creado_en);
-- C-RETIRO-CORREGIR-DATOS (25 dic 2026, Gerencia) — países donde el Gerente paga el retiro (hoy
-- Venezuela). Cada corrección de los datos y cada devolución de un retiro por pagar: quién la hizo (el
-- Gerente, su Gerente de Operaciones o el conductor), cuándo, el motivo y lo de antes y lo nuevo. Se
-- escribe en la misma tanda que cambia el retiro. Al borrar la cuenta se vacían los datos personales.
CREATE TABLE IF NOT EXISTS retiros_pago_movil_cambios (
  id TEXT PRIMARY KEY,
  retiro_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  accion TEXT NOT NULL CHECK (accion IN ('corregido', 'devuelto')),
  hecho_por TEXT NOT NULL CHECK (hecho_por IN ('gerente', 'operaciones', 'conductor')),
  agente_id TEXT,
  operador_id TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  banco_antes TEXT NOT NULL,
  cedula_antes TEXT NOT NULL,
  telefono_antes TEXT NOT NULL,
  banco TEXT NOT NULL,
  cedula TEXT NOT NULL,
  telefono TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS retiros_pago_movil_cambios_retiro ON retiros_pago_movil_cambios(retiro_id, creado_en);
CREATE INDEX IF NOT EXISTS retiros_pago_movil_cambios_conductor ON retiros_pago_movil_cambios(conductor_id);
CREATE INDEX IF NOT EXISTS cobros_efectivo_conductor ON cobros_efectivo(conductor_id, creado_en);
CREATE INDEX IF NOT EXISTS cobros_efectivo_agente ON cobros_efectivo(agente_id, pagado_en) WHERE estado = 'pagado';


-- «Vender saldo»: el agente cobra en efectivo y el conductor recibe saldo prepago al instante.
CREATE TABLE IF NOT EXISTS ventas_saldo_agente (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  conductor_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  paga_en TEXT NOT NULL CHECK (paga_en IN ('USD', 'VES')),
  ref_tasa REAL,
  ref_fecha TEXT,
  ref_monto INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- C-AGENTE-CAJA (30 nov 2026): cómo le pagó el conductor al agente: efectivo o pago móvil.
  medio TEXT NOT NULL DEFAULT 'efectivo'
);
CREATE INDEX IF NOT EXISTS ventas_saldo_agente_agente ON ventas_saldo_agente(agente_id, creado_en);
CREATE INDEX IF NOT EXISTS ventas_saldo_agente_conductor ON ventas_saldo_agente(conductor_id, creado_en);

-- C-VENTA-COMERCIO (1 dic 2026): el Gerente de Zona vende saldo a un comercio de su equipo. El
-- disparador `ventas_saldo_comercio_acredita` acredita el saldo del comercio y sube la deuda del
-- Gerente (agente_libro) en la MISMA sentencia. La caja la cuenta como vendido (su comisión sale de ahí).
CREATE TABLE IF NOT EXISTS ventas_saldo_comercio (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  comercio_id TEXT NOT NULL,
  restaurante_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  paga_en TEXT NOT NULL CHECK (paga_en IN ('USD', 'VES')),
  ref_tasa REAL,
  ref_fecha TEXT,
  ref_monto INTEGER,
  medio TEXT NOT NULL DEFAULT 'efectivo',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ventas_saldo_comercio_agente ON ventas_saldo_comercio(agente_id, creado_en);
CREATE INDEX IF NOT EXISTS ventas_saldo_comercio_comercio ON ventas_saldo_comercio(restaurante_id, creado_en);

-- C-AGENTE-DESHACER (30 nov 2026): una venta anulada por el agente en sus primeros 10 minutos. El
-- disparador `ventas_saldo_agente_anula` quita el saldo al conductor y baja la deuda del agente en la
-- misma sentencia; la venta queda (el libro solo crece). Una vez por venta (la llave).
CREATE TABLE IF NOT EXISTS ventas_saldo_agente_anuladas (
  venta_id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;

-- C-AGENTE-CIERRE (30 nov 2026): el cierre del día del agente (un toque). Foto de su caja en ese
-- momento; uno por agente y día (repetir el toque devuelve el mismo).
CREATE TABLE IF NOT EXISTS agente_cierres (
  agente_id TEXT NOT NULL,
  dia TEXT NOT NULL,
  fondo INTEGER NOT NULL,
  deuda INTEGER NOT NULL,
  pagado INTEGER NOT NULL,
  pagos INTEGER NOT NULL,
  vendido INTEGER NOT NULL,
  ventas INTEGER NOT NULL,
  efectivo INTEGER NOT NULL,
  pago_movil INTEGER NOT NULL,
  anulado INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (agente_id, dia)
) WITHOUT ROWID;

-- C-AGENTE-LIQUIDACION (30 nov 2026): la liquidación semanal (lunes a domingo, UTC) de lo vendido.
-- `comision` queda en cero mientras la ciudad no tenga comisión. Al marcarla pagada con su referencia
-- se anota la entrega en el libro del agente (baja su deuda) con esa misma referencia.
CREATE TABLE IF NOT EXISTS agente_liquidaciones (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  semana TEXT NOT NULL,
  vendido INTEGER NOT NULL,
  anulado INTEGER NOT NULL,
  comision INTEGER NOT NULL DEFAULT 0,
  comision_bp INTEGER,
  a_liquidar INTEGER NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagada')),
  referencia TEXT,
  pagada_en TEXT,
  pagada_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS agente_liquidaciones_semana ON agente_liquidaciones(agente_id, semana);

-- C-AGENTE-ALERTAS (30 nov 2026): ventas raras, el mismo conductor muchas veces y fondo bajo. Una por
-- agente, tipo, objeto y día (la llave): repetir la causa no llena la bandeja.
CREATE TABLE IF NOT EXISTS agente_alertas (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('venta_rara', 'mismo_conductor', 'fondo_bajo', 'pin_bloqueado')),
  objeto TEXT NOT NULL DEFAULT '',
  dia TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  vista_por TEXT,
  vista_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS agente_alertas_llave ON agente_alertas(agente_id, tipo, objeto, dia);
CREATE INDEX IF NOT EXISTS agente_alertas_abiertas ON agente_alertas(vista_en, creado_en);

-- C-AGENTE-DOBLE-FIRMA (30 nov 2026): un fondo grande queda esperando la firma de OTRA persona del
-- equipo. Al firmarla se anota en el libro con el mismo comprobante.
CREATE TABLE IF NOT EXISTS agente_fondos_por_firmar (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  comprobante TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  pedido_por TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'firmado', 'rechazado')),
  firmado_por TEXT,
  firmado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  captura TEXT,
  bolivares INTEGER,
  tasa REAL,
  caja TEXT NOT NULL DEFAULT 'vender',
  CHECK (firmado_por IS NULL OR firmado_por <> pedido_por)
);
CREATE UNIQUE INDEX IF NOT EXISTS agente_fondos_por_firmar_vivo ON agente_fondos_por_firmar(agente_id, comprobante) WHERE estado <> 'rechazado';

-- C-REGALO-VIAJE-REAL (19 nov 2026, todos los países): un viaje con regalo de Divoox que no se pudo
-- comprobar como real (sin moverse, demasiado corto, lejos del destino) deja el regalo en revisión.
-- El uso sigue apartado: no entra a las ganancias del conductor hasta que una persona del equipo lo
-- aprueba; si lo rechaza, vuelve al presupuesto. Guarda la cuenta, el teléfono y el aparato del
-- pasajero para que un rechazado no vuelva a usar el mismo cupón.
CREATE TABLE IF NOT EXISTS regalos_en_revision (
  uso_id TEXT PRIMARY KEY,
  operacion_id TEXT NOT NULL,
  codigo TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  telefono TEXT NOT NULL,
  aparato TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL,
  motivos TEXT NOT NULL DEFAULT '[]',
  datos TEXT NOT NULL DEFAULT '{}',
  detalle TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
  nota TEXT NOT NULL DEFAULT '',
  bloquea_pasajero INTEGER NOT NULL DEFAULT 0,
  resuelto_por TEXT,
  resuelto_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS regalos_en_revision_pendientes ON regalos_en_revision(creado_en) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS regalos_en_revision_conductor ON regalos_en_revision(conductor_id) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS regalos_en_revision_rechazados ON regalos_en_revision(codigo, cliente_id) WHERE estado = 'rechazado' AND bloquea_pasajero = 1;

-- C-CORREO-HONESTO (19 nov 2026, todos los países): los fallos del correo quedan escritos en la base
-- para que el canario los vea en cualquier instancia (antes vivían solo en la memoria de una).
-- Solo se escribe cuando algo falla (nunca por cada envío) y se guardan como mucho 200.
-- tipo: «sistema» (token, cupo agotado, proveedor caído) o «cupo» (el día pasó del 80 % del cupo).
-- El motivo nunca lleva direcciones de correo.
CREATE TABLE IF NOT EXISTS correo_fallos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('sistema', 'cupo')),
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS correo_fallos_tipo ON correo_fallos(tipo, creado_en);

-- C-CORREO-CUPO (11 dic 2026, todos los países): cuántos correos salen por tipo y por día, cuántos
-- se aplazaron y cuántos se omitieron, para ver quién gasta el cupo diario del plan. UNA fila por día
-- y tipo (un contador, no una fila por correo). La fila «_proveedor» guarda lo que dice el servicio de
-- correo: enviados_hoy (en `enviados`) y el cupo del plan (en `incluidos`). Se borra a los 60 días.
CREATE TABLE IF NOT EXISTS correo_cuentas (
  dia TEXT NOT NULL,
  tipo TEXT NOT NULL,
  enviados INTEGER NOT NULL DEFAULT 0,
  aplazados INTEGER NOT NULL DEFAULT 0,
  omitidos INTEGER NOT NULL DEFAULT 0,
  incluidos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, tipo)
) WITHOUT ROWID;
-- C-CORREO-CUPO: los correos que no son indispensables y llegaron con el cupo del día sobre el 80 %.
-- Salen solos al día siguiente (reloj «correos_aplazados»); a los 3 días sin salir se dan por vencidos
-- y quedan contados. `para` (en minúsculas) deja que el borrado de cuenta los quite.
-- C-SIN-RESPONDER-ESCALA (13 dic 2026): a quién ya se le avisó de un caso que nadie responde (nivel 1 =
-- Gerente de Zona de su ciudad; nivel 2 = Gerencia). Una fila por caso y nivel: nunca se avisa dos veces.
CREATE TABLE IF NOT EXISTS avisos_sin_responder (
  tipo TEXT NOT NULL CHECK (tipo IN ('ticket', 'camila')),
  ref TEXT NOT NULL,
  nivel INTEGER NOT NULL CHECK (nivel IN (1, 2)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tipo, ref, nivel)
) WITHOUT ROWID;
-- C-CORREO-REENVIAR-PERDIDOS (13 dic 2026): cada correo indispensable perdido por el cupo que ya se
-- volvió a mandar (una vez). La fila apunta al registro del historial de comunicaciones.
CREATE TABLE IF NOT EXISTS correos_reenviados (
  comunicacion_id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  clase TEXT NOT NULL CHECK (clase IN ('confirmar', 'cobro')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS correos_aplazados (
  id INTEGER PRIMARY KEY,
  para TEXT NOT NULL,
  tipo TEXT NOT NULL,
  correo_json TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-CORREO-HONESTO: direcciones que no existen o que el proveedor bloqueó por rebote. No se les
-- vuelve a escribir (cuidan la reputación del dominio y el cupo) y la app le dice a la persona que
-- revise o cambie su correo, en vez de «Te lo mandamos otra vez».
CREATE TABLE IF NOT EXISTS correos_rebotados (
  correo TEXT PRIMARY KEY,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS correos_rebotados_creado ON correos_rebotados(creado_en);
-- C-CORREO-REBOTES-CANARIO: cuántos enlaces de confirmación salieron en 24 h (el denominador de la tasa
-- de rebote del canario). Una escritura de índice por enlace; nada por mirar.
CREATE INDEX IF NOT EXISTS confirmaciones_creada ON confirmaciones(creada_en);
-- C-ENLACE-CORREO-LIGADO (25 dic 2026): el tope diario del reenvío y «¿es el último enlace de la cuenta?»
-- bajan por este índice, sin recorrer la tabla.
CREATE INDEX IF NOT EXISTS confirmaciones_usuario ON confirmaciones(usuario_id, creada_en);

-- C-PLAZO-PAPELES (19 nov 2026, decisión de Richard; por país, por configuración): el plazo de cada
-- conductor para subir sus papeles. Sin fila = sin plazo (los que ya existían conservan su estado).
-- Dentro del plazo trabaja con lo mínimo; al vencer deja de recibir viajes (no se borra nada) y
-- vuelve solo cuando el equipo aprueba lo que faltaba. `ultimo_aviso`: días que quedaban en el
-- último recordatorio enviado (15, 10, 5, 1 o 0 = el del vencimiento).
CREATE TABLE IF NOT EXISTS plazo_papeles (
  conductor_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  pais TEXT NOT NULL,
  empieza_en TEXT NOT NULL DEFAULT (datetime('now')),
  vence_en TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'en_plazo' CHECK (estado IN ('en_plazo', 'completo', 'vencido')),
  ultimo_aviso INTEGER,
  origen TEXT NOT NULL DEFAULT 'registro' CHECK (origen IN ('registro', 'equipo')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS plazo_papeles_vence ON plazo_papeles(estado, vence_en);

-- C-CIUDAD-PILOTO (29 nov 2026, prueba piloto de Richard): ciudades donde, dentro del plazo de papeles,
-- la moto se aprueba sin título ni póliza (cédula, cara y moto con placa). Encendida y apagada por el
-- equipo en Ciudades, con motivo y auditoría. Al vencer el plazo rige lo de siempre.
CREATE TABLE IF NOT EXISTS ciudades_piloto (
  zona_id TEXT PRIMARY KEY REFERENCES zonas(id),
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  motivo TEXT NOT NULL,
  por TEXT NOT NULL
);

-- C-VERIFICACION-ASISTENTE y C-VERIFICACION-IA (19 nov 2026): una fila por foto del asistente de
-- verificación (documento por delante y por detrás, licencia por delante y por detrás, seguro y
-- cara). `estado`: vigente (la que vale hoy), reemplazada (tomó otra) o repetir (el equipo la pidió
-- de nuevo, con `motivo`). Lo que dijo la IA queda al lado (`ia_*`) y, cuando una persona decide,
-- su decisión (`decision`): de ahí sale el porcentaje de acierto por país y por tipo de foto.
-- La IA nunca rechaza en definitiva: solo adelanta. `insistio` = la persona la usó pese al aviso.
CREATE TABLE IF NOT EXISTS verificacion_fotos (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  paso TEXT NOT NULL CHECK (paso IN ('doc_frente', 'doc_reverso', 'licencia_frente', 'licencia_reverso', 'seguro', 'cara')),
  clave TEXT NOT NULL,
  pais TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente', 'reemplazada', 'repetir')),
  motivo TEXT NOT NULL DEFAULT '',
  insistio INTEGER NOT NULL DEFAULT 0,
  ia_color TEXT NOT NULL DEFAULT 'sin_ia' CHECK (ia_color IN ('verde', 'amarillo', 'rojo', 'sin_ia')),
  ia_clase TEXT NOT NULL DEFAULT '',
  ia_confianza INTEGER,
  ia_json TEXT NOT NULL DEFAULT '',
  -- C-SIN-LECTURA-CON-MOTIVO (12 dic 2026): por qué la foto quedó sin lectura (código corto; vacío si se leyó).
  ia_motivo TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL DEFAULT '' CHECK (decision IN ('', 'aprobado', 'rechazado')),
  decidido_por TEXT,
  decidido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS verificacion_fotos_conductor ON verificacion_fotos(conductor_id, paso, estado);
-- C-SIN-LECTURA-CON-MOTIVO: el canario cuenta las fotos del último día sin recorrer la tabla entera.
CREATE INDEX IF NOT EXISTS verificacion_fotos_creado ON verificacion_fotos(creado_en);
-- C-RELOJ-CON-HOLGURA (27 dic 2026): solo las fotos «por repetir» (pocas). El reloj las busca cada hora y
-- sin él recorría todas. Una fila al pedir la foto de nuevo y otra al reemplazarla; las demás no escriben.
CREATE INDEX IF NOT EXISTS verificacion_fotos_por_repetir ON verificacion_fotos(conductor_id, paso) WHERE estado = 'repetir';
-- C-FECHA-GUARDADA (25 nov 2026): lo que la comprobación automática leyó del documento de la persona,
-- guardado en su cuenta al momento de leerlo (propuesta) y confirmado al aprobar la identidad. Una fila
-- por persona; la fecha de nacimiento con confianza en verde pasa a usuarios.fecha_nacimiento.
-- Sin llave foránea a propósito: borrar una cuenta no lee una tabla más (C-LECTURAS-VUELTA-RUTAS); la
-- fila se borra con la cuenta en borrarCuenta.ts.
CREATE TABLE IF NOT EXISTS datos_documento (
  usuario_id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL DEFAULT '',
  numero TEXT NOT NULL DEFAULT '',
  vence TEXT NOT NULL DEFAULT '',
  nacimiento TEXT NOT NULL DEFAULT '',
  confianza_nacimiento INTEGER,
  confianza INTEGER,
  licencia_numero TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'propuesta' CHECK (estado IN ('propuesta', 'confirmado')),
  confirmado_por TEXT,
  confirmado_en TEXT,
  releida_en TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS verificacion_fotos_acierto ON verificacion_fotos(pais, paso) WHERE decision != '';

-- La comparación de la cara en vivo con la foto del documento (una fila por conductor: la última).
CREATE TABLE IF NOT EXISTS verificacion_caras (
  conductor_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  resultado TEXT NOT NULL CHECK (resultado IN ('misma', 'distinta', 'dudoso', 'sin_ia')),
  confianza INTEGER,
  color TEXT NOT NULL DEFAULT 'sin_ia' CHECK (color IN ('verde', 'amarillo', 'rojo', 'sin_ia')),
  comparado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-SEGUNDA-MIRADA (23 dic 2026): la segunda comparación de la cara, solo cuando la primera salió
-- «dudoso» y lo demás está en verde. Una fila por cada par de fotos (cara y documento): la llave impide
-- mirar dos veces lo mismo. No guarda rasgos ni imágenes, solo el veredicto y lo que costó. Lo que
-- decidió el equipo sale de verificacion_fotos (por cara_id y doc_id). Sin REFERENCES a propósito: se
-- borra con la cuenta en borrarCuenta.ts.
CREATE TABLE IF NOT EXISTS verificacion_segunda_mirada (
  conductor_id TEXT NOT NULL,
  cara_id TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  primera_confianza INTEGER,
  resultado TEXT NOT NULL DEFAULT 'sin_ia' CHECK (resultado IN ('misma', 'distinta', 'dudoso', 'sin_ia')),
  confianza INTEGER,
  color TEXT NOT NULL DEFAULT 'sin_ia' CHECK (color IN ('verde', 'amarillo', 'rojo', 'sin_ia')),
  -- Lo que costó esa mirada, en millonésimas de dólar.
  microdolares INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (conductor_id, cara_id, doc_id)
);
CREATE INDEX IF NOT EXISTS verificacion_segunda_mirada_dia ON verificacion_segunda_mirada(creado_en);

-- C-VERIFICACION-IA-TOPE: lo gastado cada día en verificar fotos con IA, en millonésimas de dólar.
-- Se mira ANTES de cada llamada; al llegar al tope del día las fotos pasan a revisión de una persona.
-- C-PERMISO-IA (20 nov 2026): el permiso explícito del conductor para que sus fotos de verificación
-- se analicen con un servicio de inteligencia artificial de un tercero. Sin fila o con acepto = 0,
-- ninguna foto suya sale hacia la IA: la revisa una persona.
-- Sin REFERENCES a propósito: cada referencia a usuarios suma lecturas al borrar una cuenta
-- (C-LECTURAS-VUELTA-RUTAS); la fila se borra en borrarCuenta.ts.
CREATE TABLE IF NOT EXISTS verificacion_permiso_ia (
  conductor_id TEXT PRIMARY KEY,
  acepto INTEGER NOT NULL,
  texto_version TEXT NOT NULL DEFAULT '',
  decidido_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-GERENTE-VE-CON-PERMISO (7 dic 2026, auditor de tiendas): si el miembro de un equipo deja que su
-- líder (el Gerente de Zona) vea su posición. Sin fila o de otro equipo: no la ve. Sin REFERENCES a
-- propósito (C-LECTURAS-VUELTA-RUTAS); la fila se borra en borrarCuenta.ts.
CREATE TABLE IF NOT EXISTS permisos_ubicacion_equipo (
  conductor_id TEXT PRIMARY KEY,
  equipo_id TEXT NOT NULL,
  permitido INTEGER NOT NULL,
  decidido_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verificacion_ia_gasto (
  dia TEXT PRIMARY KEY,
  microdolares INTEGER NOT NULL DEFAULT 0,
  llamadas INTEGER NOT NULL DEFAULT 0,
  fallos INTEGER NOT NULL DEFAULT 0
);

-- «Verificamos tus documentos» se manda UNA vez: aquí queda a quién ya se le avisó.
CREATE TABLE IF NOT EXISTS verificacion_avisos (
  conductor_id TEXT PRIMARY KEY REFERENCES usuarios(id),
  avisado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-REZAGADOS (22 nov 2026): cada mensaje que Camila (sola) o el equipo (a mano) le manda a una cuenta
-- por su registro: una fila por canal, con su estado. Sale en la línea de tiempo de la ficha y de aquí
-- se cuentan los topes. Sin REFERENCES a propósito (C-LECTURAS-VUELTA-RUTAS); se borra en borrarCuenta.ts.
CREATE TABLE IF NOT EXISTS rezagados_mensajes (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  paso TEXT NOT NULL,
  canal TEXT NOT NULL,
  origen TEXT NOT NULL DEFAULT 'auto',
  numero INTEGER NOT NULL DEFAULT 1,
  estado TEXT NOT NULL DEFAULT 'enviado',
  detalle TEXT NOT NULL DEFAULT '',
  referencia TEXT,
  texto TEXT NOT NULL DEFAULT '',
  actor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS rezagados_mensajes_usuario ON rezagados_mensajes(usuario_id, creado_en);
CREATE INDEX IF NOT EXISTS rezagados_mensajes_dia ON rezagados_mensajes(creado_en);
-- C-WHATSAPP-FALTA (25 nov 2026): el aviso de entrega de Meta busca el mensaje «te falta» por su
-- referencia (wamid). Parcial: solo cuenta como escritura de más en las filas de WhatsApp.
CREATE INDEX IF NOT EXISTS rezagados_mensajes_whatsapp ON rezagados_mensajes(referencia) WHERE canal = 'whatsapp';
-- C-WHATSAPP-PEDIDOS (30 nov 2026): los avisos de pedidos por WhatsApp. Uno solo por persona, aviso y
-- evento (se aparta ANTES de llamar a Meta) y su búsqueda por la referencia de Meta para el estado.
CREATE UNIQUE INDEX IF NOT EXISTS rezagados_mensajes_aviso_unico ON rezagados_mensajes(usuario_id, paso, origen) WHERE canal = 'whatsapp_aviso';
CREATE INDEX IF NOT EXISTS rezagados_mensajes_aviso_ref ON rezagados_mensajes(referencia) WHERE canal = 'whatsapp_aviso';
-- C-CODIGO-LLEGA: Los estados de Meta de los mensajes «confirma tu celular» buscan su fila por la referencia (wamid).
CREATE INDEX IF NOT EXISTS rezagados_mensajes_verificar_ref ON rezagados_mensajes(referencia) WHERE canal = 'whatsapp_verificar';
CREATE INDEX IF NOT EXISTS rezagados_mensajes_verificar_origen ON rezagados_mensajes(origen, creado_en) WHERE canal = 'whatsapp_verificar';
-- C-WHATSAPP-ENTRANTE (25 nov 2026): cada mensaje que nos escriben por WhatsApp, por su id de Meta, para
-- que un reintento de Meta no lo procese dos veces, y el tope por número al día. Sin el número en claro:
-- solo su huella (HMAC). Se limpia sola a los 7 días. Sin REFERENCES a propósito.
CREATE TABLE IF NOT EXISTS whatsapp_entrantes (
  wamid TEXT PRIMARY KEY,
  -- HMAC del número con WHATSAPP_HUELLA_SECRETO; NULL si el sitio no tiene ese secreto.
  numero_hash TEXT,
  tipo TEXT NOT NULL DEFAULT 'text',
  -- «ok», «fallido» o, solo un audio que se está atendiendo, «en_curso»; los intentos (también los fallidos) cuentan para el tope por número.
  estado TEXT NOT NULL DEFAULT 'ok',
  intentos INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS whatsapp_entrantes_numero ON whatsapp_entrantes(numero_hash, creado_en);
-- La limpieza de lo de más de 7 días y el tope general sin huella van por fecha.
CREATE INDEX IF NOT EXISTS whatsapp_entrantes_dia ON whatsapp_entrantes(creado_en);

-- C-KYC-AUTO (11 dic 2026): lo que decidió sola la verificación automática de conductores. Una fila
-- por conductor al que le aprobó algo («aprobo»: qué documentos, en `detalle`) y una por cada foto
-- mala que le pidió otra vez («pidio»: el documento en `clave`, el motivo en `detalle`). De aquí salen
-- los topes por hora y por día, la muestra del panel y la regla de «se pide sola una sola vez».
-- Sin REFERENCES a propósito (C-LECTURAS-VUELTA-RUTAS).
CREATE TABLE IF NOT EXISTS kyc_auto_decisiones (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  que TEXT NOT NULL CHECK (que IN ('aprobo', 'pidio')),
  clave TEXT NOT NULL DEFAULT '',
  detalle TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS kyc_auto_decisiones_dia ON kyc_auto_decisiones(que, creado_en);
CREATE INDEX IF NOT EXISTS kyc_auto_decisiones_conductor ON kyc_auto_decisiones(conductor_id, que);

-- C-LECTURA-PAPELES (16 dic 2026, decisión de Gerencia): la lectura automática de lo que el conductor sube
-- por «Tus papeles» (la licencia y el seguro) y del título del vehículo (con su dueño), hecha en la vuelta
-- del robot. Tabla aparte: no toca las fotos del asistente (verificacion_fotos) ni su flujo.
-- doc_id = el id de conductor_documentos o de vehiculo_documentos.
CREATE TABLE IF NOT EXISTS lecturas_papeles (
  doc_id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('licencia', 'seguro', 'registro')),
  color TEXT NOT NULL DEFAULT 'sin_ia' CHECK (color IN ('verde', 'amarillo', 'rojo', 'sin_ia')),
  clase TEXT NOT NULL DEFAULT '',
  confianza INTEGER,
  legible INTEGER,
  -- La lectura entera (fecha de vencimiento, número, nombre) como la dejó la IA.
  json TEXT NOT NULL DEFAULT '',
  -- Solo en el título: el dueño que dice el documento, tal como se lee.
  titular TEXT NOT NULL DEFAULT '',
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS lecturas_papeles_conductor ON lecturas_papeles(conductor_id);

-- C-KYC-AUTO: el aviso de que la licencia o el seguro están por vencer (30 y 7 días antes). Uno solo
-- por documento y por plazo. Sin REFERENCES a propósito.
CREATE TABLE IF NOT EXISTS avisos_vencimiento (
  documento_id TEXT NOT NULL,
  dias INTEGER NOT NULL,
  conductor_id TEXT NOT NULL,
  enviado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (documento_id, dias)
);

-- Quien pidió no recibir más recordatorios de su registro (enlace al pie del correo).
CREATE TABLE IF NOT EXISTS rezagados_bajas (
  usuario_id TEXT PRIMARY KEY,
  canal TEXT NOT NULL DEFAULT 'correo',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-COMIDA-PAGO-RESTAURANTE (22 nov 2026) — Venezuela y todo país con `comidaPagoRestaurante`. El
-- cliente le paga la comida DIRECTO al restaurante (pago móvil) y el envío al conductor. Un pedido es
-- de pago directo si tiene fila aquí. Estados: esperando_conductor → por_pagar → reportado →
-- confirmado | no_llego; finales vencido y cancelado (sin CHECK a propósito: la lista se valida en
-- internacional/pagoComida.ts y crecer no obliga a rehacer la tabla). Divoox nunca tiene ese dinero:
-- aquí solo queda lo que cada uno dijo (referencia del cliente, confirmación del restaurante).
-- Sin REFERENCES a propósito (C-LECTURAS-VUELTA-RUTAS).
CREATE TABLE IF NOT EXISTS pagos_comida (
  pedido_id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'esperando_conductor',
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  moneda_ref TEXT,
  monto_ref INTEGER,
  tasa REAL,
  tasa_fecha TEXT,
  vence_en TEXT,
  cuenta_json TEXT,
  referencia TEXT NOT NULL DEFAULT '',
  banco_emisor TEXT NOT NULL DEFAULT '',
  comprobante_clave TEXT,
  reportado_en TEXT,
  confirmado_en TEXT,
  confirmado_por TEXT,
  no_llego_en TEXT,
  recordatorios INTEGER NOT NULL DEFAULT 0,
  corregido_en TEXT,
  corregido_restaurante_en TEXT,
  comision_restaurante INTEGER NOT NULL DEFAULT 0,
  -- C-COMIDA-VE-QUIEN-PAGA: la regla de la comisión del restaurante que regía al pedir (congelada).
  -- NULL = fila de antes: se cobra la vigente al «Me llegó».
  comision_regla_json TEXT,
  devolucion_estado TEXT NOT NULL DEFAULT 'no_aplica',
  devolucion_referencia TEXT NOT NULL DEFAULT '',
  devolucion_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS pagos_comida_estado ON pagos_comida(estado, vence_en);
CREATE INDEX IF NOT EXISTS pagos_comida_restaurante ON pagos_comida(restaurante_id, referencia);

-- La cuenta donde el restaurante recibe el pago de la comida (pago móvil: banco, teléfono, documento y
-- titular). La primera rige al instante; un cambio entra en vigor a las 24 horas (protección contra el
-- robo de la cuenta) y mientras tanto sigue la anterior. 'declarada' = la escribió el restaurante;
-- 'confirmada' = la revisó el equipo (nunca «verificada por el banco»).
CREATE TABLE IF NOT EXISTS cuentas_cobro_restaurante (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'pago_movil',
  banco TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '',
  documento TEXT NOT NULL DEFAULT '',
  titular TEXT NOT NULL DEFAULT '',
  verificacion TEXT NOT NULL DEFAULT 'declarada',
  activa INTEGER NOT NULL DEFAULT 1,
  activa_desde TEXT NOT NULL DEFAULT (datetime('now')),
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cuentas_cobro_restaurante_vigente ON cuentas_cobro_restaurante(restaurante_id, pais, activa);

-- C-SALDO-RESTAURANTE (22 nov 2026): el saldo prepago del restaurante vive en el LIBRO (cuenta
-- `restaurante:<id>`, bolsillo `prepago`). Estas tablas solo explican sus entradas: la recarga que el
-- restaurante declara (referencia + comprobante; el equipo la acredita UNA vez con la doble firma) y
-- la carga manual del equipo.
CREATE TABLE IF NOT EXISTS recargas_restaurante (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  metodo TEXT NOT NULL DEFAULT 'pago_movil',
  referencia TEXT NOT NULL,
  banco TEXT NOT NULL DEFAULT '',
  comprobante_clave TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente',
  motivo TEXT NOT NULL DEFAULT '',
  creado_por TEXT,
  revisado_por TEXT,
  revisado_en TEXT,
  revision_token TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS recargas_restaurante_referencia ON recargas_restaurante(restaurante_id, referencia);
CREATE INDEX IF NOT EXISTS recargas_restaurante_estado ON recargas_restaurante(estado, creado_en);
CREATE TABLE IF NOT EXISTS cargas_saldo_restaurante (
  id TEXT PRIMARY KEY,
  restaurante_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  comprobante TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cargas_saldo_restaurante_rest ON cargas_saldo_restaurante(restaurante_id, creado_en);

-- C-QUIEN-PAGA-VIAJES (23 nov 2026, orden de Richard): quién paga la comisión de Divoox en los viajes
-- (Moto y Carro): «conductor» (como siempre), «cliente» (tarifa de servicio aparte, a la vista) o
-- «mitad». Una fila por país (ciudad = '') y, si hace falta, por ciudad (id de la zona). Sin fila:
-- «conductor». El porcentaje sale siempre de la política de comisión; aquí solo se dice quién lo carga.
-- Cada viaje guarda el valor con que nació (en su cotización): cambiarlo no toca viajes en curso.
-- C-QUIEN-PAGA-SERVICIO (25 nov 2026): la regla puede ser de un solo servicio ('' = todos). Las bases
-- con la clave vieja (pais, ciudad) se rehacen al arrancar (esquemaQuienPaga.ts).
CREATE TABLE IF NOT EXISTS quien_paga_viajes (
  pais TEXT NOT NULL,
  ciudad TEXT NOT NULL DEFAULT '',
  servicio TEXT NOT NULL DEFAULT '',
  valor TEXT NOT NULL CHECK (valor IN ('conductor', 'cliente', 'mitad')),
  cambiado_por TEXT,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pais, ciudad, servicio)
);
-- Valor inicial (Richard, 23 nov 2026): en Venezuela la paga el cliente. Solo si no hay fila (un
-- cambio hecho desde el panel nunca se pisa al publicar).
INSERT OR IGNORE INTO quien_paga_viajes (pais, ciudad, valor, cambiado_por)
  VALUES ('VE', '', 'cliente', 'C-QUIEN-PAGA-VIAJES');

-- C-CUENTA-UNICA (24 nov 2026, Richard; todos los países): UNA persona, varios papeles. El papel
-- principal sigue en usuarios.rol (lo leen las apps publicadas y cada consulta de hoy); aquí van los
-- papeles añadidos y la suspensión de un solo papel. Una fila por persona y papel, solo cuando hace
-- falta (nada se escribe para las cuentas de un solo papel). Sin claves foráneas a propósito (cada una
-- le cobra lecturas a todo borrado de usuarios, C-LECTURAS-POR-PETICION); las borra borrarCuenta.
CREATE TABLE IF NOT EXISTS usuario_papeles (
  usuario_id TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('cliente', 'repartidor')),
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'suspendido')),
  motivo TEXT NOT NULL DEFAULT '',
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, papel)
) WITHOUT ROWID;
-- C-CUENTA-UNICA: los términos de cada papel se aceptan aparte (cliente y conductor son dos
-- aceptaciones distintas en la misma cuenta).
CREATE TABLE IF NOT EXISTS terminos_papel (
  usuario_id TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('cliente', 'repartidor', 'restaurante')),
  version TEXT NOT NULL,
  aceptado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, papel, version)
) WITHOUT ROWID;
-- C-CUENTA-UNICA-RESTAURANTE: cada restaurante registrado desde una cuenta de persona es un negocio
-- aparte (su propia cuenta de restaurante, con su ficha, su dinero y su equipo); aquí, quién es su dueño.
CREATE TABLE IF NOT EXISTS duenos_negocio (
  negocio_id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS duenos_negocio_persona ON duenos_negocio(persona_id);
-- C-CUENTA-UNICA-UNIR: registro de cada unión de dos cuentas de la misma persona (la hace el equipo).
CREATE TABLE IF NOT EXISTS uniones_cuenta (
  id TEXT PRIMARY KEY,
  principal_id TEXT NOT NULL,
  secundaria_id TEXT NOT NULL UNIQUE,
  hecha_por TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  resumen_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-CUENTA-UNICA-SUSPENSION: los restaurantes que cayeron por la suspensión de su dueño (fraude o
-- seguridad). Al reactivar a la persona vuelven solo estos, no los apagados por otra causa.
CREATE TABLE IF NOT EXISTS suspensiones_negocio (
  negocio_id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS suspensiones_negocio_persona ON suspensiones_negocio(persona_id);

-- C-SALDO-CLIENTE (25 nov 2026, Venezuela): el Saldo Divoox del pasajero. Crédito prepagado en
-- dólares que carga el equipo desde el panel (carrera de regalo, recarga de regalo o el prepago del
-- cliente con su referencia) y que el pasajero usa en sus viajes. Libro PROPIO e INMUTABLE: el saldo es
-- la suma de los movimientos; nada se cambia ni se borra (los disparadores lo impiden) y cada
-- movimiento lleva una referencia única (idempotencia). Solo `saldoCliente.ts` escribe aquí.
-- C-ESPERA-PUNTOS (13 dic 2026, Richard): el libro de los puntos de espera de cada pasajero. Cada fila
-- es un movimiento (ganados al terminar un viaje, usados al pedir otro, devueltos si ese viaje no se
-- hizo); el saldo es la suma. La referencia es única: ganar, usar o devolver dos veces es imposible.
-- Los puntos no son dinero suelto: solo pagan el «Servicio Divoox». Cada fila guarda su valor en
-- centavos (los «ganados», lo que valían al ganarse; los «usados» y «devueltos», lo que pagaron): el valor
-- del saldo es la suma con signo, así cambiar la promoción no toca lo que ya ganó nadie.
CREATE TABLE IF NOT EXISTS espera_puntos (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  operacion_id TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('ganados', 'usados', 'devueltos')),
  puntos INTEGER NOT NULL CHECK (puntos <> 0),
  -- Lo que esperó buscando conductor (solo «ganados») y lo que valen o pagaron en centavos de dólar.
  segundos INTEGER,
  monto_centavos INTEGER NOT NULL DEFAULT 0 CHECK (monto_centavos >= 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  referencia TEXT NOT NULL UNIQUE,
  motivo TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (tipo <> 'ganados' OR puntos BETWEEN 1 AND 100),
  CHECK (tipo <> 'usados' OR puntos < 0),
  CHECK (tipo <> 'devueltos' OR puntos > 0)
);
CREATE INDEX IF NOT EXISTS espera_puntos_cliente ON espera_puntos(cliente_id, creado_en);
CREATE INDEX IF NOT EXISTS espera_puntos_operacion ON espera_puntos(operacion_id, tipo);
CREATE INDEX IF NOT EXISTS espera_puntos_creado ON espera_puntos(creado_en);
-- C-ESPERA-PUNTOS-PROMO (13 dic 2026, Richard por Gerencia): la espera con puntos es una promoción que
-- se configura desde el superadmin por país (ciudad = '') o por ciudad (ciudad = id de la zona). Sin
-- fila rige la regla de fábrica aprobada (2 minutos sin puntos, 1 por minuto, 10 = 1 USD, tope 10).
CREATE TABLE IF NOT EXISTS espera_puntos_promo (
  pais TEXT NOT NULL,
  ciudad TEXT NOT NULL DEFAULT '',
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  minutos_sin_puntos INTEGER NOT NULL CHECK (minutos_sin_puntos BETWEEN 0 AND 30),
  puntos_por_minuto INTEGER NOT NULL CHECK (puntos_por_minuto BETWEEN 1 AND 10),
  puntos_unidad INTEGER NOT NULL CHECK (puntos_unidad BETWEEN 1 AND 1000),
  centavos_unidad INTEGER NOT NULL CHECK (centavos_unidad BETWEEN 1 AND 10000),
  tope INTEGER NOT NULL CHECK (tope BETWEEN 1 AND 100),
  cambiado_por TEXT,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pais, ciudad)
);
-- Cada cambio de la promoción: quién, cuándo, antes → después (inmutable: los disparadores lo impiden).
CREATE TABLE IF NOT EXISTS espera_puntos_promo_historial (
  id TEXT PRIMARY KEY,
  pais TEXT NOT NULL,
  ciudad TEXT NOT NULL DEFAULT '',
  antes_json TEXT,
  despues_json TEXT,
  cambiado_por TEXT NOT NULL,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS espera_puntos_promo_historial_en ON espera_puntos_promo_historial(cambiado_en);
-- La regla con que nació cada viaje (un cambio de la promoción vale solo para esperas nuevas).
CREATE TABLE IF NOT EXISTS espera_puntos_regla_viaje (
  operacion_id TEXT PRIMARY KEY,
  activa INTEGER NOT NULL CHECK (activa IN (0, 1)),
  minutos_sin_puntos INTEGER NOT NULL,
  puntos_por_minuto INTEGER NOT NULL,
  puntos_unidad INTEGER NOT NULL,
  centavos_unidad INTEGER NOT NULL,
  tope INTEGER NOT NULL,
  origen TEXT NOT NULL CHECK (origen IN ('ciudad', 'pais', 'fabrica')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saldo_cliente_movimientos (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto <> 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  -- C-SALDO-LOTES (26 nov 2026): «vencimiento» = lo que quedaba de un regalo que venció. Las bases de
  -- antes de esta regla rehacen la tabla al arrancar (esquemaSaldoCliente.ts, sin perder filas).
  concepto TEXT NOT NULL CHECK (concepto IN ('regalo', 'recarga', 'uso_viaje', 'devolucion', 'ajuste', 'cierre_cuenta', 'vencimiento')),
  referencia TEXT NOT NULL UNIQUE,
  operacion_id TEXT,
  autor_id TEXT,
  motivo TEXT NOT NULL DEFAULT '',
  comprobante TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS saldo_cliente_movimientos_cliente ON saldo_cliente_movimientos(cliente_id, moneda, creado_en);
-- Las cargas del equipo por persona y día (topes diarios): solo las filas con autor.
CREATE INDEX IF NOT EXISTS saldo_cliente_movimientos_autor ON saldo_cliente_movimientos(autor_id, creado_en) WHERE autor_id IS NOT NULL;
-- El canario del saldo (`saludSaldoClientes`): los prepagos de 7 días por concepto y los clientes que
-- se movieron en el último día, sin recorrer la tabla entera.
CREATE INDEX IF NOT EXISTS saldo_cliente_movimientos_concepto ON saldo_cliente_movimientos(concepto, creado_en);
CREATE INDEX IF NOT EXISTS saldo_cliente_movimientos_fecha ON saldo_cliente_movimientos(creado_en);
-- Los disparadores (inmutable y nunca negativo) los crea esquemaSaldoCliente.ts al arrancar.
-- El saldo usado en cada viaje: se APARTA al pedir (sale del saldo), se LIBERA si el viaje no se hizo
-- (vuelve como devolución) y se COBRA al terminar (se le acredita al conductor como ganancia). Lo
-- dudoso queda «en_revision» hasta que el equipo lo mire (mismas protecciones que el regalo).
CREATE TABLE IF NOT EXISTS usos_saldo_divoox (
  operacion_id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  conductor_id TEXT,
  monto INTEGER NOT NULL CHECK (monto >= 0),
  apartado INTEGER NOT NULL CHECK (apartado > 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  pais TEXT NOT NULL,
  -- Antifraude (igual que el regalo): la huella del aparato que pidió y cuándo lo tomó el conductor.
  aparato TEXT,
  tomado_en TEXT,
  estado TEXT NOT NULL DEFAULT 'apartado' CHECK (estado IN ('apartado', 'cobrado', 'liberado', 'en_revision')),
  motivos TEXT NOT NULL DEFAULT '[]',
  detalle TEXT NOT NULL DEFAULT '',
  resuelto_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT,
  motivo TEXT
);
-- Por estado y fecha: lo usan el reloj (`estado = 'apartado'`, del más viejo al más nuevo), la
-- revisión del equipo y el canario. Un índice parcial con `IN (...)` SQLite no lo usa para `= 'apartado'`.
CREATE INDEX IF NOT EXISTS usos_saldo_divoox_estado ON usos_saldo_divoox(estado, creado_en);
CREATE INDEX IF NOT EXISTS usos_saldo_divoox_conductor ON usos_saldo_divoox(conductor_id, estado) WHERE conductor_id IS NOT NULL;
-- El canario: los usos cobrados de los últimos 7 días por la fecha de cierre (no la de creación).
CREATE INDEX IF NOT EXISTS usos_saldo_divoox_cerrado ON usos_saldo_divoox(estado, cerrado_en);

-- C-SALDO-LOTES (26 nov 2026, todos los países; Venezuela primero). Cada crédito del Saldo Divoox es un
-- LOTE con su origen y, si es un regalo, su vencimiento (el prepago del cliente nunca vence). El libro
-- (`saldo_cliente_movimientos`) sigue siendo la verdad del saldo; los lotes dicen DE QUÉ está hecho:
-- la suma de `restante` de los lotes de un cliente es siempre igual a la suma de su libro (canario).
-- Al usar saldo se gasta primero el regalo que vence antes, después el regalo sin vencimiento y al
-- final el prepago. Solo `saldoCliente.ts` y `saldoLotes.ts` escriben aquí.
CREATE TABLE IF NOT EXISTS saldo_cliente_lotes (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  moneda TEXT NOT NULL DEFAULT 'USD',
  tipo TEXT NOT NULL CHECK (tipo IN ('regalo', 'prepago')),
  origen TEXT NOT NULL CHECK (origen IN ('bienvenida', 'masiva', 'fidelidad', 'regalo_manual', 'prepago', 'migracion', 'devolucion')),
  -- La regla de bienvenida o de fidelidad, o la carga masiva, que pagó este regalo (su presupuesto).
  regla_id TEXT,
  zona_id TEXT,
  monto_inicial INTEGER NOT NULL CHECK (monto_inicial >= 0),
  restante INTEGER NOT NULL CHECK (restante >= 0),
  vencido INTEGER NOT NULL DEFAULT 0 CHECK (vencido >= 0),
  vence_en TEXT,
  -- La referencia del movimiento del libro que lo creó (una por lote: idempotencia).
  movimiento_ref TEXT NOT NULL UNIQUE,
  aviso_3d_en TEXT,
  aviso_hoy_en TEXT,
  prorrogado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (tipo = 'regalo' OR vence_en IS NULL)
);
CREATE INDEX IF NOT EXISTS saldo_cliente_lotes_cliente ON saldo_cliente_lotes(cliente_id, moneda);
-- El presupuesto y el tope diario de cada regla o carga masiva (suma de lo entregado por regla y fecha).
CREATE INDEX IF NOT EXISTS saldo_cliente_lotes_regla ON saldo_cliente_lotes(regla_id, creado_en) WHERE regla_id IS NOT NULL;
-- El barrido del vencimiento y los avisos: solo los regalos con algo por vencer (parciales).
CREATE INDEX IF NOT EXISTS saldo_cliente_lotes_vencer ON saldo_cliente_lotes(vence_en) WHERE vence_en IS NOT NULL AND restante > 0;
CREATE INDEX IF NOT EXISTS saldo_cliente_lotes_aviso3 ON saldo_cliente_lotes(vence_en) WHERE vence_en IS NOT NULL AND restante > 0 AND aviso_3d_en IS NULL;
CREATE INDEX IF NOT EXISTS saldo_cliente_lotes_avisohoy ON saldo_cliente_lotes(vence_en) WHERE vence_en IS NOT NULL AND restante > 0 AND aviso_hoy_en IS NULL;
-- De qué lote salió (o a cuál volvió) cada movimiento: + sale del lote, − vuelve al lote. Inmutable. Un
-- disparador baja (o sube) el `restante` del lote y frena si no alcanza o si el regalo ya venció.
CREATE TABLE IF NOT EXISTS saldo_cliente_consumos (
  id TEXT PRIMARY KEY,
  lote_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  referencia TEXT NOT NULL,
  operacion_id TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('uso', 'devolucion', 'vencimiento', 'cierre')),
  monto INTEGER NOT NULL CHECK (monto <> 0),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS saldo_cliente_consumos_ref ON saldo_cliente_consumos(referencia, lote_id);
CREATE INDEX IF NOT EXISTS saldo_cliente_consumos_operacion ON saldo_cliente_consumos(operacion_id) WHERE operacion_id IS NOT NULL;
-- C-PROMO-VENCE-ZONA (11 dic 2026, Richard: el saldo de promoción de Puerto Ordaz y San Félix vence el
-- 15 dic): cada lote de regalo (cliente) o regalo de arranque (conductor) que una regla de
-- `config.promo_vence_zonas` recortó, con su fecha de ANTES, para que el dueño lo pueda revertir.
CREATE TABLE IF NOT EXISTS promo_vence_lotes (
  regla_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('cliente', 'conductor')),
  lote_id TEXT NOT NULL,
  cuenta_id TEXT NOT NULL,
  vence_antes TEXT,
  revertido_en TEXT,
  revertido_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (regla_id, lote_id)
);
CREATE INDEX IF NOT EXISTS promo_vence_lotes_lote ON promo_vence_lotes(lote_id);
CREATE INDEX IF NOT EXISTS promo_vence_lotes_cuenta ON promo_vence_lotes(cuenta_id, regla_id);
-- Los avisos al celular de cada regla: uno por cuenta y por hora de aviso (numero = su lugar en la lista).
CREATE TABLE IF NOT EXISTS promo_vence_avisos (
  regla_id TEXT NOT NULL,
  cuenta_id TEXT NOT NULL,
  numero INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (regla_id, cuenta_id, numero)
);
-- C-SALDO-BIENVENIDA y C-SALDO-FIDELIDAD: las reglas por ciudad de los regalos automáticos. Nacen
-- APAGADAS. Bienvenida: X a cada cliente nuevo al confirmar su celular (presupuesto total y tope de 24 h).
-- Fidelidad: M cada N viajes reales (presupuesto del mes y premios por persona al mes).
CREATE TABLE IF NOT EXISTS saldo_reglas_regalo (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('bienvenida', 'fidelidad')),
  zona_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  vigencia_dias INTEGER NOT NULL DEFAULT 30 CHECK (vigencia_dias BETWEEN 1 AND 365),
  encendida INTEGER NOT NULL DEFAULT 0 CHECK (encendida IN (0, 1)),
  presupuesto INTEGER NOT NULL DEFAULT 0 CHECK (presupuesto >= 0),
  tope_diario INTEGER,
  cada_viajes INTEGER,
  tope_persona_mes INTEGER,
  actualizado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tipo, zona_id)
);
-- Una bienvenida por persona, por número y por aparato (huellas sin nombre, como el cupón de bienvenida).
-- C-REGALO-COMERCIO-NUEVO (29 nov 2026): el regalo de bienvenida del negocio por ciudad, como el del
-- conductor (monto, presupuesto, tope de 24 h, vigencia, encendido). Solo negocios creados desde que
-- se encendió.
CREATE TABLE IF NOT EXISTS regalo_comercio_nuevo (
  zona_id TEXT PRIMARY KEY,
  monto INTEGER NOT NULL CHECK (monto > 0),
  presupuesto INTEGER NOT NULL CHECK (presupuesto > 0),
  activo INTEGER NOT NULL DEFAULT 0,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  tope_diario INTEGER CHECK (tope_diario IS NULL OR tope_diario > 0),
  vigencia_dias INTEGER CHECK (vigencia_dias IS NULL OR vigencia_dias > 0),
  encendido_en TEXT
);
-- Una vez en la vida por negocio (la llave). `prueba` = cuenta de prueba: no gasta el presupuesto.
CREATE TABLE IF NOT EXISTS regalos_comercio_dados (
  restaurante_id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  moneda TEXT NOT NULL,
  monto INTEGER NOT NULL,
  prueba INTEGER NOT NULL DEFAULT 0,
  libro_id TEXT NOT NULL,
  vence_en TEXT,
  vencido INTEGER NOT NULL DEFAULT 0,
  vencido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS regalos_comercio_dados_zona ON regalos_comercio_dados(zona_id, prueba, creado_en);
-- C-REGALO-COMERCIO-UN-CELULAR (13 dic 2026): el negocio que no recibió el regalo porque su celular (el
-- del dueño o el del negocio) ya lo recibió con otro negocio. Sin el número: solo el otro negocio. El
-- reloj no vuelve a intentar estos y la ficha dice por qué.
CREATE TABLE IF NOT EXISTS regalos_comercio_negados (
  restaurante_id TEXT PRIMARY KEY,
  motivo TEXT NOT NULL CHECK (motivo IN ('mismo_celular')),
  otro_restaurante_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-CUPOS-REGALO-ZONA (6 dic 2026, apertura de Valencia, Richard por Gerencia): los cupos de regalo de
-- campaña de una zona, que paga el aporte de su Gerente de Zona. Un cupo por zona y tipo ('clientes',
-- 'motos' o 'autos'): monto en centavos de dólar, cuántas personas lo reciben como máximo y por cuántos
-- días vale. Nace apagado. Va aparte del regalo general (C-REGALO-TODAS) y nunca se suma a él: usa el
-- mismo hueco de «una vez en la vida», así que quien ya recibió el general no recibe el de campaña.
CREATE TABLE IF NOT EXISTS campana_cupos (
  zona_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('clientes', 'motos', 'autos')),
  monto INTEGER NOT NULL CHECK (monto > 0 AND monto <= 2000),
  cupo INTEGER NOT NULL CHECK (cupo > 0 AND cupo <= 100000),
  vigencia_dias INTEGER NOT NULL DEFAULT 30 CHECK (vigencia_dias > 0 AND vigencia_dias <= 365),
  encendido INTEGER NOT NULL DEFAULT 0,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, tipo)
);
-- Cada regalo de campaña entregado: uno por persona en la vida (la llave única). El conteo y la
-- entrega van en la MISMA sentencia: el cupo nunca se pasa, aunque lleguen dos a la vez.
CREATE TABLE IF NOT EXISTS campana_regalos_dados (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  usuario_id TEXT NOT NULL UNIQUE,
  monto INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS campana_regalos_dados_cupo ON campana_regalos_dados(zona_id, tipo);
-- C-CANARIO-REGALOS (29 nov 2026): lo que vio el robot diario de los regalos, por día, ciudad y papel.
CREATE TABLE IF NOT EXISTS canario_regalos (
  dia TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  rol TEXT NOT NULL,
  resultado TEXT NOT NULL,
  monto INTEGER NOT NULL DEFAULT 0,
  cuenta_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (dia, zona_id, rol)
);
CREATE TABLE IF NOT EXISTS saldo_bienvenidas (
  cliente_id TEXT PRIMARY KEY,
  telefono TEXT NOT NULL,
  aparato TEXT NOT NULL,
  regla_id TEXT NOT NULL,
  lote_id TEXT NOT NULL,
  monto INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS saldo_bienvenidas_telefono ON saldo_bienvenidas(telefono);
CREATE UNIQUE INDEX IF NOT EXISTS saldo_bienvenidas_aparato ON saldo_bienvenidas(aparato);
-- Confirmó su celular sin ciudad (o sin aparato): la bienvenida se decide en su primera cotización.
CREATE TABLE IF NOT EXISTS saldo_bienvenida_pendiente (
  cliente_id TEXT PRIMARY KEY,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-SALDO-FIDELIDAD: cada viaje real contado una sola vez por regla (el número del viaje en esa regla).
CREATE TABLE IF NOT EXISTS saldo_fidelidad_viajes (
  operacion_id TEXT PRIMARY KEY,
  regla_id TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  numero INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS saldo_fidelidad_viajes_cliente ON saldo_fidelidad_viajes(regla_id, cliente_id);
-- C-SALDO-MASIVO: las cargas masivas del equipo (filtros, monto por cliente, total confirmado, quién y
-- por qué) y su avance por tandas (cursor reanudable). El total confirmado es su presupuesto.
CREATE TABLE IF NOT EXISTS saldo_cargas_masivas (
  id TEXT PRIMARY KEY,
  autor_id TEXT NOT NULL,
  motivo TEXT NOT NULL,
  filtros_json TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  moneda TEXT NOT NULL DEFAULT 'USD',
  vigencia_dias INTEGER NOT NULL CHECK (vigencia_dias BETWEEN 1 AND 365),
  clientes INTEGER NOT NULL CHECK (clientes > 0),
  total INTEGER NOT NULL CHECK (total > 0),
  corte_en TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'en_curso' CHECK (estado IN ('en_curso', 'terminada', 'detenida')),
  cursor TEXT NOT NULL DEFAULT '',
  revisados INTEGER NOT NULL DEFAULT 0,
  acreditados INTEGER NOT NULL DEFAULT 0,
  idempotencia TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  terminado_en TEXT
);
CREATE INDEX IF NOT EXISTS saldo_cargas_masivas_en_curso ON saldo_cargas_masivas(creado_en) WHERE estado = 'en_curso';
CREATE INDEX IF NOT EXISTS saldo_cargas_masivas_fecha ON saldo_cargas_masivas(creado_en);

-- C-POSTULACION-GERENTE (30 nov 2026): «Postúlate como Gerente de Zona» (divoox.com/zone-managers).
-- Estados: nueva, en_revision, aprobada, rechazada. Aprobar NO nombra a nadie: el cargo se da desde
-- «Equipos de zona». es_prueba = 1 no cuenta en el número del menú.
CREATE TABLE IF NOT EXISTS postulaciones_gerente (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  documento TEXT NOT NULL,
  celular TEXT NOT NULL,
  correo TEXT NOT NULL,
  pais TEXT NOT NULL,
  zona TEXT NOT NULL,
  tiene_local INTEGER NOT NULL DEFAULT 0,
  local_direccion TEXT NOT NULL DEFAULT '',
  dedicacion TEXT NOT NULL DEFAULT '',
  experiencia TEXT NOT NULL DEFAULT '',
  horas TEXT NOT NULL DEFAULT '',
  como_consigue TEXT NOT NULL DEFAULT '',
  conoce_lineas INTEGER NOT NULL DEFAULT 0,
  lineas_detalle TEXT NOT NULL DEFAULT '',
  redes TEXT NOT NULL DEFAULT '',
  porque TEXT NOT NULL DEFAULT '',
  idioma TEXT NOT NULL DEFAULT 'es',
  estado TEXT NOT NULL DEFAULT 'nueva',
  es_prueba INTEGER NOT NULL DEFAULT 0,
  nota TEXT NOT NULL DEFAULT '',
  revisada_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS postulaciones_gerente_estado ON postulaciones_gerente(estado, creado_en);
-- C-CANDIDATO-CAPITAL (16 dic 2026): los correos automáticos al candidato (al llegar, «Entrevista»,
-- «Descartado»). Uno de cada tipo por postulación, nunca dos (la llave lo asegura), y queda en su ficha.
CREATE TABLE IF NOT EXISTS postulaciones_gerente_correos (
  postulacion_id TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('recibida', 'entrevista', 'descartada')),
  para TEXT NOT NULL DEFAULT '',
  resultado TEXT NOT NULL DEFAULT 'enviado' CHECK (resultado IN ('enviado', 'sin_correo', 'fallo')),
  enviado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (postulacion_id, tipo)
);
-- C-CANDIDATO-ESCRIBIRLE (16 dic 2026, pedido de Richard por Gerencia): la conversación de la ficha de
-- un candidato a Gerente de Zona. El equipo le escribe por el WhatsApp oficial de Divoox (con su
-- plantilla fuera de la ventana de 24 h) o por el correo de Divoox, y la respuesta del candidato vuelve
-- aquí, con fecha. `para`: su celular (E.164) o su correo, para reconocer la respuesta. `hilo`: la
-- clave de la dirección de respuesta del correo. `referencia`: el id del mensaje de Meta o del correo
-- (una respuesta repetida no entra dos veces).
CREATE TABLE IF NOT EXISTS postulaciones_gerente_mensajes (
  id TEXT PRIMARY KEY,
  postulacion_id TEXT NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('whatsapp', 'correo')),
  direccion TEXT NOT NULL CHECK (direccion IN ('salida', 'entrada')),
  texto TEXT NOT NULL,
  para TEXT NOT NULL DEFAULT '',
  hilo TEXT NOT NULL DEFAULT '',
  autor_id TEXT,
  autor_nombre TEXT NOT NULL DEFAULT '',
  resultado TEXT NOT NULL CHECK (resultado IN ('enviado', 'plantilla', 'fallo', 'recibido')),
  motivo TEXT NOT NULL DEFAULT '',
  referencia TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS postulaciones_gerente_mensajes_ficha
  ON postulaciones_gerente_mensajes(postulacion_id, creado_en);
CREATE INDEX IF NOT EXISTS postulaciones_gerente_mensajes_para
  ON postulaciones_gerente_mensajes(canal, para, creado_en);
CREATE INDEX IF NOT EXISTS postulaciones_gerente_mensajes_hilo
  ON postulaciones_gerente_mensajes(hilo) WHERE hilo <> '';
CREATE UNIQUE INDEX IF NOT EXISTS postulaciones_gerente_mensajes_ref
  ON postulaciones_gerente_mensajes(canal, referencia) WHERE referencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS postulaciones_gerente_entradas
  ON postulaciones_gerente_mensajes(direccion, creado_en);

-- 0.5b-2 (30 nov 2026): el llamado a conectarse cuando la ciudad está en rojo. Una fila por llamado
-- (los topes por persona se cuentan aquí) y `conectado_en` si se conectó por el aviso.
CREATE TABLE IF NOT EXISTS llamados_conectarse (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  conectado_en TEXT
);
CREATE INDEX IF NOT EXISTS llamados_conectarse_conductor ON llamados_conectarse(conductor_id, creado_en);
CREATE INDEX IF NOT EXISTS llamados_conectarse_dia ON llamados_conectarse(creado_en);
-- C-SIN-CONDUCTORES-CERCA (6 dic 2026): el llamado de Camila a los conductores DESCONECTADOS más
-- cercanos cuando un viaje no tiene a quién ofrecerse: de 5 en 5, una tanda más cada 60 segundos. Una
-- fila por viaje y conductor (el tope de 30 minutos por conductor se cuenta aquí).
CREATE TABLE IF NOT EXISTS llamados_cliente_cerca (
  operacion_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  tanda INTEGER NOT NULL,
  km REAL,
  canal TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (operacion_id, conductor_id)
);
CREATE INDEX IF NOT EXISTS llamados_cliente_cerca_conductor ON llamados_cliente_cerca(conductor_id, creado_en);
-- C-SIN-CONDUCTORES-CERCA: «Avísame cuando haya uno»: el pasajero pide que le avisemos (UNA vez, por la
-- app) cuando aparezca un conductor conectado de ese servicio cerca de su recogida. Caduca a las 2 horas.
CREATE TABLE IF NOT EXISTS avisame_conductor (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  vence_en TEXT NOT NULL,
  avisado_en TEXT
);
CREATE INDEX IF NOT EXISTS avisame_conductor_pendientes ON avisame_conductor(vence_en) WHERE avisado_en IS NULL;
CREATE INDEX IF NOT EXISTS avisame_conductor_cliente ON avisame_conductor(cliente_id, servicio_id);
-- C-AGENTE-OFERTA (17 dic 2026): el agente de oferta. Una fila por viaje y conductor avisado (la clave no
-- deja avisar dos veces por el mismo viaje; el tope por persona se cuenta aquí). `conectado_en` marca a
-- quien se conectó dentro de los 90 minutos del aviso; `escalado_*` es el WhatsApp o SMS de la escalera.
CREATE TABLE IF NOT EXISTS agente_oferta_avisos (
  operacion_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  motivo TEXT NOT NULL,
  km REAL,
  canal TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  conectado_en TEXT,
  escalado_en TEXT,
  escalado_canal TEXT,
  -- Las cifras que justificaron el aviso (para revisarlo después): viajes sin atender en la ciudad y el
  -- servicio, conductores conectados cerca, el mínimo calculado, los segundos que llevaba buscando ese
  -- viaje y el título que se mandó.
  viajes_esperando INTEGER,
  conectados_cerca INTEGER,
  minimo INTEGER,
  segundos_viaje INTEGER,
  texto TEXT,
  PRIMARY KEY (operacion_id, conductor_id)
);
CREATE INDEX IF NOT EXISTS agente_oferta_avisos_conductor ON agente_oferta_avisos(conductor_id, creado_en);
CREATE INDEX IF NOT EXISTS agente_oferta_avisos_zona ON agente_oferta_avisos(zona_id, creado_en);
-- C-AGENTE-OFERTA: cada aviso al Gerente («Hay 3 viajes de Carro esperando en Puerto Ordaz»); su hora es el
-- freno de un aviso cada cierto tiempo por ciudad y servicio.
CREATE TABLE IF NOT EXISTS agente_oferta_gerentes (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  viajes INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS agente_oferta_gerentes_zona ON agente_oferta_gerentes(zona_id, servicio_id, creado_en);
-- C-AGENTE-OFERTA: el resumen diario por ciudad de las horas en que falta oferta (uno por ciudad y día).
CREATE TABLE IF NOT EXISTS agente_oferta_resumen (
  zona_id TEXT NOT NULL,
  dia TEXT NOT NULL,
  horas_json TEXT NOT NULL,
  texto_es TEXT NOT NULL DEFAULT '',
  texto_en TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, dia)
);
-- Quien no quiere recibir los llamados a conectarse (lo apaga en su perfil de Driver).
CREATE TABLE IF NOT EXISTS llamados_bajas (
  usuario_id TEXT PRIMARY KEY,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 0.5b-3 (30 nov 2026): bonos por meta armados desde el panel. El premio se crea con una sola sentencia
-- que comprueba presupuesto y cupo contando los premios (uno por conductor y meta).
CREATE TABLE IF NOT EXISTS metas_bono (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  servicios_json TEXT NOT NULL,
  objetivo INTEGER NOT NULL CHECK (objetivo > 0),
  bono INTEGER NOT NULL CHECK (bono > 0),
  moneda TEXT NOT NULL,
  presupuesto INTEGER NOT NULL CHECK (presupuesto > 0),
  tope_ganadores INTEGER,
  inicio TEXT NOT NULL,
  fin TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1,
  creado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS metas_bono_vigentes ON metas_bono(activa, fin);
CREATE TABLE IF NOT EXISTS metas_bono_premios (
  meta_id TEXT NOT NULL,
  conductor_id TEXT NOT NULL,
  monto INTEGER NOT NULL CHECK (monto > 0),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (meta_id, conductor_id)
);
-- C-GERENTE-ZONA (30 nov 2026, Richard: un Gerente de Zona por zona, con sus ganancias) — todos los
-- países. El cargo: UN gerente activo por zona y UN cargo activo por persona (fin_en NULL = activo).
-- Quitar el cargo pone fin_en (nada se borra). `cargo` = 'gerente' o 'director' (Director de Zona).
CREATE TABLE IF NOT EXISTS gerentes_zona (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  equipo_id TEXT NOT NULL,
  cargo TEXT NOT NULL DEFAULT 'gerente' CHECK (cargo IN ('gerente', 'director')),
  inicio_en TEXT NOT NULL,
  fin_en TEXT,
  motivo_fin TEXT,
  nombrado_por TEXT,
  acuerdo_version TEXT,
  acuerdo_aceptado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-GERENTE-DOS-ZONAS (8 dic 2026, Richard: el Gerente de Valencia dirige también Maracay): una persona
-- puede tener un cargo activo POR ZONA (antes, uno solo en total). El índice viejo
-- `gerentes_zona_persona_activa` lo retira la migración de arranque (indicesRetirados.ts).
CREATE UNIQUE INDEX IF NOT EXISTS gerentes_zona_persona_zona_activa ON gerentes_zona(usuario_id, zona_id) WHERE fin_en IS NULL;
-- C-VARIOS-GERENTES (30 nov 2026): una zona puede tener varios Gerentes de Zona. El índice único
-- `gerentes_zona_zona_activa` se quitó (en producción, con DROP INDEX aparte; ver CANDADOS.md).
CREATE INDEX IF NOT EXISTS gerentes_zona_zona ON gerentes_zona(zona_id) WHERE fin_en IS NULL;
CREATE INDEX IF NOT EXISTS gerentes_zona_usuario ON gerentes_zona(usuario_id, inicio_en);
-- C-GERENTE-CONTACTO (6 dic 2026, «Tu Gerente de Zona»): lo que el Gerente carga una vez para su
-- equipo y cada conductor de su equipo ve en Driver. El grupo de WhatsApp solo lo ven los conductores
-- de la zona del Gerente (se filtra al leer). El pago móvil, solo donde el país lo usa (Venezuela).
-- `aviso_completar_en`: el aviso único «Completa los datos para tu equipo» (una sola vez, registrado).
CREATE TABLE IF NOT EXISTS gerente_contacto (
  usuario_id TEXT PRIMARY KEY,
  telefono TEXT,
  whatsapp TEXT,
  grupo_url TEXT,
  venta_direccion TEXT,
  venta_lat REAL,
  venta_lng REAL,
  venta_horario TEXT,
  pm_banco TEXT,
  pm_telefono TEXT,
  pm_documento TEXT,
  formas_pago TEXT,
  actualizado_en TEXT,
  aviso_completar_en TEXT,
  -- C-CONTACTO-DE-ATENCION (15 dic 2026): el Gerente de Operaciones que atiende a los conductores en lugar del
  -- Gerente de Zona (sin valor = lo atiende él mismo; también en COLUMNAS).
  atiende_operador_id TEXT
);
-- C-BIENVENIDA-GRUPO-ZONA (9 dic 2026): el enlace del grupo de WhatsApp de cada zona (uno por zona).
-- Lo carga el Gerente de la zona (fuente «gerente») o el superadmin (fuente «equipo»); gana el último.
CREATE TABLE IF NOT EXISTS zona_grupo_whatsapp (
  zona_id TEXT PRIMARY KEY,
  grupo_url TEXT,
  fuente TEXT NOT NULL DEFAULT 'equipo',
  cargado_por TEXT,
  actualizado_en TEXT
);
-- C-GRUPOS-POR-PUBLICO (14 dic 2026, orden de Richard): cada ciudad tiene tres grupos separados. El de
-- conductores sigue en `zona_grupo_whatsapp`; aquí van el de clientes y el de comercios, uno por zona y
-- público. El servidor le da cada enlace SOLO a su público; sin grupo cargado, ese público no ve nada.
CREATE TABLE IF NOT EXISTS zona_grupos_publico (
  zona_id TEXT NOT NULL,
  publico TEXT NOT NULL CHECK (publico IN ('clientes', 'comercios')),
  grupo_url TEXT,
  nombre TEXT NOT NULL DEFAULT '',
  nombre_en TEXT NOT NULL DEFAULT '',
  fuente TEXT NOT NULL DEFAULT 'equipo',
  cargado_por TEXT,
  actualizado_en TEXT,
  PRIMARY KEY (zona_id, publico)
);
-- La bienvenida de los grupos de clientes y de comercios, vista una sola vez por persona y público.
CREATE TABLE IF NOT EXISTS bienvenida_grupo_publico_vista (
  usuario_id TEXT NOT NULL,
  publico TEXT NOT NULL,
  zona_id TEXT,
  visto_en TEXT NOT NULL,
  PRIMARY KEY (usuario_id, publico)
);
-- C-AVISOS-ZONA-LOCALES (12 dic 2026, Richard: «deberían ya descentralizarse en cada punto»): los avisos
-- operativos abiertos de cada zona y desde cuándo. Lo escribe solo el reloj, y solo cuando algo cambia
-- (nace o se resuelve un aviso): mirar el panel nunca escribe. Un aviso resuelto se borra.
CREATE TABLE IF NOT EXISTS avisos_zona (
  zona_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  desde TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (zona_id, tipo)
);
-- C-BIENVENIDA-GRUPO-ZONA: quién ya vio la bienvenida con el grupo de su zona (sale una sola vez).
CREATE TABLE IF NOT EXISTS bienvenida_grupo_vista (
  usuario_id TEXT PRIMARY KEY,
  zona_id TEXT,
  visto_en TEXT NOT NULL
);
-- Lo que gana cada semana (lunes UTC) y moneda, en centavos, con los porcentajes que se usaron. Se
-- calcula sola el lunes; el equipo la marca «pagada» con su referencia. Ningún dinero se mueve solo.
CREATE TABLE IF NOT EXISTS gerente_liquidaciones (
  id TEXT PRIMARY KEY,
  gerente_id TEXT NOT NULL,
  semana TEXT NOT NULL,
  moneda TEXT NOT NULL,
  saldo_vendido INTEGER NOT NULL DEFAULT 0,
  comision_equipo INTEGER NOT NULL DEFAULT 0,
  pct_saldo INTEGER NOT NULL,
  pct_equipo INTEGER NOT NULL,
  monto_saldo INTEGER NOT NULL DEFAULT 0,
  monto_equipo INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'por_pagar' CHECK (estado IN ('por_pagar', 'pagada')),
  -- C-PORCENTAJE-POR-GERENTE: lo que Divoox cobró a los comercios de su equipo, su % y su parte.
  comision_comercios INTEGER NOT NULL DEFAULT 0,
  pct_comercios INTEGER NOT NULL DEFAULT 0,
  monto_comercios INTEGER NOT NULL DEFAULT 0,
  -- C-REPARTO-ZONA: con qué se calculó su parte del equipo (puntos de cada viaje y comisión, en
  -- centésimas, o NULL si fue en %) y si fue de su equipo o de toda la zona.
  puntos_viaje INTEGER,
  tasa_viaje INTEGER,
  alcance TEXT NOT NULL DEFAULT 'equipo',
  pagada_en TEXT,
  pagada_por TEXT,
  referencia_pago TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (gerente_id, semana, moneda)
);
CREATE INDEX IF NOT EXISTS gerente_liquidaciones_estado ON gerente_liquidaciones(estado, semana);
-- C-PORCENTAJE-POR-GERENTE (9 dic 2026, Richard por Gerencia: «lo firmado manda»): los porcentajes
-- propios de un Gerente de Zona, los de su contrato. NULL = rige el general (la clave
-- `gerentes:porcentajes` o los de fábrica). Uno por persona: lo sigue aunque cambie de zona.
CREATE TABLE IF NOT EXISTS gerente_porcentajes (
  usuario_id TEXT PRIMARY KEY,
  equipo INTEGER CHECK (equipo IS NULL OR (equipo >= 0 AND equipo <= 100)),
  saldo INTEGER CHECK (saldo IS NULL OR (saldo >= 0 AND saldo <= 100)),
  restaurantes INTEGER CHECK (restaurantes IS NULL OR (restaurantes >= 0 AND restaurantes <= 100)),
  -- C-REPARTO-ZONA: su parte en PUNTOS de cada viaje (centésimas: 500 = 5 puntos) sobre una comisión de
  -- `tasa_viaje` (centésimas: 1500 = 15 %); manda sobre `equipo`. `alcance`: su equipo o toda su zona.
  puntos_viaje INTEGER CHECK (puntos_viaje IS NULL OR (puntos_viaje >= 0 AND puntos_viaje <= 10000)),
  tasa_viaje INTEGER CHECK (tasa_viaje IS NULL OR (tasa_viaje > 0 AND tasa_viaje <= 10000)),
  alcance TEXT CHECK (alcance IS NULL OR alcance IN ('equipo', 'zona')),
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- C-DIVOOX-ONE (13 dic 2026, roadmap aprobado por Richard): Divoox One, pedir el viaje hablando o
-- escribiendo. Su gasto de IA va aparte del de Camila, con tope fijo en código (C-DIVOOX-ONE-TOPE).
CREATE TABLE IF NOT EXISTS one_gasto (
  dia TEXT PRIMARY KEY,
  microdolares INTEGER NOT NULL DEFAULT 0,
  llamadas INTEGER NOT NULL DEFAULT 0,
  avisado INTEGER NOT NULL DEFAULT 0,
  intentos_sin_toque INTEGER NOT NULL DEFAULT 0,
  error_en TEXT,
  error TEXT
);
-- Cada frase que la persona le dice o escribe a Divoox One, y en qué terminó (la medición del piloto).
CREATE TABLE IF NOT EXISTS one_frases (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT,
  canal TEXT NOT NULL CHECK (canal IN ('voz', 'texto', 'boton')),
  resultado TEXT NOT NULL CHECK (resultado IN
    ('tarjeta', 'duda', 'falta', 'respuesta', 'error', 'tope', 'no_encontrado')),
  propuesta_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS one_frases_zona_fecha ON one_frases(zona_id, creado_en);
CREATE INDEX IF NOT EXISTS one_frases_usuario_fecha ON one_frases(usuario_id, creado_en);
-- Cada tarjeta de viaje que preparó Divoox One. El viaje SOLO nace de aquí con el toque de la persona
-- en «Confirmar viaje» (confirmada_en), nunca por el modelo (C-DIVOOX-ONE-TOQUE).
CREATE TABLE IF NOT EXISTS one_propuestas (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT,
  cotizacion_id TEXT NOT NULL,
  servicio TEXT NOT NULL,
  origen_json TEXT NOT NULL,
  destino_json TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cambiada_en TEXT,
  confirmada_en TEXT,
  viaje_id TEXT
);
CREATE INDEX IF NOT EXISTS one_propuestas_usuario ON one_propuestas(usuario_id, creado_en);
CREATE INDEX IF NOT EXISTS one_propuestas_zona_fecha ON one_propuestas(zona_id, creado_en);
CREATE UNIQUE INDEX IF NOT EXISTS one_propuestas_cotizacion ON one_propuestas(cotizacion_id);

-- C-GERENTE-ZONA-RELLENO: los equipos de gerente de hoy (equipo activo con fila en `lineas`) entran
-- como Gerente de Zona desde el día de su equipo. INSERT OR IGNORE y solo equipos sin cargo anotado:
-- un cargo quitado no vuelve, y si la zona o la persona ya tienen cargo activo no se pisa.
INSERT OR IGNORE INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por)
  SELECT 'gz-' || e.id, e.lider_id, e.zona_id, e.id, 'gerente', e.creado_en, e.creado_por
    FROM equipos e JOIN lineas l ON l.equipo_id = e.id
   WHERE e.activo = 1 AND NOT EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.equipo_id = e.id)
   ORDER BY e.creado_en;
-- FIN C-GERENTE-ZONA-RELLENO

-- C-CAMILA-FORMULARIO (1 dic 2026): el formulario por conversación de Camila (qué dato le está
-- pidiendo a cada persona y lo que ya contestó). Una fila por persona; vence a los 3 días sin uso y se
-- borra con la cuenta (sentenciasBorrarDeCamila).
CREATE TABLE IF NOT EXISTS camila_formularios (
  persona_id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  campo TEXT NOT NULL,
  datos_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-GERENTE-POR-VIAJE (2 dic 2026, Richard por Gerencia): la parte del Gerente de Zona en cada comisión de
-- su equipo, guardada al liquidar la semana (la suma por liquidación cuadra al centavo con
-- gerente_liquidaciones.monto_equipo). Es un rastro para las métricas, no dinero que se mueve.
CREATE TABLE IF NOT EXISTS gerente_partes_viaje (
  id TEXT PRIMARY KEY,
  liquidacion_id TEXT NOT NULL,
  gerente_id TEXT NOT NULL,
  semana TEXT NOT NULL,
  moneda TEXT NOT NULL,
  libro_id TEXT NOT NULL,
  operacion_id TEXT,
  pedido_id TEXT,
  comision INTEGER NOT NULL,
  pct INTEGER NOT NULL,
  parte INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS gerente_partes_viaje_unica ON gerente_partes_viaje(liquidacion_id, libro_id);
CREATE INDEX IF NOT EXISTS gerente_partes_viaje_operacion ON gerente_partes_viaje(operacion_id) WHERE operacion_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS gerente_partes_viaje_pedido ON gerente_partes_viaje(pedido_id) WHERE pedido_id IS NOT NULL;

-- C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia): los contratos de zona que el Gerente de
-- Zona firma en línea con un enlace único y privado. Solo se guarda la huella (sha256) del enlace; el
-- texto firmado queda con su huella sha256 y ya no se edita (los frenos de la base están en
-- esquemaContratos.ts). Las imágenes y los PDF van en el almacén de archivos (claves en *_imagen, pdf_*).
CREATE TABLE IF NOT EXISTS contratos (
  id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL DEFAULT '',
  plantilla TEXT NOT NULL,
  datos TEXT NOT NULL DEFAULT '{}',
  texto_final TEXT NOT NULL,
  huella TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  descarga_hash TEXT,
  estado TEXT NOT NULL DEFAULT 'enviado'
    CHECK (estado IN ('enviado', 'visto', 'firmado', 'contrafirmado', 'alterado')),
  visto_en TEXT,
  firmado_en TEXT,
  firma_nombre TEXT,
  firma_cedula TEXT,
  firma_correo TEXT,
  firma_celular TEXT,
  firma_ip TEXT,
  firma_aparato TEXT,
  firma_empresa TEXT,
  firma_rif TEXT,
  firma_imagen TEXT,
  contrafirmado_en TEXT,
  contrafirma_por TEXT,
  contrafirma_nombre TEXT,
  pdf_firmado TEXT,
  escaneo_papel TEXT,
  creado_por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS contratos_token ON contratos(token_hash);
CREATE UNIQUE INDEX IF NOT EXISTS contratos_descarga ON contratos(descarga_hash) WHERE descarga_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS contratos_fecha ON contratos(creado_en);

-- C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard: abrir Aragua con Maracay a la cabeza y luego
-- Carabobo) — Venezuela. El catálogo de ciudades de Divoox: estado, ciudad, municipio, habitantes
-- estimados, prioridad (1 a 3) y la zona de Divoox a la que pertenece. Se carga y se edita desde el
-- superadmin (Ciudades por abrir → Por municipio): importar un JSON o agregar a mano. `zona_id` es texto
-- sin llave foránea a propósito: una ciudad se carga antes de que su zona exista. La pieza pura que lo
-- lee y cuenta la penetración es packages/compartido/src/ciudadesCatalogo.ts.
CREATE TABLE IF NOT EXISTS ciudades_catalogo (
  id TEXT PRIMARY KEY,
  pais TEXT NOT NULL,
  estado_codigo TEXT NOT NULL,
  estado TEXT NOT NULL,
  ciudad TEXT NOT NULL,
  municipio TEXT NOT NULL,
  habitantes INTEGER NOT NULL DEFAULT 0 CHECK (habitantes >= 0),
  prioridad INTEGER NOT NULL DEFAULT 2 CHECK (prioridad IN (1, 2, 3)),
  -- El eje de campaña de la ciudad («Gran Maracay»): agrupa ciudades para segmentar campañas.
  eje TEXT NOT NULL DEFAULT '',
  zona_id TEXT,
  actualizado_por TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ciudades_catalogo_zona ON ciudades_catalogo(zona_id);
-- La lista de Aragua que pasó Richard (18 ciudades, zona de Maracay), con el eje de cada prioridad, sembrada UNA sola vez:
-- si el equipo quita o cambia una, la publicación siguiente no la vuelve a poner (marca en config).
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-girardot-maracay', 'VE', 'D', 'Aragua', 'Maracay', 'Girardot', 475000, 1, 'Gran Maracay', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-mario-briceno-iragorry-el-limon', 'VE', 'D', 'Aragua', 'El Limón', 'Mario Briceño Iragorry', 117500, 1, 'Gran Maracay', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-santiago-marino-turmero', 'VE', 'D', 'Aragua', 'Turmero', 'Santiago Mariño', 250000, 1, 'Gran Maracay', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-francisco-linares-alcantara-santa-rita', 'VE', 'D', 'Aragua', 'Santa Rita', 'Francisco Linares Alcántara', 147500, 1, 'Gran Maracay', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-libertador-palo-negro', 'VE', 'D', 'Aragua', 'Palo Negro', 'Libertador', 137500, 1, 'Gran Maracay', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-jose-felix-ribas-la-victoria', 'VE', 'D', 'Aragua', 'La Victoria', 'José Félix Ribas', 170000, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-sucre-cagua', 'VE', 'D', 'Aragua', 'Cagua', 'Sucre', 137500, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-jose-angel-lamas-santa-cruz', 'VE', 'D', 'Aragua', 'Santa Cruz', 'José Ángel Lamas', 42500, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-zamora-villa-de-cura', 'VE', 'D', 'Aragua', 'Villa de Cura', 'Zamora', 167500, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-bolivar-san-mateo', 'VE', 'D', 'Aragua', 'San Mateo', 'Bolívar', 47500, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-santos-michelena-las-tejerias', 'VE', 'D', 'Aragua', 'Las Tejerías', 'Santos Michelena', 47500, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-revenga-el-consejo', 'VE', 'D', 'Aragua', 'El Consejo', 'Revenga', 57500, 2, 'Eje Este / Corredor Industrial', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-tovar-la-colonia-tovar', 'VE', 'D', 'Aragua', 'La Colonia Tovar', 'Tovar', 22500, 3, 'Costa, Montaña y Sur', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-costa-de-oro-ocumare-de-la-costa', 'VE', 'D', 'Aragua', 'Ocumare de la Costa', 'Costa de Oro', 17500, 3, 'Costa, Montaña y Sur', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-san-casimiro-san-casimiro', 'VE', 'D', 'Aragua', 'San Casimiro', 'San Casimiro', 32500, 3, 'Costa, Montaña y Sur', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-san-sebastian-san-sebastian-de-los-reyes', 'VE', 'D', 'Aragua', 'San Sebastián de los Reyes', 'San Sebastián', 27500, 3, 'Costa, Montaña y Sur', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-camatagua-camatagua', 'VE', 'D', 'Aragua', 'Camatagua', 'Camatagua', 22500, 3, 'Costa, Montaña y Sur', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-D-urdaneta-barbacoas', 'VE', 'D', 'Aragua', 'Barbacoas', 'Urdaneta', 27500, 3, 'Costa, Montaña y Sur', 'VE-ARA-MARACAY', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:aragua');
INSERT OR IGNORE INTO config (clave, valor) VALUES ('ciudades_catalogo:semilla:aragua', '2026-12-08');
-- La lista de Carabobo que pasó Richard (14 ciudades, zona de Valencia), con el eje de cada prioridad, sembrada UNA sola vez:
-- si el equipo quita o cambia una, la publicación siguiente no la vuelve a poner (marca en config).
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-valencia-valencia', 'VE', 'G', 'Carabobo', 'Valencia', 'Valencia', 950000, 1, 'Gran Valencia', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-naguanagua-naguanagua', 'VE', 'G', 'Carabobo', 'Naguanagua', 'Naguanagua', 200000, 1, 'Gran Valencia', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-san-diego-san-diego', 'VE', 'G', 'Carabobo', 'San Diego', 'San Diego', 120000, 1, 'Gran Valencia', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-los-guayos-los-guayos', 'VE', 'G', 'Carabobo', 'Los Guayos', 'Los Guayos', 190000, 1, 'Gran Valencia', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-libertador-tocuyito', 'VE', 'G', 'Carabobo', 'Tocuyito', 'Libertador', 220000, 1, 'Gran Valencia', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-guacara-guacara', 'VE', 'G', 'Carabobo', 'Guacara', 'Guacara', 220000, 2, 'Eje Oriental e Industrial', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-san-joaquin-san-joaquin', 'VE', 'G', 'Carabobo', 'San Joaquín', 'San Joaquín', 85000, 2, 'Eje Oriental e Industrial', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-diego-ibarra-mariara', 'VE', 'G', 'Carabobo', 'Mariara', 'Diego Ibarra', 127500, 2, 'Eje Oriental e Industrial', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-carlos-arvelo-guigue', 'VE', 'G', 'Carabobo', 'Güigüe', 'Carlos Arvelo', 170000, 2, 'Eje Oriental e Industrial', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-puerto-cabello-puerto-cabello', 'VE', 'G', 'Carabobo', 'Puerto Cabello', 'Puerto Cabello', 220000, 3, 'Eje Costero y Occidental', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-juan-jose-mora-moron', 'VE', 'G', 'Carabobo', 'Morón', 'Juan José Mora', 80000, 3, 'Eje Costero y Occidental', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-bejuma-bejuma', 'VE', 'G', 'Carabobo', 'Bejuma', 'Bejuma', 55000, 3, 'Eje Costero y Occidental', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-montalban-montalban', 'VE', 'G', 'Carabobo', 'Montalbán', 'Montalbán', 27500, 3, 'Eje Costero y Occidental', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO ciudades_catalogo (id, pais, estado_codigo, estado, ciudad, municipio, habitantes, prioridad, eje, zona_id, actualizado_por)
  SELECT 'VE-G-miranda-miranda', 'VE', 'G', 'Carabobo', 'Miranda', 'Miranda', 32500, 3, 'Eje Costero y Occidental', 'VE-CAR-VALENCIA', 'semilla'
  WHERE NOT EXISTS (SELECT 1 FROM config WHERE clave = 'ciudades_catalogo:semilla:carabobo');
INSERT OR IGNORE INTO config (clave, valor) VALUES ('ciudades_catalogo:semilla:carabobo', '2026-12-08');
-- C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Richard con un conductor de Guayana que salía «Puede
-- trabajar» y no le funcionaba nada) — todos los países. Los conductores aprobados que no pueden
-- trabajar de verdad, con el motivo y desde cuándo. La llena el reloj una vez por hora (escribe solo
-- lo que cambió); el panel del superadmin y el del Gerente de Zona solo la leen. Una fila abierta por
-- conductor y motivo; al resolverse se cierra (resuelta_en), nunca se borra.
CREATE TABLE IF NOT EXISTS cuentas_trabadas (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  -- C-VEHICULO-SIN-FOTOS: la misma lista que MOTIVOS_TRABADA (una base vieja la rehace el arranque).
  motivo TEXT NOT NULL CHECK (motivo IN ('viaje_trabado', 'ofertas_sin_respuesta', 'sin_avisos',
    'vehiculo_sin_fotos', 'nunca_conectado', 'sin_conectarse')),
  zona_id TEXT,
  desde TEXT NOT NULL,
  referencia TEXT,
  detectada_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelta_en TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS cuentas_trabadas_abierta ON cuentas_trabadas(conductor_id, motivo) WHERE resuelta_en IS NULL;
CREATE INDEX IF NOT EXISTS cuentas_trabadas_zona ON cuentas_trabadas(zona_id, desde) WHERE resuelta_en IS NULL;
-- Una alerta por conductor y día (el canario de cada hora no repite).
CREATE TABLE IF NOT EXISTS cuentas_trabadas_alertas (
  conductor_id TEXT NOT NULL,
  dia TEXT NOT NULL,
  creada_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (conductor_id, dia)
);
-- C-TRABADAS-AUTO (11 dic 2026, Richard: «todo lo repetitivo hay que automatizarlo») — todos los
-- países. El caso de un conductor trabado, seguido solo: cuántos avisos se le mandaron por el WhatsApp
-- oficial (o por la app), por dónde, y en qué va. UN caso abierto por conductor; al destrabarse se
-- cierra solo (cerrado_en), nunca se borra. Lo escribe el reloj de cada hora, solo cuando algo cambia.
CREATE TABLE IF NOT EXISTS trabadas_seguimiento (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  causa TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'en_espera' CHECK (estado IN ('en_espera', 'avisado', 'necesita_persona', 'destrabado')),
  avisos INTEGER NOT NULL DEFAULT 0,
  via TEXT CHECK (via IS NULL OR via IN ('whatsapp', 'app')),
  porque TEXT CHECK (porque IS NULL OR porque IN ('sin_cambio', 'sin_canal', 'viaje')),
  abierto_en TEXT NOT NULL DEFAULT (datetime('now')),
  ultimo_aviso_en TEXT,
  cerrado_en TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS trabadas_seguimiento_abierto ON trabadas_seguimiento(conductor_id) WHERE cerrado_en IS NULL;
CREATE INDEX IF NOT EXISTS trabadas_seguimiento_conductor ON trabadas_seguimiento(conductor_id, ultimo_aviso_en);
CREATE INDEX IF NOT EXISTS trabadas_seguimiento_cerrado ON trabadas_seguimiento(cerrado_en) WHERE cerrado_en IS NOT NULL;
-- C-OFERTAS-SIN-RESPUESTA: cuándo el sistema desconectó a un conductor (por no responder ofertas
-- seguidas). La racha se cuenta desde la última: al volver a conectarse empieza de cero.
CREATE TABLE IF NOT EXISTS conductor_desconexiones (
  id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  motivo TEXT NOT NULL CHECK (motivo IN ('ofertas_sin_respuesta', 'equipo')),
  en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS conductor_desconexiones_conductor ON conductor_desconexiones(conductor_id, en);

-- C-AGUA-RECARGA (9 dic 2026, Richard: «en Venezuela casi todos recargan agua en botellón»). Todos los
-- países; los modos y tamaños de cada país viven en packages/compartido/src/agua.ts. Ficha:
-- docs/investigaciones-rea/2026-12-09-agua-botellon-recarga.md.
-- El modo del comercio de agua: «recarga» (ida y vuelta: casa del cliente → recargadora → casa del
-- cliente) o «venta» (el botellón lleno, un pedido normal). Lo elige el comercio en Merchant. Los
-- botellones con su precio viven en su catálogo (sku AGUA-<tamaño>).
CREATE TABLE IF NOT EXISTS agua_comercios (
  comercio_id TEXT PRIMARY KEY REFERENCES restaurantes(id),
  modo TEXT NOT NULL DEFAULT 'recarga' CHECK (modo IN ('recarga', 'venta')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Un pedido de recarga es UNA operación con tres paradas (como C-FLEX-OCUPACION: el repartidor la
-- lleva entera). El pedido sigue su máquina de siempre (aceptado → listo → en_camino → entregado); la
-- etapa dice en qué parada va. Las transiciones las vigila un disparador (esquemaAgua.ts).
CREATE TABLE IF NOT EXISTS recargas_pedido (
  pedido_id TEXT PRIMARY KEY REFERENCES pedidos(id),
  botellones INTEGER NOT NULL CHECK (botellones BETWEEN 1 AND 4),
  etapa TEXT NOT NULL DEFAULT 'ir_cliente' CHECK (etapa IN ('ir_cliente', 'vacios_recogidos', 'en_recargadora', 'llenos', 'sin_recarga', 'cancelada')),
  -- Cuatro dígitos que el cliente le dicta al repartidor al darle los vacíos (si no hay foto).
  codigo TEXT NOT NULL,
  llego_cliente_en TEXT,
  vacios_en TEXT,
  vacios_metros INTEGER,
  -- Clave de la foto en el almacén privado (la de los vacíos y la de los vacíos devueltos).
  foto_vacios TEXT,
  recargadora_en TEXT,
  llenos_en TEXT,
  sin_recarga_en TEXT,
  devueltos_en TEXT,
  foto_devueltos TEXT,
  cancelada_en TEXT,
  motivo TEXT,
  -- Lo que se cobró por cancelar con el repartidor en camino (centavos de la moneda del pedido).
  cargo INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS recargas_pedido_abiertas ON recargas_pedido(etapa) WHERE etapa IN ('ir_cliente', 'vacios_recogidos', 'en_recargadora', 'sin_recarga');

-- C-HISTORIAL-DESCONEXIONES (9 dic 2026, emergencia de Guayana: los conductores se desconectaban solos
-- y nadie sabía por qué). Cada desconexión, y cada aviso «¿Sigues conectado?» que la precede, queda
-- con su motivo, su origen (servidor, app, el conductor o el equipo) y la versión de la app que tenía.
-- Lo leen el superadmin y el Gerente de Zona (lectura por índice; mirar no escribe).
CREATE TABLE IF NOT EXISTS historial_conexion (
  id INTEGER PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  evento TEXT NOT NULL CHECK (evento IN ('aviso_senal', 'desconectado')),
  motivo TEXT NOT NULL,
  origen TEXT NOT NULL CHECK (origen IN ('servidor', 'app', 'conductor', 'equipo')),
  plataforma TEXT,
  version TEXT,
  en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS historial_conexion_conductor ON historial_conexion(conductor_id, en);
CREATE INDEX IF NOT EXISTS historial_conexion_zona ON historial_conexion(zona_id, en);
-- C-SENAL-NO-DESCONECTA (12 dic 2026): el contador de desconexiones del canario lee las últimas 24 horas.
CREATE INDEX IF NOT EXISTS historial_conexion_en ON historial_conexion(en);
-- El disparador que anota cada desconexión vive en esquemaRastro.ts (DISPARADORES_RASTRO): este
-- bloque solo lleva tablas e índices.

-- C-CONEXION-INTENTOS (26 dic 2026, Richard por Gerencia) — todos los países. Tabla hermana de
-- `historial_conexion` (rehacer aquella para sumarle eventos sería borrar y renombrar en producción).
-- `conectado`: una fila por conexión real, la escribe el disparador `conexion_intentos_conectado`
-- (esquemaRastro.ts), motivo «ok». `rechazado`: el servidor le dijo que no; `motivo` sale de la lista
-- cerrada MOTIVOS_RECHAZO_CONEXION (compartido), `detalle` es el código corto del servidor (nunca datos
-- de la persona) y `veces` cuenta los reintentos con el mismo motivo en diez minutos. Hora en UTC.
CREATE TABLE IF NOT EXISTS conexion_intentos (
  id INTEGER PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  zona_id TEXT,
  evento TEXT NOT NULL CHECK (evento IN ('conectado', 'rechazado')),
  motivo TEXT NOT NULL,
  detalle TEXT,
  veces INTEGER NOT NULL DEFAULT 1,
  origen TEXT NOT NULL CHECK (origen IN ('servidor', 'app', 'conductor', 'equipo')),
  plataforma TEXT,
  version TEXT,
  en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- «¿Se conectó entre tal y tal hora?» y «¿cuál fue su último rechazo antes de tal hora?».
CREATE INDEX IF NOT EXISTS conexion_intentos_conductor ON conexion_intentos(conductor_id, en);
-- La lista de 72 horas del superadmin y del Gerente de Zona.
CREATE INDEX IF NOT EXISTS conexion_intentos_en ON conexion_intentos(en);

-- C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia): «Tu primera carrera va por Divoox».
-- Divoox NO pone dinero: la primera carrera de un cliente nuevo la invita un conductor apuntado (hasta
-- monto_max). La zona nace APAGADA (sin fila no existe). Ver apps/servidor/src/fundador.ts.
-- Sin llaves foráneas a propósito: no frenan el borrado de una cuenta ni de una zona de pruebas, y
-- cada clave hacia `usuarios` le cuesta lecturas a cada borrado (C-LECTURAS-VUELTA-RUTAS).
CREATE TABLE IF NOT EXISTS fundador_zonas (
  zona_id TEXT PRIMARY KEY,
  activa INTEGER NOT NULL DEFAULT 0 CHECK (activa IN (0, 1)),
  -- La primera vez que se encendió: desde aquí cuentan los clientes nuevos.
  encendida_en TEXT,
  -- Techo de premios Bronce: los primeros que completan sus carreras (los nombrados a mano van aparte).
  -- Desde el 12 dic 2026 no es un cupo de entrada: todo conductor aprobado de la zona puede aceptar.
  tope_conductores INTEGER NOT NULL DEFAULT 100 CHECK (tope_conductores BETWEEN 1 AND 10000),
  -- Carreras invitadas por conductor en total: al completarlas sube a Bronce y deja de recibirlas.
  carreras_max INTEGER NOT NULL DEFAULT 20 CHECK (carreras_max BETWEEN 1 AND 500),
  monto_max INTEGER NOT NULL DEFAULT 200 CHECK (monto_max BETWEEN 1 AND 2000),
  tope_diario INTEGER NOT NULL DEFAULT 6 CHECK (tope_diario BETWEEN 1 AND 50),
  -- Hasta cuántos km de la recogida se busca un Conductor Fundador libre (ajustable en el panel).
  radio_km INTEGER NOT NULL DEFAULT 9 CHECK (radio_km BETWEEN 1 AND 50),
  puntos_carrera INTEGER NOT NULL DEFAULT 100,
  dias_sin_cobro INTEGER NOT NULL DEFAULT 15,
  -- Fecha tope de respaldo (UTC): al pasar, la promoción termina sola. Nace a 30 días del encendido.
  vence_en TEXT,
  -- Cuándo terminó (fecha tope o el último cupo completó sus carreras). Terminada no se reenciende.
  terminada_en TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_por TEXT
);
-- La invitación usada de cada cliente nuevo (una por cuenta y una por celular). Los clientes no tienen tope.
CREATE TABLE IF NOT EXISTS fundador_clientes (
  cliente_id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  huella_telefono TEXT NOT NULL UNIQUE,
  inscrito_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS fundador_clientes_zona ON fundador_clientes(zona_id);
-- La carrera invitada de cada viaje: apartada al pedir, terminada al cerrar, liberada si no se hizo.
CREATE TABLE IF NOT EXISTS fundador_viajes (
  -- Se aparta un paso antes de que nazca la operación (como el regalo): sin llave foránea.
  operacion_id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  cubre INTEGER NOT NULL CHECK (cubre > 0),
  -- El tope de la zona al pedir: al cerrar, cubre lo que cueste de verdad hasta este tope.
  maximo INTEGER NOT NULL DEFAULT 200,
  moneda TEXT NOT NULL DEFAULT 'USD',
  -- 1 si el viaje no se pudo comprobar como real: el cliente quedó cubierto, pero no da puntos.
  sin_puntos INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'apartado' CHECK (estado IN ('apartado', 'terminado', 'liberado')),
  tomado_en TEXT,
  conductor_id TEXT,
  motivo TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT
);
-- Una sola carrera invitada viva o hecha por cliente (la liberada no cuenta).
CREATE UNIQUE INDEX IF NOT EXISTS fundador_viajes_una_por_cliente ON fundador_viajes(cliente_id) WHERE estado <> 'liberado';
CREATE INDEX IF NOT EXISTS fundador_viajes_tomado ON fundador_viajes(tomado_en) WHERE estado <> 'liberado';
-- Las fichas del programa: nacen cuando el conductor ACEPTA con su chulito (`apuntado_en`) o al nombrar
-- Bronce a mano (sin `apuntado_en`: no recibe invitadas). Los sacados van en `fundador_salidas`.
CREATE TABLE IF NOT EXISTS fundador_conductores (
  conductor_id TEXT PRIMARY KEY,
  zona_id TEXT,
  apuntado_en TEXT,
  puntos INTEGER NOT NULL DEFAULT 0,
  carreras INTEGER NOT NULL DEFAULT 0,
  bronce_en TEXT,
  -- Los días sin cobro: una sola vez en la vida (si ya tiene fecha, nunca se vuelve a dar).
  sin_cobro_desde TEXT,
  sin_cobro_hasta TEXT,
  nombrado_por TEXT,
  nombrado_motivo TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Los puntos del programa, uno por carrera invitada terminada (no son dinero).
CREATE TABLE IF NOT EXISTS fundador_puntos (
  operacion_id TEXT PRIMARY KEY,
  conductor_id TEXT NOT NULL,
  puntos INTEGER NOT NULL CHECK (puntos >= 0),
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS fundador_puntos_conductor ON fundador_puntos(conductor_id);
-- C-PROMO-CONDUCTOR-FUNDADOR (12 dic 2026, Richard: «que quede abierto como conductores fundadores por
-- defecto todos»): todos los conductores aprobados en Moto o Carro participan solos. La salida existe
-- solo por administración: el conductor se lo pide a su Gerente de Zona y el equipo lo saca desde el
-- panel. Cada fila es un conductor sacado, con quién lo sacó, cuándo y por qué. Sacado, no recibe
-- invitadas. Volver a incluirlo borra su fila (queda en la auditoría).
CREATE TABLE IF NOT EXISTS fundador_salidas (
  conductor_id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  sacado_por TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  sacado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS fundador_salidas_zona ON fundador_salidas(zona_id);
-- La invitación a los conductores (12 dic 2026, Richard: «tiene que salir un banner y decir lo que hay y
-- si acepta o no»). Abierta, los conductores aprobados de la zona ven la promoción en Driver y deciden;
-- los CLIENTES no reciben nada hasta que el dueño la enciende (`fundador_zonas.encendida_en`).
CREATE TABLE IF NOT EXISTS fundador_convocatorias (
  zona_id TEXT PRIMARY KEY,
  abierta_por TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  abierta_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Qué hizo cada conductor con la invitación: avisado al celular, la vio y qué respondió. Aceptar es
-- además la ficha con `apuntado_en` en `fundador_conductores`. Una fila por conductor.
CREATE TABLE IF NOT EXISTS fundador_respuestas (
  conductor_id TEXT PRIMARY KEY,
  zona_id TEXT NOT NULL,
  avisado_en TEXT,
  visto_en TEXT,
  respuesta TEXT CHECK (respuesta IN ('acepta', 'ahora_no')),
  respondido_en TEXT
);
CREATE INDEX IF NOT EXISTS fundador_respuestas_zona ON fundador_respuestas(zona_id);

-- C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia: «que nazca cerrado y que con el toggle yo pueda
-- poner qué ve y qué no ve cualquier gerente»): los permisos de vista por persona de la gerencia. El
-- catálogo vive en código (packages/compartido/src/permisosGerente.ts). SIN fila = cerrado: todo permiso
-- nace cerrado para todos. `sujeto_tipo` 'gerente' = el panel de un Gerente de Zona (agentes.id);
-- 'operaciones' = un gerente de operaciones (gerentes_operaciones.id). `alcance` 'zonas' = solo sus
-- ciudades; 'pais' = todo su país (la gerencia nacional). Solo la escribe el superadministrador, y cada
-- cambio va además a auditoria_admin. La verificación de conductores (C-PALANCA-KYC) NO vive aquí:
-- sigue en sus columnas puede_kyc, sin cambios.
CREATE TABLE IF NOT EXISTS permisos_gerente (
  sujeto_tipo TEXT NOT NULL CHECK (sujeto_tipo IN ('gerente', 'operaciones')),
  sujeto_id TEXT NOT NULL,
  permiso TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 0 CHECK (activo IN (0, 1)),
  alcance TEXT NOT NULL DEFAULT 'zonas' CHECK (alcance IN ('zonas', 'pais')),
  cambiado_por TEXT NOT NULL,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (sujeto_tipo, sujeto_id, permiso)
);

-- C-AVISOS-GENERALES (13 dic 2026, Richard por Gerencia): los avisos generales a los conductores que
-- escribe y manda el equipo (o el Gerente de Zona para su ciudad). Un borrador no sale solo: alguien lo
-- revisa y lo manda (ahora o programado). Los de «tren» y «fabrica» nacen como borrador con su clave.
CREATE TABLE IF NOT EXISTS avisos_generales (
  id TEXT PRIMARY KEY,
  estado TEXT NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'programado', 'enviando', 'enviado', 'cancelado', 'descartado')),
  origen TEXT NOT NULL DEFAULT 'panel' CHECK (origen IN ('panel', 'gerente', 'tren')),
  clave_origen TEXT UNIQUE,
  titulo_es TEXT NOT NULL,
  cuerpo_es TEXT NOT NULL,
  titulo_en TEXT NOT NULL,
  cuerpo_en TEXT NOT NULL,
  imagen_url TEXT NOT NULL DEFAULT '',
  boton TEXT NOT NULL DEFAULT '',
  urgente INTEGER NOT NULL DEFAULT 0,
  pais TEXT NOT NULL DEFAULT '',
  zona_id TEXT NOT NULL DEFAULT '',
  version_op TEXT NOT NULL DEFAULT '' CHECK (version_op IN ('', 'menor', 'desde')),
  version TEXT NOT NULL DEFAULT '',
  programado_para TEXT,
  zona_horaria TEXT NOT NULL DEFAULT '',
  destinatarios INTEGER NOT NULL DEFAULT 0,
  creado_por TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  enviado_por TEXT NOT NULL DEFAULT '',
  enviado_en TEXT,
  terminado_en TEXT
);
CREATE INDEX IF NOT EXISTS idx_avisos_generales_estado ON avisos_generales (estado, programado_para);

-- Una fila por conductor y aviso: si le salió al celular, si quedó solo en su bandeja (tope del día o
-- sin celular), los reintentos y cuándo lo abrió. Su bandeja «Avisos» de Driver sale de aquí.
CREATE TABLE IF NOT EXISTS avisos_generales_destinos (
  aviso_id TEXT NOT NULL,
  usuario_id TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'enviado', 'fallido', 'tope', 'sin_telefono')),
  intentos INTEGER NOT NULL DEFAULT 0,
  proximo_intento TEXT,
  error TEXT NOT NULL DEFAULT '',
  enviado_en TEXT,
  abierto_en TEXT,
  PRIMARY KEY (aviso_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS idx_avisos_generales_destinos_pendientes
  ON avisos_generales_destinos (estado, proximo_intento) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS idx_avisos_generales_destinos_usuario
  ON avisos_generales_destinos (usuario_id, enviado_en);

-- C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia): la página pública de estado
-- (https://divoox.com/status y /es/estado). Los incidentes y mantenimientos que escribe el equipo desde
-- «Estado público», los que abre una publicación de la plataforma y los que abre el reloj ante una
-- ráfaga de errores. Todo su texto es público (español e inglés); nada interno.
CREATE TABLE IF NOT EXISTS estado_incidentes (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'incidente' CHECK (tipo IN ('incidente', 'mantenimiento')),
  origen TEXT NOT NULL DEFAULT 'equipo' CHECK (origen IN ('equipo', 'automatico', 'publicacion')),
  clave TEXT UNIQUE,
  titulo_es TEXT NOT NULL,
  titulo_en TEXT NOT NULL,
  componentes TEXT NOT NULL DEFAULT '[]',
  gravedad TEXT NOT NULL DEFAULT 'menor' CHECK (gravedad IN ('menor', 'mayor', 'critica')),
  estado TEXT NOT NULL DEFAULT 'investigando'
    CHECK (estado IN ('investigando', 'identificado', 'vigilando', 'resuelto', 'programado', 'en_curso', 'completado')),
  inicio TEXT NOT NULL,
  fin TEXT,
  fin_previsto TEXT,
  creado_por TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_estado_incidentes_inicio ON estado_incidentes (inicio);
CREATE INDEX IF NOT EXISTS idx_estado_incidentes_estado ON estado_incidentes (estado);

-- Cada actualización publicada («qué estamos haciendo ahora»), con su hora.
CREATE TABLE IF NOT EXISTS estado_actualizaciones (
  id TEXT PRIMARY KEY,
  incidente_id TEXT NOT NULL,
  estado TEXT NOT NULL,
  texto_es TEXT NOT NULL,
  texto_en TEXT NOT NULL,
  creado_por TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_estado_actualizaciones_incidente
  ON estado_actualizaciones (incidente_id, creado_en);

-- C-ESTADO-MEDIDO (16 dic 2026, Richard: «el estado se mide, no se declara»): una fila por día con los
-- minutos medidos, degradados y caídos de cada servicio y la última medición (JSON). La vuelta del
-- reloj la reescribe una vez por minuto (UNA escritura); la página pública solo la lee (90 filas).
CREATE TABLE IF NOT EXISTS estado_dias (
  fecha TEXT PRIMARY KEY,
  datos TEXT NOT NULL DEFAULT '{}',
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-MEDIDOR-BASES (16 dic 2026, fase cero F0-4): lo que pesa cada base, medido cada minuto por el reloj.
-- Una fila por base y por hora con lo más alto que se vio en esa hora: conductores en línea, viajes y
-- pedidos de la última hora, tamaño y rechazos; las cuentas, contadas una vez por hora (NULL hasta que
-- se cuentan). Escribe solo cuando una cifra sube; vive en la base central, para que una base llena no
-- tenga que guardar su propia medición. Se guardan 90 días.
CREATE TABLE IF NOT EXISTS medidor_bases (
  base TEXT NOT NULL,
  hora TEXT NOT NULL,
  conductores INTEGER NOT NULL DEFAULT 0,
  viajes_hora INTEGER NOT NULL DEFAULT 0,
  cuentas INTEGER,
  tamano_mb INTEGER NOT NULL DEFAULT 0,
  rechazos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hora, base)
);

-- =====================================================================================
-- C-AMBULANCIA (17 dic 2026, orden de Richard por Gerencia). Directorio de ambulancias privadas: la ficha
-- del dueño (celular, zona donde trabaja, si está disponible) y las solicitudes de ubicación que mandan
-- los clientes. El precio lo acuerdan por teléfono: aquí no hay tarifas ni cobros.
-- =====================================================================================
CREATE TABLE IF NOT EXISTS ambulancias (
  vehiculo_id TEXT PRIMARY KEY REFERENCES vehiculos(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT REFERENCES zonas(id),
  telefono TEXT NOT NULL DEFAULT '',
  nota TEXT NOT NULL DEFAULT '',
  disponible INTEGER NOT NULL DEFAULT 1 CHECK (disponible IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ambulancias_zona ON ambulancias(zona_id, disponible);
CREATE INDEX IF NOT EXISTS ambulancias_conductor ON ambulancias(conductor_id);

CREATE TABLE IF NOT EXISTS ambulancia_solicitudes (
  id TEXT PRIMARY KEY,
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  telefono TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  direccion TEXT NOT NULL DEFAULT '',
  nota TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ambulancia_solicitudes_cliente ON ambulancia_solicitudes(cliente_id, creado_en);
CREATE INDEX IF NOT EXISTS ambulancia_solicitudes_dueno ON ambulancia_solicitudes(conductor_id, creado_en);
CREATE INDEX IF NOT EXISTS ambulancia_solicitudes_zona ON ambulancia_solicitudes(zona_id, creado_en);

-- C-FLEX-ALTA-POR-EQUIPO: el equipo de Divoox crea la empresa de un tercero y le manda al dueño una
-- invitación por correo; el enlace (token de 32 bytes, solo su huella aquí, 7 días, un solo uso) le pone
-- su clave y lo deja de dueño. También sirve para pasar la propiedad a otra persona (motivo 'traspaso').
-- Tabla aparte porque `empresa_invitaciones.rol` no admite 'dueno' y su CHECK no se cambia en producción.
CREATE TABLE IF NOT EXISTS empresa_invitaciones_dueno (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  correo TEXT NOT NULL COLLATE NOCASE,
  nombre TEXT NOT NULL DEFAULT '',
  motivo TEXT NOT NULL DEFAULT 'alta' CHECK (motivo IN ('alta', 'traspaso')),
  idioma TEXT NOT NULL DEFAULT 'es',
  token_hash TEXT NOT NULL UNIQUE,
  expira_en TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptada', 'revocada')),
  emisor_id TEXT NOT NULL REFERENCES usuarios(id),
  aceptada_por TEXT REFERENCES usuarios(id),
  aceptada_en TEXT,
  revocada_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS empresa_invitaciones_dueno_empresa ON empresa_invitaciones_dueno(empresa_id, estado);

-- C-FLEX-MANIFIESTO: la lista de carga (pre-alerta) de un embarque. 'origen' = lo que la empresa manda
-- desde afuera (China) a un centro; 'troncal' = el traslado de un centro a otro (C-FLEX-TRONCAL). Cada
-- paquete va en UN manifiesto abierto o en camino a la vez; al recibirlo en el destino queda su hora.
CREATE TABLE IF NOT EXISTS flex_manifiestos (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  tipo TEXT NOT NULL DEFAULT 'origen' CHECK (tipo IN ('origen', 'troncal')),
  centro_origen_id TEXT REFERENCES empresa_centros(id),
  centro_destino_id TEXT NOT NULL REFERENCES empresa_centros(id),
  nombre TEXT NOT NULL,
  referencia_carga TEXT NOT NULL DEFAULT '',
  transportista TEXT NOT NULL DEFAULT '',
  bultos INTEGER NOT NULL DEFAULT 0 CHECK (bultos >= 0),
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'en_camino', 'recibido')),
  enviado_en TEXT,
  recibido_en TEXT,
  creado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS flex_manifiestos_empresa ON flex_manifiestos(empresa_id, estado, creado_en);
CREATE TABLE IF NOT EXISTS flex_manifiesto_paquetes (
  manifiesto_id TEXT NOT NULL REFERENCES flex_manifiestos(id),
  paquete_id TEXT NOT NULL REFERENCES paquetes(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  bulto TEXT NOT NULL DEFAULT '',
  recibido_en TEXT,
  recibido_por TEXT,
  agregado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (manifiesto_id, paquete_id)
);
CREATE INDEX IF NOT EXISTS flex_manifiesto_paquetes_paquete ON flex_manifiesto_paquetes(paquete_id);
-- Lo que se escaneó al recibir y no venía en el manifiesto (sobrante): se anota para cuadrar con el agente.
CREATE TABLE IF NOT EXISTS flex_manifiesto_sobrantes (
  manifiesto_id TEXT NOT NULL REFERENCES flex_manifiestos(id),
  codigo TEXT NOT NULL,
  paquete_id TEXT,
  escaneado_en TEXT NOT NULL DEFAULT (datetime('now')),
  escaneado_por TEXT,
  PRIMARY KEY (manifiesto_id, codigo)
);

-- C-FLEX-BLOQUES-ABIERTOS: una ruta en borrador publicada como bloque abierto (como Amazon Flex). Los
-- conductores de moto cerca del centro la ven en Driver; el primero que la toma se la queda (la toma es
-- un UPDATE condicional sobre `estado = 'abierto'`) y la ruta pasa a «aceptada» con él.
CREATE TABLE IF NOT EXISTS flex_bloques_abiertos (
  ruta_id TEXT PRIMARY KEY REFERENCES rutas_flex(id),
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  centro_id TEXT NOT NULL REFERENCES empresa_centros(id),
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'tomado', 'retirado')),
  publicado_por TEXT REFERENCES usuarios(id),
  publicado_en TEXT NOT NULL DEFAULT (datetime('now')),
  conductor_id TEXT REFERENCES usuarios(id),
  tomado_en TEXT,
  clave TEXT
);
CREATE INDEX IF NOT EXISTS flex_bloques_abiertos_estado ON flex_bloques_abiertos(estado, centro_id);


-- C-BONO-UNA-VEZ (2 dic 2026, Richard: «esto no debería pasar con nadie»): el «Regalo de arranque» que el
-- equipo dio a mano antes de esta regla pasa a contar como EL bono de bienvenida del conductor, para que
-- ningún camino (el de su ciudad ni el de todas las cuentas) le dé un segundo. Solo a quien todavía no tiene
-- bono; «OR IGNORE» salta a quien ya lo tiene (la regla de la base: uno por conductor). No mueve dinero.
UPDATE OR IGNORE cargas_saldo_conductor SET tipo = 'regalo_nuevo'
  WHERE tipo = 'manual' AND motivo IN ('Regalo de arranque', 'Starter gift')
    AND NOT EXISTS (SELECT 1 FROM cargas_saldo_conductor c2
                     WHERE c2.conductor_id = cargas_saldo_conductor.conductor_id AND c2.tipo = 'regalo_nuevo');

-- ═══════════════ DIVOOX FLEX · DE CHINA A TODOS LOS ESTADOS (21 dic 2026, importadora de China) ═══════════════
-- C-EQUIPO-GERENTE-DIRECTO (30 nov 2026, orden de Richard por Gerencia): con el modelo de un solo
-- Gerente de Zona, el equipo que nació como «línea» es el equipo del Gerente y se entra directo. Las
-- solicitudes que hubieran quedado pendientes en esos equipos pasan a miembros. Corre en cada
-- publicación y no toca nada la segunda vez. Contado en producción, solo lectura, antes de publicar:
-- 2 equipos de Gerente de Zona (los dos de Venezuela) y 0 solicitudes pendientes.
INSERT OR IGNORE INTO miembros_equipo (usuario_id, equipo_id)
  SELECT p.usuario_id, p.equipo_id FROM pedidos_linea p
  JOIN lineas l ON l.equipo_id = p.equipo_id
  JOIN equipos e ON e.id = p.equipo_id AND e.activo = 1
  WHERE p.estado = 'pendiente' AND p.usuario_id <> e.lider_id;
UPDATE pedidos_linea SET estado = 'aceptada', resuelto_en = datetime('now')
  WHERE estado = 'pendiente'
    AND EXISTS (SELECT 1 FROM lineas l WHERE l.equipo_id = pedidos_linea.equipo_id)
    AND EXISTS (
      SELECT 1 FROM miembros_equipo m
      WHERE m.usuario_id = pedidos_linea.usuario_id AND m.equipo_id = pedidos_linea.equipo_id
    );
-- FIN C-EQUIPO-GERENTE-DIRECTO

-- Una fila por zona. La misma orden nacional comparte id. Intervalo UTC [inicio, fin).
CREATE TABLE IF NOT EXISTS tarifas_especiales (
 id TEXT NOT NULL,
  zona TEXT NOT NULL,
  pais TEXT NOT NULL,
  nacional INTEGER NOT NULL,
 porcentaje INTEGER NOT NULL CHECK(porcentaje BETWEEN 1 AND 100),
 inicio INTEGER NOT NULL,
  fin INTEGER NOT NULL CHECK(fin > inicio),
 autor TEXT NOT NULL,
  creada INTEGER NOT NULL,
  cancelada INTEGER,
  cancelo TEXT,
 PRIMARY KEY(id,zona)
);
CREATE INDEX IF NOT EXISTS especiales_vigentes ON tarifas_especiales(zona,fin) WHERE cancelada IS NULL;

-- Seguimiento manual por incidente. No modifica los avisos automáticos ni los viajes.
CREATE TABLE IF NOT EXISTS contactos_seguimiento_zona (
  incidente_id TEXT PRIMARY KEY REFERENCES cuentas_trabadas(id) ON DELETE CASCADE,
  zona_id TEXT NOT NULL,
  agente_id TEXT NOT NULL,
  operador_id TEXT,
  contactado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS cuentas_trabadas_seguimiento_zona ON cuentas_trabadas(zona_id,resuelta_en);

-- C-SEGUNDA-REVISION. La respuesta y el destino se vacían al tomar el envío.
CREATE TABLE IF NOT EXISTS revision_gerencia (
  caso TEXT NOT NULL,
  pregunta_id TEXT NOT NULL,
  ultimo TEXT NOT NULL,
  persona TEXT NOT NULL,
  cuenta TEXT NOT NULL,
  destino TEXT NOT NULL,
  datos INTEGER NOT NULL,
  respuesta TEXT NOT NULL,
  codigo TEXT NOT NULL,
  evidencia TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(caso,pregunta_id),
  UNIQUE(pregunta_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS revision_gerencia_estado ON revision_gerencia(estado,creado_en);
-- C-RECIBO-VIAJE (rama fase-recibo-viaje-25dic, 25 dic 2026, pedido de los clientes) — todos los
-- países. El «Recibo de viaje» que se entrega al pasajero (no es factura fiscal). Tres tablas nuevas:
-- la preferencia del pasajero (por dónde lo quiere, o que no lo quiere), el enlace público del recibo
-- de un viaje (un código largo y secreto por viaje: el QR del conductor y el botón del correo) y lo
-- que ya se envió (un envío por viaje y canal: nunca dos correos del mismo recibo).
-- El canal va sin CHECK: WhatsApp se suma después sin rehacer la tabla; lo valida el servidor.
-- Sin claves foráneas (no suman lecturas al borrar una cuenta): se borran con la cuenta (borrarCuenta.ts).
CREATE TABLE IF NOT EXISTS recibos_preferencia (
  usuario_id TEXT PRIMARY KEY,
  canal TEXT NOT NULL,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS recibos_enlaces (
  operacion_id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS recibos_envios (
  operacion_id TEXT NOT NULL,
  canal TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'enviado',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- WhatsApp: cuántas veces se intentó (tres como mucho) y el mensaje de Meta del intento vigente.
  intentos INTEGER NOT NULL DEFAULT 0,
  referencia TEXT,
  PRIMARY KEY (operacion_id, canal)
);
-- Paso 2 (WhatsApp): el tope diario cuenta los envíos del día sin recorrer la tabla entera.
CREATE INDEX IF NOT EXISTS recibos_envios_dia ON recibos_envios(canal, creado_en);

-- C-CASOS-SOPORTE (25 dic 2026, Richard: «ya no aguanto más estar perdiendo el hilo de un tema») — todos
-- los países. Casos de soporte que piden las gerencias (Gerente de Zona, Gerente de Operaciones y
-- Fleet Partner). Diseño: docs/CASOS-DE-SOPORTE-GERENCIAS.md.
-- El prefijo de tres letras de cada ciudad: único, y una vez dado no cambia.
CREATE TABLE IF NOT EXISTS soporte_ciudades (
  zona_id TEXT PRIMARY KEY,
  prefijo TEXT NOT NULL UNIQUE CHECK (length(prefijo) = 3),
  -- El último número dado en la ciudad. Solo sube: un código nunca se repite ni se reutiliza.
  n INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
-- El código de la persona que pide soporte («VAL-1»). `ref_id` es su cargo: gerentes_zona.id,
-- gerentes_operaciones.id o socios_flota.id.
CREATE TABLE IF NOT EXISTS soporte_personas (
  id TEXT PRIMARY KEY,
  cargo TEXT NOT NULL CHECK (cargo IN ('gerente_zona', 'gerente_operaciones', 'fleet_partner')),
  ref_id TEXT NOT NULL,
  zona_id TEXT NOT NULL,
  codigo TEXT NOT NULL UNIQUE,
  -- El correo al que van sus casos (sin valor = el de su cuenta).
  correo TEXT COLLATE NOCASE,
  idioma TEXT NOT NULL DEFAULT 'es' CHECK (idioma IN ('es', 'en')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (cargo, ref_id)
);
CREATE INDEX IF NOT EXISTS soporte_personas_zona ON soporte_personas(zona_id);
CREATE INDEX IF NOT EXISTS soporte_personas_correo ON soporte_personas(correo);
-- El caso. `numero` es el contador único de la empresa («C-214»).
CREATE TABLE IF NOT EXISTS casos_soporte (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  persona_id TEXT NOT NULL REFERENCES soporte_personas(id),
  zona_id TEXT NOT NULL,
  pais TEXT NOT NULL,
  afectado_tipo TEXT NOT NULL DEFAULT '' CHECK (afectado_tipo IN ('', 'conductor', 'cliente', 'comercio')),
  afectado_id TEXT,
  afectado_nombre TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL DEFAULT 'otro' CHECK (tipo IN ('recarga', 'retiro', 'verificacion', 'acceso', 'viaje', 'otro')),
  urgencia TEXT NOT NULL DEFAULT 'normal' CHECK (urgencia IN ('normal', 'alta')),
  lleva TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'recibido' CHECK (estado IN ('recibido', 'en_proceso', 'esperando_gerente', 'resuelto')),
  resumen TEXT NOT NULL,
  -- La clave opaca de la dirección de respuesta («support+s…»): una respuesta cae en su caso.
  hilo TEXT NOT NULL UNIQUE,
  -- Si reabre uno cerrado hace más de siete días, el caso de origen.
  sigue_a TEXT,
  -- Lo aprendido al cerrar (sin datos de nadie): problema, causa y solución; y el grupo de
  -- lo aprendido donde se cuenta.
  problema TEXT NOT NULL DEFAULT '',
  causa TEXT NOT NULL DEFAULT '',
  solucion TEXT NOT NULL DEFAULT '',
  problema_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  movido_en TEXT NOT NULL DEFAULT (datetime('now')),
  cerrado_en TEXT,
  -- La última vez que la alarma de 24 horas avisó de este caso.
  alarma_en TEXT
);
CREATE INDEX IF NOT EXISTS casos_soporte_persona ON casos_soporte(persona_id, estado, movido_en);
CREATE INDEX IF NOT EXISTS casos_soporte_abiertos ON casos_soporte(estado, movido_en);
CREATE INDEX IF NOT EXISTS casos_soporte_zona ON casos_soporte(zona_id, estado, movido_en);
CREATE INDEX IF NOT EXISTS casos_soporte_afectado ON casos_soporte(afectado_id);
CREATE INDEX IF NOT EXISTS casos_soporte_tipo ON casos_soporte(tipo, estado);
-- La capa PÚBLICA de la bitácora: lo que ve quien pidió el caso, en palabras sencillas.
CREATE TABLE IF NOT EXISTS casos_soporte_publico (
  id TEXT PRIMARY KEY,
  caso_id TEXT NOT NULL REFERENCES casos_soporte(id),
  -- 'equipo' (una nota nuestra), 'gerente' (lo que escribió quien pidió) o 'camila'.
  autor TEXT NOT NULL CHECK (autor IN ('equipo', 'gerente', 'camila')),
  estado TEXT NOT NULL DEFAULT '',
  entendimos TEXT NOT NULL DEFAULT '',
  hicimos TEXT NOT NULL DEFAULT '',
  falta TEXT NOT NULL DEFAULT '',
  te_toca TEXT NOT NULL DEFAULT '',
  -- El texto libre de un mensaje (de quien pidió o de Camila).
  texto TEXT NOT NULL DEFAULT '',
  -- El correo de este paso: 'enviado', 'aplazado', 'fallido', 'sin_correo' o '' (no llevaba).
  correo TEXT NOT NULL DEFAULT '',
  message_id TEXT,
  -- Si quien escribió NO es la persona del caso (otra dirección, o un correo sin autenticar): desde
  -- dónde escribió. Vacío = la persona del caso. Va en su columna para que el texto no la pueda tapar.
  desde_otra TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS casos_soporte_publico_caso ON casos_soporte_publico(caso_id, creado_en);
CREATE UNIQUE INDEX IF NOT EXISTS casos_soporte_publico_mensaje ON casos_soporte_publico(message_id) WHERE message_id IS NOT NULL;
-- La capa INTERNA: la nota técnica del equipo. Nunca sale del equipo (C-CASOS-SOPORTE-DOS-CAPAS).
CREATE TABLE IF NOT EXISTS casos_soporte_interno (
  id TEXT PRIMARY KEY,
  caso_id TEXT NOT NULL REFERENCES casos_soporte(id),
  quien TEXT NOT NULL,
  texto TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS casos_soporte_interno_caso ON casos_soporte_interno(caso_id, creado_en);
-- Las capturas que manda la gerencia por correo dentro de su caso: se guardan con su nota y nunca son
-- públicas (C-CASOS-SOPORTE-CAPTURAS).
CREATE TABLE IF NOT EXISTS casos_soporte_adjuntos (
  id TEXT PRIMARY KEY,
  caso_id TEXT NOT NULL REFERENCES casos_soporte(id),
  nota_id TEXT NOT NULL,
  clave TEXT NOT NULL,
  tipo TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS casos_soporte_adjuntos_caso ON casos_soporte_adjuntos(caso_id, creado_en);
-- Lo aprendido de los casos cerrados: un grupo por problema y país. Sin datos de nadie. Usa el motor
-- de C-CAMILA-PROBLEMAS (frases, puntaje y umbral de tres), en tabla propia porque es solo para
-- gerencias y sí trata temas de dinero y de verificación.
CREATE TABLE IF NOT EXISTS casos_soporte_soluciones (
  id TEXT PRIMARY KEY,
  tema TEXT NOT NULL,
  pais TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'otro',
  frases TEXT NOT NULL DEFAULT '',
  problema TEXT NOT NULL,
  causa TEXT NOT NULL,
  solucion TEXT NOT NULL,
  -- El último correo de cierre que funcionó (capa pública, ya sin datos de nadie).
  correo TEXT NOT NULL DEFAULT '',
  veces INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'aprobada' CHECK (estado IN ('aprobada', 'apagada')),
  usos INTEGER NOT NULL DEFAULT 0,
  -- Cuándo subió a la fila para arreglarlo de raíz (a la tercera vez) y cuándo se dio por arreglado.
  subio_en TEXT,
  arreglado_en TEXT,
  corregido_por TEXT,
  primera_vez TEXT NOT NULL DEFAULT (datetime('now')),
  ultima_vez TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tema, pais)
);
CREATE INDEX IF NOT EXISTS casos_soporte_soluciones_vivas ON casos_soporte_soluciones(estado, pais);
-- C-CASOS-SOPORTE-BORRADOR (30 dic 2026): la respuesta que la IA deja preparada para un mensaje de la
-- gerencia. Nunca sale sola: la aprueba, la corrige o la descarta el equipo. Una por mensaje.
CREATE TABLE IF NOT EXISTS casos_soporte_borradores (
  id TEXT PRIMARY KEY,
  caso_id TEXT NOT NULL REFERENCES casos_soporte(id),
  -- La nota de la gerencia que contesta ('' = la apertura del caso).
  nota_id TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL CHECK (estado IN ('listo', 'usado', 'corregido', 'descartado', 'fallo')),
  intentos INTEGER NOT NULL DEFAULT 0,
  entendimos TEXT NOT NULL DEFAULT '',
  hicimos TEXT NOT NULL DEFAULT '',
  falta TEXT NOT NULL DEFAULT '',
  te_toca TEXT NOT NULL DEFAULT '',
  -- Solo para el equipo: la causa probable y lo que hay que comprobar antes de enviar.
  analisis TEXT NOT NULL DEFAULT '',
  avisos TEXT NOT NULL DEFAULT '',
  -- Lo que el equipo mandó en su lugar: con eso aprende.
  final TEXT NOT NULL DEFAULT '',
  quien TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT,
  UNIQUE (caso_id, nota_id)
);
CREATE INDEX IF NOT EXISTS casos_soporte_borradores_estado ON casos_soporte_borradores(estado, resuelto_en);
-- El gasto de IA de esos borradores por día, aparte del de Camila y con su tope fijo en código.
CREATE TABLE IF NOT EXISTS casos_soporte_gasto (
  dia TEXT PRIMARY KEY,
  microdolares INTEGER NOT NULL DEFAULT 0,
  llamadas INTEGER NOT NULL DEFAULT 0
);
-- C-CAMILA-AUDITOR (26 dic 2026) — todos los países. El auditor que mide si lo que se le contestó a una
-- persona sirvió (docs/CAMILA-AUDITOR.md). Solo escribe `apps/servidor/src/auditor/`; Camila no puede.
-- Un asunto por fila, con su estado de hoy. La evidencia es clase de señal, tabla y hora: nunca el
-- texto de la persona, su nombre ni su contacto. Se borra con la cuenta.
CREATE TABLE IF NOT EXISTS auditor_asuntos (
  -- El id del primer mensaje de la persona en ese asunto (camila_mensajes).
  id TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL,
  canal TEXT NOT NULL,
  tema TEXT NOT NULL,
  temas TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('resuelto_confirmado', 'resuelto_persona', 'parcial', 'pendiente', 'sin_evidencia', 'reabierto', 'fallido')),
  razon TEXT NOT NULL,
  evidencia TEXT NOT NULL DEFAULT '[]',
  comprobable INTEGER NOT NULL DEFAULT 0,
  contesto TEXT NOT NULL,
  inicio_en TEXT NOT NULL,
  fin_en TEXT NOT NULL,
  respuesta_en TEXT,
  -- Hasta qué mensaje de la persona se leyó en este asunto.
  ultimo_id TEXT NOT NULL,
  ultimo_en TEXT NOT NULL,
  -- Hasta cuándo se sigue mirando. Vacío = cerrado: ya no se recalcula.
  revisar_hasta TEXT,
  reglas INTEGER NOT NULL,
  cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
  -- Cuándo pasó de un estado a otro. Vacía = sigue en el primero (también en COLUMNAS, con su índice).
  estado_en TEXT
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS auditor_asuntos_persona ON auditor_asuntos(persona_id, inicio_en);
CREATE INDEX IF NOT EXISTS auditor_asuntos_inicio ON auditor_asuntos(inicio_en, estado);
CREATE INDEX IF NOT EXISTS auditor_asuntos_vivos ON auditor_asuntos(revisar_hasta) WHERE revisar_hasta IS NOT NULL;
-- Cada cambio de estado, de solo agregar: el disparador `auditor_historial_solo_agregar`
-- (esquemaRastro.ts) impide cambiar una fila. Solo se borran con la cuenta.
CREATE TABLE IF NOT EXISTS auditor_historial (
  asunto_id TEXT NOT NULL,
  en TEXT NOT NULL,
  antes TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL,
  razon TEXT NOT NULL,
  evidencia TEXT NOT NULL DEFAULT '[]',
  reglas INTEGER NOT NULL,
  PRIMARY KEY (asunto_id, en, estado)
) WITHOUT ROWID;
-- Hasta qué mensaje leyó el auditor (una sola fila). Sube solo cuando una vuelta terminó entera: si se
-- corta a la mitad, la siguiente vuelve a leer el mismo tramo.
CREATE TABLE IF NOT EXISTS auditor_avance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  ultimo_id TEXT NOT NULL,
  ultimo_en TEXT NOT NULL,
  -- En qué lugar de la tabla estaba. Si cambió, detrás pudo quedar algo sin leer (también en COLUMNAS).
  ultimo_r INTEGER,
  en TEXT NOT NULL,
  -- La primera vuelta en esta base: desde ahí hay historia de los papeles del conductor (también en COLUMNAS).
  primera_en TEXT
);


-- =====================================================================================
-- C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela, visible desde
-- cualquier país. Camiones como avisos clasificados: el aviso público de cada camión, la carga que el
-- cliente publica una vez, el precio con que contesta cada conductor, el chat previo al acuerdo, la
-- tarjeta de acuerdo (que al aceptarse es el contrato y lleva la franja de cinco pasos), los avisos
-- enviados (para sus topes) y la calificación de los dos. El pago es entre ellos: aquí no hay cobros.
-- Plano: docs/PLANO-CAMIONES-CLASIFICADOS.md.
-- =====================================================================================
INSERT OR IGNORE INTO servicios (id, tipo_operacion, nombre_es, nombre_en, descripcion_es, descripcion_en, icono, orden, estado, transporta_personas) VALUES
  ('camiones', 'enlace', 'Camiones', 'Trucks', 'Mira los camiones de tu ciudad, publica tu carga y acuerda el precio.', 'See the trucks in your city, post your load and agree on the price.', 'servicio-camiones', 56, 'proximamente', 0);
INSERT OR IGNORE INTO servicios_zona (servicio_id, zona_id, estado)
  SELECT 'camiones', z.id, 'proximamente' FROM zonas z;
INSERT OR IGNORE INTO servicio_vehiculos (servicio_id, vehiculo_tipo) VALUES ('camiones', 'carro');

-- Lo público de cada camión, que su conductor edita desde Driver. Sin fila, el camión igual se ve en
-- su ciudad con el dibujo y la capacidad de su tipo.
CREATE TABLE IF NOT EXISTS camiones_fichas (
  vehiculo_id TEXT PRIMARY KEY REFERENCES vehiculos(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  capacidad_kg INTEGER NOT NULL DEFAULT 0 CHECK (capacidad_kg BETWEEN 0 AND 60000),
  -- Metros cúbicos de carga, si el conductor los dijo (0 = no los dijo).
  volumen_m3 INTEGER NOT NULL DEFAULT 0 CHECK (volumen_m3 BETWEEN 0 AND 200),
  -- C-CAMIONES-GALERIA: las claves de sus fotos, en orden, en JSON (hasta diez). La primera es la portada.
  fotos TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(fotos)),
  nota TEXT NOT NULL DEFAULT '',
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS camiones_fichas_conductor ON camiones_fichas(conductor_id);

-- La carga publicada. `zona_id` es la ciudad de RECOGIDA (la que decide a quién se avisa y la
-- comisión). `camion_id` solo va cuando el cliente le avisó a un camión concreto.
CREATE TABLE IF NOT EXISTS camiones_cargas (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  que_lleva TEXT NOT NULL,
  recoger TEXT NOT NULL,
  recoger_lat REAL,
  recoger_lng REAL,
  entregar TEXT NOT NULL,
  entregar_lat REAL,
  entregar_lng REAL,
  -- Ciudad de entrega cuando Divoox la conoce. Sin llave foránea: un flete puede ir a otro estado,
  -- y esa ciudad puede vivir en otra base.
  zona_entrega_id TEXT,
  dia TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'contratada', 'cerrada')),
  camion_id TEXT REFERENCES vehiculos(id),
  avisados INTEGER NOT NULL DEFAULT 0,
  -- De esos avisados, cuántos no son de la ciudad de recogida (cercanos o de la ciudad de destino).
  avisados_fuera INTEGER NOT NULL DEFAULT 0,
  -- Peso aproximado en kilos, si el cliente lo dijo: solo la ven los camiones que pueden con ella.
  peso_kg INTEGER CHECK (peso_kg BETWEEN 1 AND 60000),
  -- C-CAMIONES-MUDANZA: quién carga y descarga, y en qué piso (0 = planta baja, 4 = cuatro o más).
  -- Opcionales: vacías, la carga sale igual.
  quien_carga TEXT CHECK (quien_carga IN ('cliente', 'conductor')),
  piso_recoger INTEGER CHECK (piso_recoger BETWEEN 0 AND 4),
  piso_entregar INTEGER CHECK (piso_entregar BETWEEN 0 AND 4),
  -- C-CAMIONES-PERMISOS: qué tipo de carga es y cómo va con su guía. Opcionales; no frenan nada.
  tipo_carga TEXT CHECK (tipo_carga IN ('mudanza', 'mercancia', 'plantas', 'animales', 'alimentos', 'otra')),
  guia TEXT CHECK (guia IN ('tengo', 'sacando', 'no_se')),
  -- C-CAMIONES-REFERENCIA: metros por carretera de recogida a entrega. Vacío = no se sabe y no se dice nada.
  ruta_m INTEGER CHECK (ruta_m > 0),
  -- Cuándo se le avisó al cliente que venció sin contratar, y cuándo se volvió a avisar a los camiones
  -- porque se canceló el flete: cada una, una sola vez.
  vencida_avisada_en TEXT,
  reavisada_en TEXT,
  -- La carga de la que salió esta con «Publicar otra vez».
  repetida_de TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS camiones_cargas_por_vencer ON camiones_cargas(dia) WHERE estado = 'abierta' AND vencida_avisada_en IS NULL;
CREATE INDEX IF NOT EXISTS camiones_cargas_repetida ON camiones_cargas(repetida_de) WHERE repetida_de IS NOT NULL;
CREATE INDEX IF NOT EXISTS camiones_cargas_cliente ON camiones_cargas(cliente_id, creado_en);
CREATE INDEX IF NOT EXISTS camiones_cargas_zona ON camiones_cargas(zona_id, estado, creado_en);
CREATE INDEX IF NOT EXISTS camiones_cargas_camion ON camiones_cargas(camion_id, estado);

-- El precio con que contesta cada conductor. Una fila por carga y conductor: la puede cambiar o retirar.
CREATE TABLE IF NOT EXISTS camiones_respuestas (
  carga_id TEXT NOT NULL REFERENCES camiones_cargas(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  precio INTEGER NOT NULL CHECK (precio >= 0),
  moneda TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'enviada' CHECK (estado IN ('enviada', 'retirada', 'no_interesa')),
  -- Cuántas veces cambió su precio (tope en Configuración de Camiones).
  cambios INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (carga_id, conductor_id)
);
CREATE INDEX IF NOT EXISTS camiones_respuestas_conductor ON camiones_respuestas(conductor_id, estado);

-- El chat previo al acuerdo y durante el contrato: un hilo por carga y conductor.
CREATE TABLE IF NOT EXISTS camiones_mensajes (
  id TEXT PRIMARY KEY,
  carga_id TEXT NOT NULL REFERENCES camiones_cargas(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  de TEXT NOT NULL CHECK (de IN ('cliente', 'conductor')),
  texto TEXT NOT NULL,
  -- 1 = debajo de este mensaje va el aviso amarillo (alguien escribió un celular).
  aviso_celular INTEGER NOT NULL DEFAULT 0 CHECK (aviso_celular IN (0, 1)),
  leido_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS camiones_mensajes_hilo ON camiones_mensajes(carga_id, conductor_id, creado_en);
CREATE INDEX IF NOT EXISTS camiones_mensajes_cliente ON camiones_mensajes(cliente_id);

-- La tarjeta de acuerdo. Propuesta por el conductor; al aceptarla el cliente es el contrato: guarda
-- el precio acordado con su ruta y su carga (de aquí sale, con datos reales, el precio de referencia),
-- la comisión de Divoox y la hora de cada uno de los cinco pasos.
CREATE TABLE IF NOT EXISTS camiones_acuerdos (
  id TEXT PRIMARY KEY,
  carga_id TEXT NOT NULL REFERENCES camiones_cargas(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  zona_entrega_id TEXT,
  carroceria TEXT NOT NULL DEFAULT '',
  que_lleva TEXT NOT NULL,
  recoger TEXT NOT NULL,
  entregar TEXT NOT NULL,
  dia TEXT NOT NULL,
  precio INTEGER NOT NULL CHECK (precio > 0),
  moneda TEXT NOT NULL,
  pais TEXT NOT NULL,
  -- C-CAMIONES-CUANDO-PAGA: cuándo le paga el cliente al conductor. Los montos salen del precio (`partesDePago`).
  cuando_paga TEXT NOT NULL DEFAULT 'al_entregar' CHECK (cuando_paga IN ('al_cargar', 'mitad', 'al_entregar')),
  -- El pago al cargar: el cliente dijo que pagó, y el conductor confirmó que lo recibió.
  -- C-CAMIONES-PERMISOS: otro día propuesto con el flete ya contratado; vale cuando el otro lo acepta.
  dia_propuesto TEXT,
  dia_propuesto_por TEXT CHECK (dia_propuesto_por IN ('cliente', 'conductor')),
  pago_carga_avisado_en TEXT,
  pago_carga_en TEXT,
  -- Pagado al cargar y sin entregar pasado su día: ya se le avisó al equipo y a los dos (una vez).
  sin_entrega_avisado_en TEXT,
  estado TEXT NOT NULL DEFAULT 'propuesto' CHECK (estado IN
    ('propuesto', 'cambio_pedido', 'aceptado', 'cancelado', 'retirado')),
  -- Lo que pidió cambiar el cliente (su precio y una nota), si pidió un cambio.
  cambio_precio INTEGER,
  cambio_nota TEXT NOT NULL DEFAULT '',
  paso TEXT CHECK (paso IS NULL OR paso IN ('contratado', 'recogida', 'en_viaje', 'entregado', 'pagado')),
  aceptado_en TEXT,
  recogida_en TEXT,
  en_viaje_en TEXT,
  entregado_en TEXT,
  pago_avisado_en TEXT,
  pagado_en TEXT,
  foto_recogida TEXT NOT NULL DEFAULT '',
  -- C-CAMIONES-RESERVA-COMISION. La comisión: la prevista al proponer, la apartada desde que se acepta (la misma
  -- columna) y la cobrada al entregar (0 = el dinero todavía no se movió). «cobrada» = ya nadie la anula.
  comision_prevista INTEGER NOT NULL DEFAULT 0,
  comision_cobrada INTEGER NOT NULL DEFAULT 0,
  comision_estado TEXT NOT NULL DEFAULT 'sin_cobro' CHECK (comision_estado IN ('sin_cobro', 'cobrada')),
  -- El equipo resolvió no cobrar la comisión de este flete: queda en «sin_cobro» y lo apartado vuelve.
  comision_anulada_en TEXT,
  -- 1 = el cliente aceptó desde fuera de Venezuela (por su red): su aviso de pago dice que puede un familiar.
  cliente_fuera INTEGER NOT NULL DEFAULT 0 CHECK (cliente_fuera IN (0, 1)),
  cancelado_por TEXT CHECK (cancelado_por IS NULL OR cancelado_por IN ('cliente', 'conductor', 'equipo')),
  cancelado_motivo TEXT NOT NULL DEFAULT '',
  cancelado_en TEXT,
  -- «¿Llegó tu camión?»: pasó el día y nadie marcó la recogida. Un aviso, una sola vez.
  atraso_avisado_en TEXT,
  -- «Mañana se cierra tu flete»: el aviso a los dos el día antes de que se cierre solo por no recogerse.
  cierre_avisado_en TEXT,
  -- El equipo lo está revisando: ni el cliente ni el conductor lo cancelan, ni se da por cerrado.
  en_disputa INTEGER NOT NULL DEFAULT 0 CHECK (en_disputa IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- C-CAMIONES-DOCUMENTOS: hasta cinco por flete, en PDF o foto; los ven solo el cliente y el conductor contratado.
CREATE TABLE IF NOT EXISTS camiones_documentos (
  id TEXT PRIMARY KEY,
  acuerdo_id TEXT NOT NULL REFERENCES camiones_acuerdos(id),
  -- La marca que le puso la app al elegirlo: si lo manda otra vez, es el mismo.
  subida TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  clave TEXT NOT NULL,
  -- Firma el enlace de cinco minutos que abre el visor del teléfono.
  secreto TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (acuerdo_id, subida)
);
-- C-CAMIONES-ROTC: el ROTC y los otros permisos del camión, opcionales. No dan ni quitan permiso para trabajar.
CREATE TABLE IF NOT EXISTS camiones_permisos (
  id TEXT PRIMARY KEY,
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  -- 'foto': una foto de su aviso (C-CAMIONES-GALERIA). El público solo la ve aprobada.
  tipo TEXT NOT NULL CHECK (tipo IN ('rotc', 'otro', 'foto')),
  archivo TEXT NOT NULL CHECK (archivo IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  clave TEXT NOT NULL,
  -- Lo que dice el documento, escrito por el conductor o por el equipo. Nunca se calcula.
  vence_en TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
  motivo TEXT NOT NULL DEFAULT '',
  revisado_por TEXT REFERENCES usuarios(id),
  revisado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS camiones_permisos_vehiculo ON camiones_permisos(vehiculo_id, tipo, estado);
CREATE INDEX IF NOT EXISTS camiones_permisos_conductor ON camiones_permisos(conductor_id);
CREATE INDEX IF NOT EXISTS camiones_permisos_revision ON camiones_permisos(creado_en) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS camiones_permisos_vence ON camiones_permisos(vence_en) WHERE tipo = 'rotc' AND estado = 'aprobado';
-- C-CAMIONES-LLAMADA: la llamada por la app entre el cliente y su conductor contratado. Sin números.
CREATE TABLE IF NOT EXISTS camiones_llamadas (
  id TEXT PRIMARY KEY,
  acuerdo_id TEXT NOT NULL REFERENCES camiones_acuerdos(id),
  de_usuario TEXT NOT NULL REFERENCES usuarios(id),
  estado TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS camiones_llamadas_acuerdo ON camiones_llamadas(acuerdo_id, creado_en);
CREATE INDEX IF NOT EXISTS camiones_acuerdos_sin_entregar ON camiones_acuerdos(dia) WHERE estado = 'aceptado' AND paso IN ('recogida', 'en_viaje') AND cuando_paga != 'al_entregar' AND sin_entrega_avisado_en IS NULL;
CREATE INDEX IF NOT EXISTS camiones_acuerdos_sin_recoger ON camiones_acuerdos(dia) WHERE estado = 'aceptado' AND paso = 'contratado';
CREATE INDEX IF NOT EXISTS camiones_acuerdos_cerrados_solos ON camiones_acuerdos(conductor_id) WHERE estado = 'cancelado' AND cancelado_por = 'equipo';
CREATE INDEX IF NOT EXISTS camiones_acuerdos_por_cobrar ON camiones_acuerdos(entregado_en) WHERE estado = 'aceptado' AND comision_prevista > 0 AND comision_cobrada = 0 AND comision_anulada_en IS NULL;
CREATE INDEX IF NOT EXISTS camiones_acuerdos_carga ON camiones_acuerdos(carga_id, estado);
CREATE INDEX IF NOT EXISTS camiones_acuerdos_cliente ON camiones_acuerdos(cliente_id, estado);
CREATE INDEX IF NOT EXISTS camiones_acuerdos_conductor ON camiones_acuerdos(conductor_id, estado);
CREATE INDEX IF NOT EXISTS camiones_acuerdos_ruta ON camiones_acuerdos(zona_id, zona_entrega_id, estado, aceptado_en);
-- Un solo acuerdo aceptado por carga: dos toques a la vez no contratan dos camiones.
CREATE UNIQUE INDEX IF NOT EXISTS camiones_acuerdos_uno_aceptado ON camiones_acuerdos(carga_id) WHERE estado = 'aceptado';

-- Cada aviso que salió por una carga (notificación de Driver o mensaje de texto), para los topes por
-- cliente, por camión y por ciudad en un día. La fila se aparta ANTES de enviar.
CREATE TABLE IF NOT EXISTS camiones_avisos (
  id TEXT PRIMARY KEY,
  carga_id TEXT NOT NULL REFERENCES camiones_cargas(id),
  cliente_id TEXT NOT NULL REFERENCES usuarios(id),
  conductor_id TEXT NOT NULL REFERENCES usuarios(id),
  zona_id TEXT NOT NULL REFERENCES zonas(id),
  canal TEXT NOT NULL CHECK (canal IN ('aviso', 'sms', 'correo')),
  -- ¿Estaba conectado cuando le llegó? NULL = no se anotó: no se afirma nada.
  conectado INTEGER CHECK (conectado IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (carga_id, conductor_id, canal)
);
CREATE INDEX IF NOT EXISTS camiones_avisos_conductor ON camiones_avisos(conductor_id, canal, creado_en);
CREATE INDEX IF NOT EXISTS camiones_avisos_cliente ON camiones_avisos(cliente_id, canal, creado_en);
CREATE INDEX IF NOT EXISTS camiones_avisos_zona ON camiones_avisos(zona_id, canal, creado_en);

-- La calificación de cada lado, una por acuerdo y autor. Se publica cuando califican los dos o a los
-- días de espera (a ciegas: nadie califica mirando lo que le pusieron).
CREATE TABLE IF NOT EXISTS camiones_calificaciones (
  acuerdo_id TEXT NOT NULL REFERENCES camiones_acuerdos(id),
  de TEXT NOT NULL CHECK (de IN ('cliente', 'conductor')),
  autor_id TEXT NOT NULL REFERENCES usuarios(id),
  para_id TEXT NOT NULL REFERENCES usuarios(id),
  estrellas INTEGER NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
  comentario TEXT NOT NULL DEFAULT '',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (acuerdo_id, de),
  CHECK (autor_id != para_id)
);
CREATE INDEX IF NOT EXISTS camiones_calificaciones_para ON camiones_calificaciones(para_id, de);
CREATE INDEX IF NOT EXISTS camiones_calificaciones_autor ON camiones_calificaciones(autor_id);

-- «Tengo un problema con este flete»: lo que contó cada uno y su ticket de soporte. No cambia el paso.
-- Uno abierto por persona y flete: dos toques no abren dos casos.
CREATE TABLE IF NOT EXISTS camiones_problemas (
  id TEXT PRIMARY KEY,
  acuerdo_id TEXT NOT NULL REFERENCES camiones_acuerdos(id),
  de TEXT NOT NULL CHECK (de IN ('cliente', 'conductor')),
  texto TEXT NOT NULL,
  ticket_id TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  resuelto_en TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS camiones_problemas_uno_abierto ON camiones_problemas(acuerdo_id, de) WHERE resuelto_en IS NULL;
