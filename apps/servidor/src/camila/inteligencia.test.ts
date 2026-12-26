import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { marcarSoloPersonas } from './atencionPersonas';
import { expect, it } from 'vitest';
import { asegurarEsquema } from '../esquema';
import { procesar, modoMotor, tablero } from './inteligencia';
import { mundo } from '../pruebas/ayuda';
import { observar, resolver, diagnostico, corte, priorizar, leerMotor } from './inteligencia';

const DEL_CHAT_DE_LA_APP = `'explicito-${VERSION_PERMISO_IA_CHAT}/app'`;

it('aprende de tres personas, confirma en otro canal y retira la guía si falla', async () => {
  const { DB } = mundo();
  const motor = leerMotor(null);
  const q = 'no me suena la alerta de carreras';
  for (const canal of ['app', 'web', 'whatsapp']) {
    observar(
      motor,
      canal,
      q,
      'Revisa https://divoox.com/es/docs/drivers/test-your-ring',
      'ya funciona',
      canal,
      true,
    );
  }
  expect(JSON.stringify(motor)).not.toContain(q);
  expect(await resolver(DB, 'no escucho las solicitudes', 'es', 'repartidor')).toBeNull();
  await DB.prepare("INSERT INTO config(clave,valor) VALUES('camila2',?)")
    .bind(
      JSON.stringify({
        ...motor,
        modo: 'activo',
        publicado: motor.datos,
        fecha: new Date().toISOString(),
      }),
    )
    .run();
  expect((await resolver(DB, 'no escucho las solicitudes', 'es', 'repartidor'))?.texto).toContain(
    'test-your-ring',
  );
  expect(
    await resolver(DB, 'no escucho las solicitudes, me cobraron doble', 'es', 'repartidor'),
  ).toBeNull();
  expect(await resolver(DB, 'no escucho las solicitudes', 'es', 'cliente')).toBeNull();
  observar(
    motor,
    'ticket',
    q,
    'https://divoox.com/es/docs/drivers/test-your-ring',
    'sigue igual',
    'otra',
    true,
  );
  expect(corte(motor.datos).activas).toBe(0);
});
it('separa ausencias, demanda y fallas reales', () => {
  expect(diagnostico('sin_conectarse', 'Estoy fuera de la ciudad')).toBe('ausencia');
  expect(diagnostico('sin_conectarse', 'No me llegan carreras')).toBe('demanda');
  expect(diagnostico('sin_conectarse', 'No puedo conectarme')).toBe('tecnico');
  expect(diagnostico('sin_conectarse', '')).toBe('inactividad');
});
it('recupera pendientes vencidos sin duplicar ni contestar un reclamo', async () => {
  const { DB } = mundo();
  await asegurarEsquema(DB);
  await DB.prepare(
    "INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,creado_en) VALUES('a','a','queja','','','saldo',datetime('now','-2 days'))",
  ).run();
  expect(await priorizar(DB)).toBe(1);
  expect(await priorizar(DB)).toBe(0);
  expect(
    await DB.prepare("SELECT prioridad,estado FROM tickets WHERE id='a'").first(),
  ).toMatchObject({ prioridad: 'urgente', estado: 'abierto' });
});
it('reconstruye desde conversaciones de tres canales sin aprender de sí misma, ni del silencio ni de información privada', async () => {
  const { DB } = mundo();
  await asegurarEsquema(DB);
  await DB.prepare("INSERT INTO verificacion_permiso_ia(conductor_id,acepto) VALUES('u6',0)").run();
  for (const [i, canal] of ['app', 'correo', 'whatsapp', 'web', 'app', 'web', 'app'].entries()) {
    // Un «no» guardado (la 5) no la saca; lo escrito en la app cuenta solo con el permiso de la app (la 6 no lo dio).
    await DB.prepare(
      `INSERT INTO camila_personas(id,usuario_id,permiso_ia,permiso_ia_version) VALUES(?,?,?,${DEL_CHAT_DE_LA_APP})`,
    )
      .bind(String(i), 'u' + i, i === 5 ? 0 : i === 6 ? null : 1)
      .run();
    for (const [j, texto] of [
      'no suena el timbre',
      'https://divoox.com/es/docs/drivers/test-your-ring',
      i === 4 ? 'gracias' : 'ya funciona',
    ].entries()) {
      await DB.prepare(
        'INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto) VALUES(?,?,?,?,?)',
      )
        .bind(
          i + '-' + j,
          String(i),
          canal,
          j === 1 ? (i === 3 ? 'camila' : 'equipo') : 'persona',
          texto,
        )
        .run();
    }
  }
  expect(await modoMotor(DB, 'activo')).toBe(false);
  await procesar(DB);
  const panel = await tablero(DB);
  expect(panel.datos.mensajes).toBe(18);
  expect(panel.datos.temas[0]).toMatchObject({ exitos: 4, personas: 3, apta: true });
  expect(await resolver(DB, 'no escucho la alerta', 'es', 'repartidor')).toBeNull();
  expect(panel.modo).toBe('piloto');
  expect(await modoMotor(DB, 'activo')).toBe(true);
  expect((await resolver(DB, 'why does it not ring', 'en', 'repartidor'))?.texto).toContain(
    'test-your-ring',
  );
  await modoMotor(DB, 'pausa');
  expect(await resolver(DB, 'no escucho la alerta', 'es', 'repartidor')).toBeNull();
});
it('extrae una solución de texto libre sin guardar la frase ni contar cortesías', () => {
  const m = leerMotor(null);
  for (const id of ['uno', 'dos', 'tres'])
    observar(
      m,
      'correo',
      'No escucho el timbre',
      'Entra a probar el sonido del timbre en Driver. Dato privado',
      'ya funciona',
      id,
      true,
    );
  expect(corte(m.datos).activas).toBe(1);
  expect(JSON.stringify(m)).not.toContain('privado');
});
it('asigna solo a administradores designados, sin pisar a quien ya lo tomó', async () => {
  const { DB } = mundo();
  await asegurarEsquema(DB);
  const { repartir } = await import('./inteligencia');
  await DB.prepare(
    "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash) VALUES('adm','soporte@example.invalid','Soporte','admin','-')",
  ).run();
  await DB.prepare(
    "INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,prioridad,creado_en) VALUES('a','a','queja','','','saldo','urgente',datetime('now','-2 days'))",
  ).run();
  expect(await repartir(DB, '')).toBe(0);
  expect(await repartir(DB, 'soporte@example.invalid')).toBe(1);
  expect(await repartir(DB, 'soporte@example.invalid')).toBe(0);
  expect(await DB.prepare('SELECT asignado_a FROM tickets').first()).toMatchObject({
    asignado_a: 'adm',
  });
});
it('el reenvío solo llega al correo de la sesión, no confirma solo y respeta la espera', async () => {
  const { usarTransporteCorreo } = await import('../correo');
  const { conPermisoIaDelChat } = await import('../pruebas/ayuda');
  const enviados: string[] = [];
  usarTransporteCorreo(
    async (_url, init) => {
      enviados.push(JSON.parse(String(init.body)).to[0].address);
      return new Response(JSON.stringify({ success: true, message_id: 'm' }));
    },
    { omitirDePrueba: false },
  );
  try {
    const m = mundo({ YAD_TOKEN: 'prueba' });
    await conPermisoIaDelChat(m.DB);
    const u = await m.cuenta('cliente');
    await m.DB.prepare(
      "UPDATE confirmaciones SET creada_en=datetime('now','-1 hour') WHERE usuario_id=?",
    )
      .bind(u.id)
      .run();
    await procesar(m.DB);
    enviados.length = 0;
    const enviar = () =>
      m.llamar(
        'POST',
        '/datos/camila/mensaje',
        { texto: 'Reenvíame el correo de confirmación', canal: 'app' },
        u.token,
        { 'x-idioma': 'es' },
      );
    const r = await enviar();
    expect(r.datos.respuesta).toContain('Envié');
    expect((await enviar()).datos.respuesta).toContain('Espera');
    const fila = await m.DB.prepare('SELECT correo,correo_confirmado_en FROM usuarios WHERE id=?')
      .bind(u.id)
      .first<{ correo: string; correo_confirmado_en: string | null }>();
    expect(enviados).toEqual([fila?.correo]);
    expect(fila?.correo_confirmado_en).toBeNull();
  } finally {
    usarTransporteCorreo(null);
  }
});
it('pasa de tickets al chat y produce propuestas bilingües sin copiar texto privado', async () => {
  const { conPermisoIaDelChat } = await import('../pruebas/ayuda');
  const m = mundo();
  await conPermisoIaDelChat(m.DB);
  for (let i = 0; i < 3; i++) {
    const u = await m.cuenta('repartidor');
    await m.DB.prepare(
      "INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,usuario_id) VALUES(?,?,'soporte','','','sonido',?)",
    )
      .bind(String(i), String(i), u.id)
      .run();
    for (const [j, t] of [
      'no escucho el timbre',
      'Prueba el sonido del timbre en Driver',
      'ya funciona',
    ].entries()) {
      await m.DB.prepare('INSERT INTO ticket_mensajes(id,ticket_id,autor,texto) VALUES(?,?,?,?)')
        .bind(i + '-' + j, String(i), j === 1 ? 'equipo' : 'persona', t)
        .run();
    }
  }
  await procesar(m.DB);
  expect((await tablero(m.DB)).datos.activas).toBe(1);
  await modoMotor(m.DB, 'activo');
  const nuevo = await m.cuenta('repartidor');
  const r = await m.llamar(
    'POST',
    '/datos/camila/mensaje',
    { texto: 'No me suena la alerta', canal: 'app' },
    nuevo.token,
    { 'x-idioma': 'es' },
  );
  expect(r.datos.respuesta).toContain('test-your-ring');
  expect(
    await m.DB.prepare(
      "SELECT COUNT(*) n FROM camila_mensajes WHERE herramienta LIKE 'aprendida:%'",
    ).first(),
  ).toMatchObject({ n: 1 });
});
it('no suma dos veces al reintentar ni publica cortes parciales', async () => {
  const { DB } = mundo();
  await asegurarEsquema(DB);
  await DB.prepare("INSERT INTO camila_personas(id) VALUES('x')").run();
  await DB.prepare(
    "WITH RECURSIVE serie(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM serie WHERE i<351) INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto) SELECT CAST(i AS TEXT),'x','web','persona','hola' FROM serie",
  ).run();
  await procesar(DB);
  expect((await tablero(DB)).procesando).toBe(350);
  expect((await tablero(DB)).datos.mensajes).toBe(0);
  await procesar(DB);
  await procesar(DB);
  expect((await tablero(DB)).datos.mensajes).toBe(351);
});
it('solicita el resultado en el mismo envío y no lo agrega a reclamos o al estar en pausa', async () => {
  const { conSeguimiento } = await import('./inteligencia');
  const { DB } = mundo();
  await asegurarEsquema(DB);
  await procesar(DB);
  const texto = 'Prueba el sonido del timbre en Driver.';
  expect(await conSeguimiento(DB, texto, false)).toContain('Sigue igual');
  expect(await conSeguimiento(DB, texto + ' Revisa el saldo.', false)).not.toContain('Sigue igual');
  await modoMotor(DB, 'pausa');
  expect(await conSeguimiento(DB, texto, false)).toBe(texto);
});

