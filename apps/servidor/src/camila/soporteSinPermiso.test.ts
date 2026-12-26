import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION_PERMISO_IA_CHAT, fichasDe } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { abrirPedido } from '../pedidosReemplazo';
import { darPermisoIa } from '../pruebas/ayuda';
import { CELULAR, DEL_MODELO, PREGUNTA, enviado, escenario } from '../pruebas/soporteCamila';
import type { Env } from '../env';
import { enviarPorCanal } from './canales';
import { papelesQueFaltan } from './datoDeSuCuenta';
import { personaPorId } from './memoria';
import { usarModeloCamila } from './modelo';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026, orden de Richard: «Esto no es un permiso que se le pide a la
 * gente») — todos los países. Por WhatsApp, por correo y en el chat de la web, Camila contesta con el modelo
 * y con la cuenta de quien está identificado, haya dicho lo que haya dicho sobre la IA. Lo que decide si ve
 * la cuenta es la seguridad (celular confirmado, correo confirmado, sesión), nunca un permiso.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});
type Escenario = Awaited<ReturnType<typeof escenario>>;
type Cuenta = Awaited<ReturnType<Escenario['cuenta']>>;

const POR_CANAL = {
  whatsapp: (e: Escenario, _u: Cuenta, texto: string) => e.wa(texto),
  correo: (e: Escenario, u: Cuenta, texto: string) => e.correo(u.correo, texto),
  web: (e: Escenario, u: Cuenta, texto: string) => e.chat(u.token, texto, 'web'),
};
const GUARDADO: Record<string, (e: Escenario, u: Cuenta) => Promise<unknown>> = {
  'sin haber contestado': async () => undefined,
  'con un «no» en la app': (e, u) => e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`),
  'con un «no» en la web': (e, u) => e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/web`),
  'con un «no» en el aviso de Driver': (e, u) => darPermisoIa(e.m.DB, u.id, false),
};

