import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { abrirPedido } from '../pedidosReemplazo';
import { darPermisoIa } from '../pruebas/ayuda';
import { CELULAR, PREGUNTA, enviado, escenario } from '../pruebas/soporteCamila';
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
        /^'CASE WHEN permiso_ia = 0 THEN 0 ' \+$/,
        /^`WHEN permiso_ia = 1 AND permiso_ia_version IN/,
        /^'FROM verificacion_permiso_ia v WHERE v\.conductor_id = camila_personas\.usuario_id\) END';$/,
        /AS permiso_ia, \$\{permisoSql\(VERSIONES_APP\)\} AS permiso_app, ` \+$/,
        /AS permiso_ia_respondido';$/,
        /^return Number\(p\.permiso_app \?\? -1\) === 0 \? \{ \.\.\.ya, permiso_app: 0 \} : ya;$/,
        /^`UPDATE camila_personas SET permiso_ia = 0, permiso_ia_en/,
        /a\.permiso_ia = 0\)`,$/,
        /^if \(Number\(p\.permiso_app \?\? -1\) === 1\) canales\.push\('app'\);$/,
      ],
      'camila/cerebro.ts': [
        /^if \(deAhora\) persona = \{ \.\.\.persona, permiso_app: deAhora\.permiso_app \};$/,
        /^if \(canal === 'app' && Number\(persona\.permiso_app \?\? -1\) !== 1\) \{$/,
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
      'consultaRevision.ts': [
        /^1 datos,coalesce\(p\.permiso_ia,1\)<>0 .*permiso_ia_version='explicito-2026-12-10\/app'\)$/,
        /^LEFT JOIN verificacion_permiso_ia v ON v\.conductor_id=p\.usuario_id$/,
      ],
    };
    // Análisis de fondo: no contestan a nadie (problemas repetidos y aprendizaje).
    const DE_FONDO = ['camila/problemas.ts', 'camila/inteligencia.ts'];
    const src = join(__dirname, '..');
    const archivos = [
      ...readdirSync(join(src, 'camila'))
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => `camila/${f}`),
      'rutas/camila.ts',
      'whatsappEntrante.ts',
      'consultaRevision.ts',
      'segundaRevision.ts',
    ].filter((f) => !DE_FONDO.includes(f));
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

  it('dos cuentas confirmadas con el mismo número: no se une a ninguna', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const otra = await e.cuenta('cliente', 'Marina Segunda');
    await e.wa(PREGUNTA);
    expect(await nadaDe(e, u.id)).toBe(0);
    expect(await hilo(e, otra.id)).toBe(0);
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
});