it('cuenta cinco primeras cargas distintas sin convertirlas en cierres ni guardar identidades', () => {
  const motor = leerMotor(null);
  const caso = (id: string, respuesta = '', usada = false) =>
    observar(
      motor,
      'app',
      '¿Cómo puedo ser conductor?',
      'https://divoox.com/es/docs/drivers/get-started',
      respuesta,
      id,
      false,
      usada,
      false,
      !usada,
    );
  // Aa y BB colisionan en la cubeta usada para el umbral. Ambas cuentas cuentan como avance.
  for (const id of [
    'Aa',
    'BB',
    'cuenta-tres',
    'cuenta-cuatro',
    'cuenta-cinco',
    'BB',
    'cuenta-cinco',
  ])
    caso(id);
  expect(motor.datos.confirmadas).toBe(0);
  expect(motor.datos.temas[0]?.exitos).toBe(0);
  caso('otra', 'Ya me funcionó', true);
  expect(motor.datos.confirmadas).toBe(1);
  expect(corte(motor.datos).temas[0]).toMatchObject({ avances: 5, personas: 3, apta: true });
  expect(JSON.stringify(motor)).not.toContain('cuenta-');
});

it('aprende el inicio por primeras licencias y utiliza la guía en otra conversación sin confundir avance con cierre', async () => {
  const { conPermisoIaDelChat } = await import('../pruebas/ayuda');
  const m = mundo();
  await conPermisoIaDelChat(m.DB);
  const db = m.DB;
  const ruta = 'drivers/get-started';
  for (let i = 0; i < 10; i++) {
    const u = await m.cuenta('repartidor');
    const id =
      (
        await db
          .prepare('SELECT id FROM camila_personas WHERE usuario_id=?')
          .bind(u.id)
          .first<{ id: string }>()
      )?.id ?? 'alta-' + i;
    await db
      .prepare(
        'INSERT INTO camila_personas(id,usuario_id,permiso_ia) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET permiso_ia=excluded.permiso_ia',
      )
      .bind(id, u.id, i === 5 ? 0 : 1)
      .run();
    for (const [j, t] of [
      '¿Cómo puedo ser conductor?',
      'https://divoox.com/es/docs/' + ruta,
    ].entries()) {
      await db
        .prepare(
          "INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto,creado_en) VALUES(?,?,'whatsapp',?,?,datetime('now',?))",
        )
        .bind(id + j, id, j ? 'camila' : 'persona', t, i === 9 ? '-50 hours' : '-1 hour')
        .run();
    }
    if (i === 0) {
      await db
        .prepare(
          "WITH RECURSIVE serie(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM serie WHERE i<350) INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto) SELECT 'relleno-'||i,?,'web','persona','hola' FROM serie",
        )
        .bind(id)
        .run();
      for (const [j, t] of [
        '¿Cómo puedo ser conductor?',
        'https://divoox.com/es/docs/' + ruta,
      ].entries())
        await db
          .prepare(
            "INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto,creado_en) VALUES(?,?,'app',?,?,datetime('now','-1 hour'))",
          )
          .bind('reintento-' + j, id, j ? 'camila' : 'persona', t)
          .run();
    }
    if (i !== 3)
      await db
        .prepare(
          "INSERT INTO conductor_documentos(id,conductor_id,tipo,clave,creado_en) VALUES(?,?,'licencia_moto','',datetime('now',?))",
        )
        .bind(id, u.id, i === 4 ? '-2 hours' : i === 6 ? '+3 days' : '-10 minutes')
        .run();
  }
  await procesar(db);
  await procesar(db);
  await procesar(db);
  expect((await tablero(db)).datos.temas).toMatchObject([
    { tema: 'inicio_conductor', personas: 3, avances: 6, apta: true },
  ]);
  await modoMotor(db, 'activo');
  const nuevo = await m.cuenta('repartidor');
  const preguntar = (texto: string) =>
    m.llamar('POST', '/datos/camila/mensaje', { texto, canal: 'app' }, nuevo.token, {
      'x-idioma': 'es',
    });
  for (const consulta of [
    'Quiero trabajar como conductor',
    '¿Cómo empiezo a repartir con Divoox?',
    '¿Qué necesito para ser conductora?',
    'Hola, ¿cómo puedo registrarme como repartidor?',
    '¿Cómo me inscribo como conductor?',
  ]) {
    expect((await resolver(db, consulta, 'es', 'repartidor'))?.ruta, consulta).toBe(
      'drivers/get-started',
    );
  }
  for (const consulta of [
    '¿Cómo me registro como conductor si ya me bloquearon?',
    '¿Qué necesito para ser conductora y reclamar el bono?',
    'Ya me registré como conductor y sigo sin poder entrar',
    '¿Cómo me registro como pasajero?',
  ]) {
    expect(await resolver(db, consulta, 'es', 'repartidor'), consulta).toBeNull();
  }
  expect(
    (await preguntar('Buenas, ¿cómo me registro como conductor en Divoox?')).datos.respuesta,
  ).toContain(ruta);
  expect(
    await db
      .prepare(
        "SELECT count(*) n FROM camila_mensajes WHERE herramienta='aprendida:drivers/get-started'",
      )
      .first(),
  ).toMatchObject({ n: 1 });
  expect(
    await resolver(db, 'Quiero trabajar pero mi cuenta está bloqueada', 'es', 'repartidor'),
  ).toBeNull();
  expect(
    await resolver(db, 'Quiero trabajar como conductor y reclamar mi pago', 'es', 'repartidor'),
  ).toBeNull();
  expect(await resolver(db, 'Quiero trabajar como conductor', 'es', 'cliente')).toBeNull();
  await preguntar('Ya me funcionó');
  await db
    .prepare("UPDATE config SET valor=json_set(valor,'$.fecha','') WHERE clave='camila2'")
    .run();
  await procesar(db);
  await procesar(db);
  await procesar(db);
  expect((await tablero(db)).datos).toMatchObject({ usos: 1, confirmadas: 1, fallidas: 0 });
  await db
    .prepare(
      "UPDATE camila_mensajes SET reportado_en=datetime('now') WHERE herramienta='aprendida:drivers/get-started'",
    )
    .run();
  await db
    .prepare("UPDATE config SET valor=json_set(valor,'$.fecha','') WHERE clave='camila2'")
    .run();
  await procesar(db);
  await procesar(db);
  await procesar(db);
  expect(await resolver(db, 'Quiero trabajar como conductor', 'es', 'repartidor')).toBeNull();
});