describe('C-CAMILA-SOPORTE-SIN-PERMISO: ningún permiso de IA frena el soporte fuera de las apps', () => {
  const casos = Object.keys(POR_CANAL).flatMap((canal) =>
    Object.keys(GUARDADO).flatMap((caso) =>
      (['cliente', 'repartidor'] as const).map((rol) => [canal, caso, rol] as const),
    ),
  );
  it.each(casos)(
    '%s, %s (%s): el modelo recibe la ficha de su cuenta',
    async (canal, caso, rol) => {
      const e = await escenario();
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      await GUARDADO[caso]!(e, u);
      const antes = await e.guardado(u.id);
      await POR_CANAL[canal as keyof typeof POR_CANAL](e, u, PREGUNTA);
      expect(e.llamadas).toHaveLength(1);
      expect(enviado(e.llamadas)).toContain('cuenta_verificada\\":true');
      expect(enviado(e.llamadas)).toContain('Marina');
      expect(e.llamadas[0]!.herramientas?.map((h) => h.name)).toContain(
        rol === 'cliente' ? 'mi_saldo_divoox' : 'estado_cuenta',
      );
      // Contestar no pide ni escribe ningún permiso.
      expect(await e.guardado(u.id)).toEqual(antes);
    },
  );

  it('en la web, «Prefiero que me atienda una persona» abre su caso y no guarda ningún «no»', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.chat(u.token, 'Quiero hablar con una persona', 'web');
    expect(
      await e.m.DB.prepare(
        "SELECT k.motivo FROM camila_casos k JOIN camila_personas p ON p.id = k.persona_id WHERE p.usuario_id = ? AND k.estado = 'abierto'",
      )
        .bind(u.id)
        .first<string>('motivo'),
    ).toBe('pide_persona');
    expect((await e.guardado(u.id))?.permiso).not.toBe(0);
  });

  /**
   * Barrido: en los archivos del soporte, un permiso de IA solo aparece en estos renglones. Uno nuevo hay que
   * justificarlo aquí: o es el mínimo de las tiendas (dentro de las apps), o es análisis de fondo.
   */
  it('barrido: ningún camino del soporte lee un permiso de IA fuera del muro de las apps', () => {
    const DE_LAS_APPS: Record<string, RegExp[]> = {
      // Cómo se calculan, y lo único que deciden: si lo escrito DENTRO de una app sale al proveedor.
      'camila/memoria.ts': [
        /^permiso_(ia|app|ia_respondido)\?: number \| null;$/,
        /^`CASE WHEN \$\{de\}\.permiso_ia = 0 THEN 0 ` \+$/,
        /^`WHEN \$\{de\}\.permiso_ia = 1 AND \$\{de\}\.permiso_ia_version IN/,
        /^`FROM verificacion_permiso_ia v WHERE v\.conductor_id = \$\{de\}\.usuario_id\) END`;$/,
        /AS permiso_ia, \$\{permisoSql\(VERSIONES_APP\)\} AS permiso_app, ` \+$/,
        /AS permiso_ia_respondido`;$/,
        /^return Number\(p\.permiso_app \?\? -1\) === 0 \? \{ \.\.\.hilo, permiso_app: 0 \} : hilo;$/,
        /^`UPDATE camila_personas SET permiso_ia = 0, permiso_ia_en/,
        /a\.permiso_ia = 0\)`,$/,
        /^if \(Number\(p\.permiso_app \?\? -1\) === 1\) canales\.push\('app'\);$/,
        // C-CAMILA-ANDROID-SIN-PERMISO: quien no contestó nada, solo lo que envió con la línea a la vista.
        /^else if \(p\.permiso_app == null\) canales\.push\(APP_CON_LINEA\);$/,
        // Y el botón con el que el equipo QUITA ese «no»: solo borra, nunca condiciona una respuesta.
        /^Boolean\(p\.usuario_id\) && Number\(p\.permiso_app \?\? -1\) === 0;$/,
        /^SELECT \?1, 'camila_quitar_no_app', \?2, json_object\('chat', c\.permiso_ia,/,
        /^FROM camila_personas c LEFT JOIN verificacion_permiso_ia v ON v\.conductor_id = c\.usuario_id WHERE c\.id = \?2`,$/,
        /^"UPDATE camila_personas SET permiso_ia = NULL, .* WHERE id = \? AND permiso_ia = 0",$/,
        /^`UPDATE verificacion_permiso_ia AS v SET texto_version = '\$\{VERSION_AVISO_IA_FOTOS\}\/equipo\/chat'$/,
      ],
      'camila/cerebro.ts': [
        /^if \(deAhora\) persona = \{ \.\.\.persona, permiso_app: deAhora\.permiso_app \};$/,
        /^if \(canal === 'app' && Number\(persona\.permiso_app \?\? -1\) !== 1 && !conLinea\) \{$/,
        /^const conLinea = canal === 'app' && persona\.permiso_app == null && Boolean\(opciones\.avisoIa\);$/,
      ],
      // El permiso del chat de las apps (lo da y lo retira la persona) y la constancia de la línea de la web.
      'rutas/camila.ts': [
        /^const permiso = enApp \? p\.permiso_app : p\.permiso_ia;$/,
        /permiso \?\? p\.permiso_ia_respondido\),$/,
        /^const suyo = p\.permiso_app;$/,
        /^"UPDATE camila_personas SET permiso_ia = \?, /,
        /^if \(canal === 'web' && p\.permiso_ia == null && d\.avisoIa === marcaLineaIa\('web'\)\) \{$/,
        /^"UPDATE camila_personas SET permiso_ia = 1, /,
        /^p = \{ \.\.\.p, permiso_ia: 1 \};$/,
      ],
      // El análisis de fondo: de un caso de la app, solo lo que tenga el permiso de la app.
      'camila/problemas.ts': [/^\(Number\(p\?\.permiso_app \?\? -1\) === 1 \|\|$/],
      'consultaRevision.ts': [
        /^1 datos,coalesce\(p\.permiso_ia,1\)<>0 .*aviso-2026-12-26\/%'\) .*permiso_ia_version='explicito-2026-12-10\/app'\)$/,
        /^LEFT JOIN verificacion_permiso_ia v ON v\.conductor_id=p\.usuario_id$/,
      ],
    };
    const src = join(__dirname, '..');
    const archivos = [
      ...readdirSync(join(src, 'camila'))
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => `camila/${f}`),
      'rutas/camila.ts',
      'whatsappEntrante.ts',
      'consultaRevision.ts',
      'segundaRevision.ts',
    ];
    const fuera = archivos.flatMap((f) =>
      readFileSync(join(src, f), 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => /\b(permiso_ia|permiso_app|verificacion_permiso_ia)/.test(l))
        .filter((l) => !/^(\/\/|\*|\/\*)/.test(l))
        .filter((l) => !(DE_LAS_APPS[f] ?? []).some((r) => r.test(l)))
        .map((l) => `${f}: ${l}`),
    );
    expect(fuera).toEqual([]);
    // Y la bandeja de respuestas usa ese permiso solo para lo escrito en la app.
    expect(readFileSync(join(src, 'consultaRevision.ts'), 'utf8')).toContain(
      "(canal<>'app' OR en_app)",
    );
  });
});

describe('C-CAMILA-SOPORTE-SIN-PERMISO: el WhatsApp abre la cuenta solo con su celular confirmado', () => {
  const verificado = (e: Escenario, id: string, numero: string | null, si = true) =>
    e.m.DB.prepare(
      `UPDATE usuarios SET telefono = '+' || ?1, telefono_canonico = ?1, telefono_verificado_en = ${si ? "datetime('now')" : 'NULL'} WHERE id = ?2`,
    )
      .bind(numero, id)
      .run();
  const hilo = async (e: Escenario, id: string) =>
    Number(
      await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM camila_mensajes m JOIN camila_personas p ON p.id = m.persona_id WHERE p.usuario_id = ? AND m.canal = 'whatsapp'",
      )
        .bind(id)
        .first<number>('n'),
    );
  /** Nada de esa cuenta llegó: ni al modelo, ni al hilo, ni a quien escribe. */
  const nadaDe = async (e: Escenario, id: string, desde = 0) => {
    const pedido = enviado(e.llamadas.slice(desde));
    expect(e.llamadas.length).toBeGreaterThan(desde);
    expect(pedido).toContain('cuenta_verificada\\":false');
    expect(pedido).not.toMatch(/Marina|estado_cuenta/);
    expect(e.whatsapps.join()).not.toContain('Marina');
    return hilo(e, id);
  };

  it('celular sin confirmar: se atiende como visitante, sin nada de esa cuenta', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await verificado(e, u.id, CELULAR, false);
    await e.wa(PREGUNTA);
    expect(await nadaDe(e, u.id)).toBe(0);
    // Al confirmarlo, el siguiente mensaje ya ve su cuenta.
    await verificado(e, u.id, CELULAR);
    await e.wa('¿Y con dos perros?');
    expect(enviado(e.llamadas.slice(-1))).toContain('Marina');
  });

  it('cambió de celular: el número viejo deja de abrir su cuenta en el mensaje siguiente', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.wa(PREGUNTA);
    expect(enviado(e.llamadas)).toContain('Marina');
    const suyos = await hilo(e, u.id);
    // Su ficha guarda el número desde el que escribía: ese enlace viejo no vale.
    await e.m.DB.prepare('UPDATE camila_personas SET telefono = ? WHERE usuario_id = ?')
      .bind(`+${CELULAR}`, u.id)
      .run();
    await verificado(e, u.id, '584129998877');
    const antes = e.llamadas.length;
    e.whatsapps.length = 0;
    await e.wa('¿Y con dos perros?');
    expect(await nadaDe(e, u.id, antes)).toBe(suyos);
    // Desde el nuevo, sí.
    await e.wa('¿Y con un gato?', '584129998877');
    expect(enviado(e.llamadas.slice(-1))).toContain('Marina');
  });

  it('el celular ahora es de otra cuenta: se abre la de hoy, nunca la anterior', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.wa(PREGUNTA);
    await e.m.DB.prepare('UPDATE camila_personas SET telefono = ? WHERE usuario_id = ?')
      .bind(`+${CELULAR}`, u.id)
      .run();
    await verificado(e, u.id, '584129998877');
    const otra = await e.cuenta('cliente', 'Zoraida Distinta');
    const antes = e.llamadas.length;
    await e.wa('¿Y con dos perros?');
    expect(enviado(e.llamadas.slice(antes))).toContain('Zoraida');
    expect(enviado(e.llamadas.slice(antes))).not.toMatch(/Marina|perro grande/);
    expect(await hilo(e, otra.id)).toBeGreaterThan(0);
  });

  /** La misma persona con dos papeles y el mismo celular confirmado; `fechas` = cuándo lo confirmó en cada uno. */
  const dosCuentas = async (conductor: string, cliente: string) => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const otra = await e.cuenta('cliente', 'Zoraida Cliente');
    for (const [id, cuando] of [
      [u.id, conductor],
      [otra.id, cliente],
    ])
      await e.m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = ? WHERE id = ?')
        .bind(cuando, id)
        .run();
    return { e, u, otra };
  };
  const ANTES = '2026-11-01 10:00:00';
  const DESPUES = '2026-12-01 10:00:00';

  it.each([
    [DESPUES, ANTES, 'Marina', 'Zoraida'],
    [ANTES, DESPUES, 'Zoraida', 'Marina'],
  ])(
    'dos cuentas con el mismo celular confirmado (%s y %s): gana la confirmación más reciente',
    async (conductor, cliente, gana, pierde) => {
      const { e } = await dosCuentas(conductor, cliente);
      await e.wa(PREGUNTA);
      expect(enviado(e.llamadas)).toContain(gana);
      expect(enviado(e.llamadas)).not.toContain(pierde);
    },
  );

  it('la misma fecha exacta en las dos: no se adivina, ninguna', async () => {
    const { e, u, otra } = await dosCuentas(ANTES, ANTES);
    await e.wa(PREGUNTA);
    expect(await nadaDe(e, u.id)).toBe(0);
    expect(await hilo(e, otra.id)).toBe(0);
  });

  it('a la otra cuenta se llega pidiéndola: la contesta el código y no llega al modelo', async () => {
    const { e, u } = await dosCuentas(ANTES, DESPUES);
    const equipo = await e.m.cuenta('cliente', 'Equipo Divoox');
    await abrirPedido(e.m.DB, {
      conductorId: u.id,
      clave: 'licencia',
      motivo: 'la foto salió borrosa',
      bloquear: false,
      actorId: equipo.id,
    });
    await e.wa('¿Qué documento me falta en mi cuenta de conductor?');
    expect(e.llamadas).toHaveLength(0);
    expect(e.whatsapps[0]).toMatch(/^En tu cuenta de conductor:/);
    expect(e.whatsapps[0]).toMatch(/- tu licencia/);
    await e.wa(PREGUNTA);
    expect(enviado(e.llamadas)).not.toMatch(/borrosa|En tu cuenta de conductor/);
  });

  it('número reciclado: de la otra cuenta solo dice si está activa y qué papel falta, por su nombre', async () => {
    const { e, u } = await dosCuentas(ANTES, DESPUES);
    const equipo = await e.m.cuenta('cliente', 'Equipo Divoox');
    await abrirPedido(e.m.DB, {
      conductorId: u.id,
      clave: 'licencia',
      motivo: 'la foto salió borrosa',
      bloquear: true,
      actorId: equipo.id,
    });
    await e.m.DB.prepare("INSERT INTO vehiculos (id, conductor_id, tipo) VALUES ('v1', ?, 'moto')")
      .bind(u.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general) VALUES ('op1', 'moto', 'viaje_pasajero', ?, ?, 'v1', 'US-FL-MIAMI', 'en_curso')",
    )
      .bind(equipo.id, u.id)
      .run();
    await e.m.DB.prepare(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, pin_recogida, metodo_pago)
       VALUES ('op1', 'en_curso', 'sistema', 'alta:op1', 25.76, -80.19, 'Calle del Origen 12', 25.78, -80.2, 'Avenida del Final 34', '4321', 'efectivo')`,
    ).run();
    for (const texto of [
      'Quiero saber de mi cuenta de conductor',
      '¿Dónde va mi viaje en mi cuenta de conductor?',
      '¿Por qué está en pausa mi cuenta de conductor?',
      '¿Qué documento me falta en mi cuenta de conductor?',
    ]) {
      e.whatsapps.length = 0;
      await e.m.DB.prepare(
        "UPDATE camila_mensajes SET creado_en = datetime(creado_en, '-10 minutes')",
      ).run();
      await e.wa(texto);
      const dijo = e.whatsapps.join('\n');
      expect(dijo).toMatch(/En tu cuenta de conductor:\nEstá en pausa\.\nFalta:\n- tu licencia/);
      expect(dijo).toContain('entra con ella en la app o en divoox.com');
      expect(dijo).not.toMatch(
        /borrosa|destino|recogida|Origen|Final 34|4321|saldo|Marina|Equipo/i,
      );
    }
    expect(e.llamadas).toHaveLength(0);
  });

  it('número reciclado: de lo que falta solo nombra papeles, nunca su saldo, su pago ni su ciudad', async () => {
    const { e } = await dosCuentas(ANTES, DESPUES);
    await e.wa('Quiero saber de mi cuenta de conductor');
    expect(e.whatsapps.join()).toMatch(/Todavía no está activa del todo\.\nFalta:\n- Documento/);
    const falta = (clave: string) => ({ clave, quien: 'conductor' as const });
    expect(
      papelesQueFaltan(
        fichasDe(['saldo', 'pago_movil', 'ciudad', 'telefono', 'identidad'].map(falta), 'es'),
        'es',
      ),
    ).toHaveLength(1);
  });

  it('pedir una cuenta que no tiene con ese celular no abre ninguna', async () => {
    const { e, u } = await dosCuentas(ANTES, DESPUES);
    await verificado(e, u.id, CELULAR, false);
    await e.wa('¿Y mi otra cuenta está activa?');
    expect(e.whatsapps.join()).not.toMatch(/En tu cuenta de conductor|Marina/);
  });

  it('sin celular confirmado: una vez por conversación dice cómo confirmarlo, igual haya o no una cuenta', async () => {
    const AVISO = /Si tienes cuenta en Divoox, confirma tu celular/;
    const dice = async (conCuenta: boolean) => {
      const e = await escenario();
      if (conCuenta)
        await verificado(e, (await e.cuenta('cliente', 'Marina Ejemplo')).id, CELULAR, false);
      await e.wa(PREGUNTA);
      // Que haya pasado un rato: Camila no repite la misma respuesta en dos minutos.
      await e.m.DB.prepare(
        "UPDATE camila_mensajes SET creado_en = datetime(creado_en, '-10 minutes')",
      ).run();
      await e.wa('¿Y con dos perros?');
      expect(e.llamadas).toHaveLength(2);
      return e.whatsapps;
    };
    const con = await dice(true);
    expect(con[0]).toMatch(AVISO);
    expect(con[0]).toContain(DEL_MODELO);
    expect(con[0]).toContain('Verificar por WhatsApp');
    expect(con).toHaveLength(2);
    expect(con[1]).not.toMatch(AVISO);
    // No confirma ni niega: a quien no tiene cuenta le sale exactamente lo mismo.
    expect(await dice(false)).toEqual(con);
  });

  it('con su celular confirmado no le sale', async () => {
    const e = await escenario();
    await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa(PREGUNTA);
    expect(e.whatsapps.join()).not.toMatch(/confirma tu celular/);
  });

  it('la respuesta del equipo sale solo al celular que es hoy el de la cuenta', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.wa(PREGUNTA);
    const p = (await personaPorId(e.m.DB, `p-${u.id}`))!;
    const env = e.m.extra as unknown as Env;
    expect(await enviarPorCanal(env, e.m.DB, p, 'whatsapp', 'Hola')).toMatchObject({
      enviado: true,
    });
    const viejo = { ...p, telefono: `+${CELULAR}` };
    await verificado(e, u.id, '584129998877');
    expect(await enviarPorCanal(env, e.m.DB, viejo, 'whatsapp', 'Dato')).toEqual({
      enviado: false,
      motivo: 'sin_telefono',
    });
  });

  it('BAJA vale aunque el celular esté sin confirmar: deja de recibir avisos', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await verificado(e, u.id, CELULAR, false);
    await e.wa('BAJA');
    expect(
      await e.m.DB.prepare('SELECT canal FROM rezagados_bajas WHERE usuario_id = ?')
        .bind(u.id)
        .first<string>('canal'),
    ).toBe('whatsapp');
    expect(e.whatsapps.join()).not.toContain('Marina');
  });
});