it('permite una cortesía antes de confirmar pero una pregunta nueva corta el vínculo', async () => {
  const { DB } = mundo();
  await asegurarEsquema(DB);
  for (const [i, medio] of ['Gracias', 'Ok', '¿Dónde está mi viaje?', 'Gracias'].entries()) {
    await DB.prepare(
      `INSERT INTO camila_personas(id,usuario_id,permiso_ia,permiso_ia_version) VALUES(?,?,1,${DEL_CHAT_DE_LA_APP})`,
    )
      .bind(String(i), 'p' + i)
      .run();
    for (const [j, t] of [
      'No escucho el timbre',
      'Prueba el sonido del timbre',
      medio,
      i === 3 ? 'Sigue igual' : 'Ya funciona',
    ].entries()) {
      await DB.prepare(
        "INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto) VALUES(?,?,'app',?,?)",
      )
        .bind(i + 'a' + j, String(i), j === 1 ? 'equipo' : 'persona', t)
        .run();
    }
  }
  await procesar(DB);
  expect((await tablero(DB)).datos.temas).toMatchObject([
    { personas: 2, exitos: 2, fallos: 1, apta: false },
  ]);
});

it('registra la confirmación en pasado y descarta preguntas, frases condicionales y negativas', async () => {
  const { confirmaResultado } = await import('./inteligencia');
  for (const t of [
    'Ya me funcionó',
    '¡Ya lo resolví, gracias!',
    'Ya se resolvió',
    'Ahora sí funciona',
    'It works now, thanks',
  ])
    expect(confirmaResultado(t), t).toBe(true);
  for (const t of [
    '¿Ya me funcionó?',
    'Ya me funcionó pero volvió a fallar',
    'Todavía no me funciona',
    'Si ya me funcionó',
    'Ya se resolvió?',
    'Ya me funcionó...',
    'Gracias',
  ])
    expect(confirmaResultado(t), t).toBe(false);
});

it('reanuda el recuento de una misma cuenta con más de 350 recomendaciones sin duplicarla ni publicar a medias', async () => {
  const { conPermisoIaDelChat } = await import('../pruebas/ayuda');
  const m = mundo();
  await conPermisoIaDelChat(m.DB);
  const db = m.DB;
  const u = await m.cuenta('repartidor');
  await db.prepare('UPDATE camila_personas SET permiso_ia=1 WHERE usuario_id=?').bind(u.id).run();
  await db
    .prepare(
      "WITH RECURSIVE serie(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM serie WHERE i<702) INSERT INTO camila_mensajes(id,persona_id,canal,autor,texto,creado_en) SELECT 'serie-'||i,(SELECT id FROM camila_personas WHERE usuario_id=?),'app',CASE WHEN i%2=1 THEN 'persona' ELSE 'camila' END,CASE WHEN i%2=1 THEN '¿Cómo puedo ser conductor?' ELSE 'https://divoox.com/es/docs/drivers/get-started' END,datetime('now','-1 hour') FROM serie",
    )
    .bind(u.id)
    .run();
  await db
    .prepare(
      "INSERT INTO conductor_documentos(id,conductor_id,tipo,clave,creado_en) VALUES('doc',?,'licencia_moto','',datetime('now','-10 minutes'))",
    )
    .bind(u.id)
    .run();
  const total = await db.prepare('SELECT COUNT(*) n FROM camila_mensajes').first<{ n: number }>();
  for (const mensajes of [350, 700, total!.n, total!.n]) {
    await procesar(db);
    const parcial = await tablero(db);
    expect(parcial.datos.mensajes).toBe(0);
    expect(parcial.procesando).toBe(mensajes);
  }
  const estado = await db
    .prepare("SELECT valor FROM config WHERE clave='camila2'")
    .first<{ valor: string }>();
  expect(estado?.valor).not.toContain(u.id);
  expect(JSON.parse(estado!.valor).recuento).toEqual({ posicion: 349, total: 1, contada: true });
  await procesar(db);
  expect((await tablero(db)).datos.temas).toMatchObject([{ avances: 1, apta: false }]);
});