describe('C-CAMILA-SOPORTE-SIN-PERMISO: su viaje, su documento y su pausa los escribe el código', () => {
  const VISTA = 'Avenida Vista Verde 45';
  /** Un viaje en curso con pasajero y conductor; cada uno escribe desde su propio celular. */
  async function conViaje(estado = 'asignado') {
    const e = await escenario();
    const pasajera = await e.cuenta('cliente', 'Paula Pasajera');
    const conductor = await e.cuenta('repartidor', 'Marino Conductor');
    await e.m.DB.prepare(
      "UPDATE usuarios SET telefono = '+584129998877', telefono_canonico = '584129998877' WHERE id = ?",
    )
      .bind(conductor.id)
      .run();
    await e.m.DB.prepare("INSERT INTO vehiculos (id, conductor_id, tipo) VALUES ('v1', ?, 'moto')")
      .bind(conductor.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general) VALUES ('op1', 'moto', 'viaje_pasajero', ?, ?, 'v1', 'US-FL-MIAMI', 'asignada')",
    )
      .bind(pasajera.id, conductor.id)
      .run();
    await e.m.DB.prepare(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, pin_recogida, metodo_pago)
       VALUES ('op1', ?, 'sistema', 'alta:op1', 25.76, -80.19, 'Casa de la pasajera 12', 25.78, -80.2, ?, '4321', 'efectivo')`,
    )
      .bind(estado, VISTA)
      .run();
    return { e, pasajera, conductor };
  }

  it.each([
    [CELULAR, 'asignado', /ya tiene conductor, y va hacia el punto de recogida/],
    [CELULAR, 'en_curso', /va en camino a tu destino/],
    ['584129998877', 'asignado', /está asignado a ti/],
  ])(
    'su viaje (%s, %s): estado y destino, nunca el código ni datos del otro',
    async (desde, estado, dice) => {
      const { e } = await conViaje(estado);
      await e.wa('¿Cómo va mi viaje?', desde);
      expect(e.llamadas).toHaveLength(0);
      expect(e.whatsapps[0]).toMatch(dice);
      expect(e.whatsapps[0]).toContain(VISTA);
      expect(e.whatsapps[0]).not.toMatch(/4321|Marino|Paula|Casa de la pasajera|58412/);
      // Lo que preguntó después sí pasa por el modelo; el dato no va en el hilo.
      await e.wa(PREGUNTA, desde);
      expect(e.llamadas.length).toBeGreaterThan(0);
      expect(enviado(e.llamadas)).toContain('[respuesta omitida]');
      expect(enviado(e.llamadas)).not.toMatch(/Vista Verde|punto de recogida, y|4321/);
    },
  );

  it('su documento pedido de nuevo: cuál y por qué, sin que el motivo llegue al modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const equipo = await e.m.cuenta('cliente', 'Equipo Divoox');
    await abrirPedido(e.m.DB, {
      conductorId: u.id,
      clave: 'licencia',
      motivo: 'la foto salió borrosa',
      bloquear: false,
      actorId: equipo.id,
    });
    await e.wa('¿Qué documento me falta?');
    expect(e.whatsapps[0]).toMatch(/Te pedimos de nuevo tu licencia: la foto salió borrosa\./);
    expect(e.whatsapps[0]).toMatch(/Divoox Driver, en tus papeles/);
    await e.wa(PREGUNTA);
    expect(enviado(e.llamadas)).not.toContain('borrosa');
  });

  it('en pausa por un documento: dice que está en pausa y por cuál', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const equipo = await e.m.cuenta('cliente', 'Equipo Divoox');
    await abrirPedido(e.m.DB, {
      conductorId: u.id,
      clave: 'seguro',
      motivo: 'está vencido',
      bloquear: true,
      actorId: equipo.id,
    });
    await e.wa('¿Mi cuenta está activa?');
    expect(e.whatsapps[0]).toMatch(/en pausa por tus papeles/);
    expect(e.whatsapps[0]).toMatch(/tu seguro: está vencido/);
    expect(e.llamadas).toHaveLength(0);
  });

  it('en pausa por el equipo: lo dice, abre su caso y no copia el motivo interno', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const equipo = await e.m.cuenta('cliente', 'Equipo Divoox');
    await e.m.DB.prepare(
      "INSERT INTO conductor_bloqueos (id, conductor_id, motivo, creado_por) VALUES ('b1', ?, 'NOTA-INTERNA del equipo', ?)",
    )
      .bind(u.id, equipo.id)
      .run();
    await e.wa('¿Por qué pausaron mi cuenta?');
    expect(e.whatsapps[0]).toMatch(/en pausa/);
    expect(e.whatsapps[0]).not.toContain('NOTA-INTERNA');
    expect(
      await e.m.DB.prepare(
        "SELECT motivo FROM camila_casos WHERE estado = 'abierto'",
      ).first<string>('motivo'),
    ).toBe('ayuda');
    await e.wa(PREGUNTA);
    expect(enviado(e.llamadas)).not.toMatch(/NOTA-INTERNA|en pausa el equipo/);
  });

  it('en pausa por papeles y sin ningún pedido abierto: abre su caso, no queda sin salida', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.DB.prepare(
      "INSERT INTO usuario_papeles (usuario_id, papel, estado) VALUES (?, 'repartidor', 'suspendido') ON CONFLICT DO UPDATE SET estado = 'suspendido'",
    )
      .bind(u.id)
      .run();
    await e.wa('¿Mi cuenta está activa?');
    expect(e.whatsapps[0]).toMatch(/en pausa por tus papeles/);
    expect(e.whatsapps[0]).toMatch(/Una persona del equipo te explica el motivo/);
    expect(e.whatsapps[0]).not.toMatch(/en tus papeles/);
    expect(
      await e.m.DB.prepare("SELECT COUNT(*) n FROM camila_casos WHERE estado = 'abierto'").first(
        'n',
      ),
    ).toBe(1);
  });

  it.each([
    ['pendiente', /Tu tienda Sabor Neutro está en revisión: todavía no recibe pedidos/, 0],
    ['pausado', /Tu tienda Sabor Neutro está en pausa: no recibe pedidos/, 1],
    ['rechazado', /Tu tienda Sabor Neutro no fue aprobada/, 1],
    ['aprobado', /Tu tienda Sabor Neutro está aprobada/, 0],
  ])('comercio con su tienda en «%s»: dice el estado real', async (estado, dice, casos) => {
    const e = await escenario();
    const u = await e.cuenta('restaurante', 'Marina Ejemplo');
    await e.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES ('r1', ?1, 'Sabor Neutro', ?2) ON CONFLICT(dueno_id) DO UPDATE SET nombre = excluded.nombre, estado = excluded.estado",
    )
      .bind(u.id, estado)
      .run();
    await e.wa('¿Mi cuenta está activa?');
    expect(e.whatsapps[0]).toMatch(dice);
    expect(e.whatsapps[0]).not.toContain('Tu cuenta está activa');
    expect(await e.m.DB.prepare('SELECT COUNT(*) n FROM camila_casos').first<number>('n')).toBe(
      casos,
    );
  });
});

describe('C-CAMILA-SOPORTE-SIN-PERMISO: el correo abre la cuenta solo a quien prueba que controla su buzón', () => {
  const VISITA = { 'x-camila-visita': 'v'.repeat(40) };
  const codigoDe = (e: Escenario) => /\b(\d{6})\b/.exec(e.correos.at(-1)?.texto ?? '')?.[1] ?? '';
  const confirmar = async (e: Escenario, correo: string, codigo?: string) => {
    await e.m.llamar(
      'POST',
      '/datos/camila/mensaje',
      { texto: 'Hola', canal: 'web' },
      undefined,
      VISITA,
    );
    await e.m.llamar('POST', '/datos/camila/verificar', { correo }, undefined, VISITA);
    return e.m.llamar(
      'POST',
      '/datos/camila/verificar/confirmar',
      { codigo: codigo ?? codigoDe(e) },
      undefined,
      VISITA,
    );
  };
  const preguntar = (e: Escenario) =>
    e.m.llamar(
      'POST',
      '/datos/camila/mensaje',
      { texto: PREGUNTA, canal: 'web' },
      undefined,
      VISITA,
    );

  it('sin sesión, con el código que llega a su correo: ve su cuenta; con otro código, no', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(u.id)
      .run();
    const buena = await confirmar(e, u.correo, '000000');
    if (buena.estado !== 200) {
      await preguntar(e);
      expect(enviado(e.llamadas)).not.toContain('Marina');
    }
    const codigo = codigoDe(e);
    expect(codigo).toMatch(/^\d{6}$/);
    await e.m.llamar('POST', '/datos/camila/verificar/confirmar', { codigo }, undefined, VISITA);
    await preguntar(e);
    expect(enviado(e.llamadas.slice(-1))).toContain('Marina');
  });

  it('el correo que la cuenta tenía antes ya no la abre, ni por el chat ni por correo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    await e.correo(u.correo, PREGUNTA);
    expect(enviado(e.llamadas)).toContain('Marina');
    await e.m.DB.prepare(
      "UPDATE usuarios SET correo = 'nuevo@ejemplo.test', correo_canonico = 'nuevo@ejemplo.test' WHERE id = ?",
    )
      .bind(u.id)
      .run();
    const antes = e.llamadas.length;
    await e.correo(u.correo, '¿Y con dos perros?');
    await confirmar(e, u.correo);
    await preguntar(e);
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(enviado(e.llamadas.slice(antes))).not.toContain('Marina');
  });
});