it('solo una pregunta breve y vinculada a la alerta recupera el tema notificaciones', async () => {
  const { consultaAviso } = await import('./inteligencia');
  const aviso = 'No vemos un celular registrado para recibir avisos de Divoox Driver.';
  expect(consultaAviso('¿Cómo lo hago?', aviso, 'es')).toBe('¿Cómo activo las notificaciones?');
  expect(consultaAviso('¿Cómo lo hago?', null, 'es')).toBe('¿Cómo lo hago?');
  expect(consultaAviso('¿Cómo lo hago? No me pagaron', aviso, 'es')).toContain('pagaron');
});

it('reconstruye avances técnicos por cuenta sin convertir envíos en soluciones', async () => {
  const m = mundo();
  const db = m.DB;
  const cliente = await m.cuenta('cliente');
  for (let i = 0; i < 6; i++) {
    const { id } = await m.cuenta('repartidor');
    const { personaDeUsuario } = await import('./memoria');
    const p = await personaDeUsuario(db, id);
    if (i === 4)
      // Pidió que no se usen sus datos con IA: es lo único que la saca de la cuenta.
      await marcarSoloPersonas(db, p);
    for (let j = 0; j < 2; j++)
      await db
        .prepare(
          "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto,herramienta,creado_en) VALUES(?,?,'camila','whatsapp','Tu cuenta ya está aprobada, permite la ubicación y las notificaciones y pulsa Conectarse','aviso_trabada',datetime('now','-4 hours'))",
        )
        .bind('mensaje' + i + j, p.id)
        .run();
    if (i === 5) continue;
    const hora = i === 3 ? '-5 hours' : '-1 hour';
    await db
      .prepare(
        "INSERT INTO dispositivos(token,usuario_id,plataforma,activo,app,creado_en) VALUES(?,?,'android',1,'repartidor',datetime('now',?))",
      )
      .bind('token' + i, id, hora)
      .run();
    await db
      .prepare(
        "INSERT INTO vehiculos(id,conductor_id,tipo,placa,placa_estado,anio,estado) VALUES(?,?,'carro',?,'FL',2022,'aprobado')",
      )
      .bind('v' + i, id, 'P' + i)
      .run();
    await db
      .prepare(
        "INSERT INTO operaciones(id,servicio_id,tipo_operacion,cliente_id,zona_id,estado_general) VALUES(?,'carro','viaje_pasajero',?,'US-FL-MIAMI','buscando')",
      )
      .bind('op' + i, cliente.id)
      .run();
    await db
      .prepare(
        "INSERT INTO ofertas_operacion(operacion_id,conductor_id,vehiculo_id,estado,creada_en,expira_en) VALUES(?,?,?,'vencida',datetime('now',?),datetime('now'))",
      )
      .bind('op' + i, id, 'v' + i, hora)
      .run();
  }
  await procesar(db);
  await modoMotor(db, 'activo');
  const d = (await tablero(db)).datos;
  expect(d.activas).toBe(2);
  expect(d.temas.map((e) => [e.tema, e.personas, e.exitos])).toEqual([
    ['avisos', 3, 0],
    ['conectar', 3, 0],
  ]);
  expect(d.usos).toBe(0);
  for (const q of ['No me sale conectarme', 'No puedo conectarme', '¿Cómo me conecto?']) {
    const r = await resolver(db, q, 'es', 'repartidor');
    expect(r?.texto).toContain('Desliza');
    expect(r?.texto).not.toContain('Stripe');
  }
  expect(
    (await resolver(db, '¿Cómo activo las notificaciones?', 'es', 'repartidor'))?.texto,
  ).toContain('Permite los avisos');
  for (const q of [
    'Me conecto pero no recibo viajes',
    'No me puedo conectar y tengo una deuda',
    'No quiero notificaciones',
    'Me conecto y no sale nada',
    'Me robaron el celular y no puedo conectarme',
  ])
    expect(await resolver(db, q, 'es', 'repartidor')).toBeNull();
  const { id } = await m.cuenta('repartidor');
  const { camilaAtiendeTicket } = await import('./ticketsCamila');
  await db
    .prepare(
      "INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,usuario_id) VALUES('t','t','soporte','','','Ayuda',?)",
    )
    .bind(id)
    .run();
  await db
    .prepare(
      "INSERT INTO ticket_mensajes(id,ticket_id,autor,texto) VALUES('a','t','persona','¿Cómo me conecto?')",
    )
    .run();
  await camilaAtiendeTicket({ DB: db, ...m.extra } as unknown as import('../env').Env, db, 't');
  expect(
    await db
      .prepare(
        "SELECT json_extract(datos_json,'$.camila.aprendida') marca FROM tickets WHERE id='t'",
      )
      .first('marca'),
  ).toBe('aprendida:drivers/online-for-several-services');
  await db
    .prepare(
      "INSERT INTO ticket_mensajes(id,ticket_id,autor,texto) VALUES('b','t','persona','Sigue igual')",
    )
    .run();
  await db
    .prepare("UPDATE config SET valor=json_set(valor,'$.fecha','') WHERE clave='camila2'")
    .run();
  await procesar(db);
  expect((await tablero(db)).datos).toMatchObject({
    usos: 1,
    fallidas: 1,
    confirmadas: 0,
    activas: 1,
  });
  expect(await resolver(db, '¿Cómo me conecto?', 'es', 'repartidor')).toBeNull();
  // La misma ficha puede pasar de una guía a otra. El fallo se atribuye a la respuesta, incluso si la consulta era breve.
  const p = await (await import('./memoria')).personaDeUsuario(db, id);
  const { recibirMensaje } = await import('./cerebro');
  const env = { DB: db, ...m.extra } as unknown as import('../env').Env;
  await db
    .prepare(
      "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto,herramienta) VALUES('anterior',?,'camila','whatsapp','Otra consulta','aprendida:drivers/get-started')",
    )
    .bind(p.id)
    .run();
  const r = await recibirMensaje(env, db, p, 'whatsapp', '¿Cómo activo las notificaciones?', {});
  expect(r.respuesta).toContain('Permite los avisos');
  expect(
    await db
      .prepare(
        'SELECT herramienta FROM camila_mensajes WHERE persona_id=? ORDER BY rowid DESC LIMIT 1',
      )
      .bind(p.id)
      .first('herramienta'),
  ).toBe('aprendida:drivers/driver-notifications');
  await db
    .prepare(
      "UPDATE camila_mensajes SET texto='¿Cómo lo hago?' WHERE persona_id=? AND autor='persona'",
    )
    .bind(p.id)
    .run();
  await recibirMensaje(env, db, p, 'whatsapp', 'No pude', {});
  expect(
    await db
      .prepare("SELECT count(*) n FROM camila_casos WHERE persona_id=? AND estado='abierto'")
      .bind(p.id)
      .first('n'),
  ).toBe(1);
  await db
    .prepare("UPDATE config SET valor=json_set(valor,'$.fecha','') WHERE clave='camila2'")
    .run();
  await procesar(db);
  expect((await tablero(db)).datos.activas).toBe(0);
});

it.each(['No me funciona', 'No funcionó', 'Still not working', 'Did not work', 'No funciona'])(
  'un rechazo no aporta el tercer voto: %s',
  async (fallo) => {
    const m = mundo();
    const db = m.DB;
    const { personaDeUsuario } = await import('./memoria');
    for (let i = 0; i < 3; i++) {
      const { id } = await m.cuenta('repartidor');
      const p = await personaDeUsuario(db, id);
      await db
        .prepare(
          "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto,herramienta,creado_en) VALUES(?,?,'camila','whatsapp','permite la ubicación y las notificaciones','aviso_trabada',datetime('now','-4 hours'))",
        )
        .bind('m' + i, p.id)
        .run();
      await db
        .prepare(
          "INSERT INTO dispositivos(token,usuario_id,plataforma,activo,app,creado_en) VALUES(?,?,'android',1,'repartidor',datetime('now','-1 hour'))",
        )
        .bind('t' + i, id)
        .run();
      if (i === 2)
        await db
          .prepare(
            "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto) VALUES('fallo',?,'persona','whatsapp',?)",
          )
          .bind(p.id, fallo)
          .run();
    }
    await procesar(db);
    expect((await tablero(db)).datos.temas).toMatchObject([
      { tema: 'avisos', avances: 2, apta: false },
    ]);
    const { id } = await m.cuenta('repartidor');
    const p = await personaDeUsuario(db, id);
    await db
      .prepare(
        "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto,herramienta) VALUES('g',?,'camila','whatsapp','Guía','aprendida:drivers/driver-notifications')",
      )
      .bind(p.id)
      .run();
    const { recibirMensaje } = await import('./cerebro');
    await recibirMensaje(
      { DB: db, ...m.extra } as unknown as import('../env').Env,
      db,
      p,
      'whatsapp',
      fallo,
      {},
    );
    expect(
      await db
        .prepare("SELECT count(*) n FROM camila_casos WHERE persona_id=? AND estado='abierto'")
        .bind(p.id)
        .first('n'),
    ).toBe(1);
  },
);
it('si solo indica el rol o pregunta si puede conectarse, pide la información que falta', async () => {
  const { aclarar } = await import('./aclarar');
  expect(aclarar('Me conecto pero no sale nada', 'es')).toContain('mapa');
  expect(aclarar('Hola, soy conductor', 'es')).toContain('ayuda');
  expect(aclarar('Ya me puedo conectar', 'es')).toContain('pantalla');
  expect(aclarar('ya me puedo conectar gracias', 'es')).toBeNull();
});
