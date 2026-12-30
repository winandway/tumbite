import { afterEach, describe, expect, it } from 'vitest';
import { marcarSoloPersonas } from '../camila/atencionPersonas';
import { type LlamadaModelo, type Parte, usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { mundo } from '../pruebas/agentesMundo';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { olvidarSegundoFactor } from '../segundoFactor';
import {
  INTENTOS_POR_BORRADOR,
  TOPE_BORRADORES_CENTAVOS,
  prepararBorradores,
  revisarBorrador,
} from './borrador';

/**
 * C-CASOS-SOPORTE-BORRADOR (30 dic 2026, fase 0 aprobada por Richard) — todos los países. La IA prepara la
 * respuesta de cada caso; nunca la manda, solo ve la ciudad de quien pide, tiene su tope de gasto y aprende
 * de lo que el equipo le corrige.
 */
const TOKEN = 'token-de-la-puerta-de-casos-de-soporte-0123456789';
const BUENA = {
  entendimos: 'Un conductor no recibe viajes.',
  hicimos: 'Revisamos su cuenta.',
  falta: '',
  te_toca: 'Dinos el nombre completo del conductor.',
  analisis: 'Falta saber de quién se trata.',
};

afterEach(() => {
  usarTransporteCorreo(null);
  usarModeloCamila(null);
  olvidarSegundoFactor();
});

async function escenario() {
  const enviados: { para: string; texto: string }[] = [];
  usarTransporteCorreo(
    async (_u, init) => {
      const c = JSON.parse(String(init.body)) as { to: { address: string }[]; text: string };
      enviados.push({ para: c.to[0]?.address ?? '', texto: c.text });
      return new Response(JSON.stringify({ success: true, message_id: 'm1' }));
    },
    { omitirDePrueba: false },
  );
  const m = await mundo();
  const extra = m.e.m.extra as Record<string, unknown>;
  Object.assign(extra, {
    CASOS_SOPORTE_TOKEN: TOKEN,
    DEEPSEEK_API_KEY: 'clave-de-mentira',
    YAD_TOKEN: 'tok_prueba',
    SITIO_URL: 'https://divoox.com',
  });
  const env = () => ({ DB: m.DB, ...extra }) as unknown as Env;
  const puerta = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.e.m.llamar(metodo, `/datos/casos-soporte/puerta${ruta}`, cuerpo, TOKEN, {
      'x-quien': 'pruebas',
    });
  const gerente = async (nombre: string, zonaId = EL_VIGIA.id) => {
    const a = await m.agente(nombre, zonaId);
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', correo_confirmado_en = datetime('now') WHERE id = ?",
    )
      .bind(a.usuarioId)
      .run();
    await puerta('GET', '/personas');
    const codigo = await m.DB.prepare(
      'SELECT codigo FROM soporte_personas WHERE ref_id IN (SELECT id FROM gerentes_zona WHERE usuario_id = ?)',
    )
      .bind(a.usuarioId)
      .first<string>('codigo');
    return { ...a, codigo: codigo ?? '' };
  };
  const ana = await gerente('Ana Gerente');
  const abrir = (mas: object = {}) =>
    puerta('POST', '/casos', {
      persona: ana.codigo,
      resumen: 'Un conductor no recibe viajes desde ayer',
      ...mas,
    });
  await abrir();
  enviados.length = 0;
  /** El modelo de mentira: contesta por turno y guarda todo lo que se le mandó. */
  const vistos: string[] = [];
  const modelo = (...respuestas: Parte[][]) => {
    let i = 0;
    const f: LlamadaModelo = async (_e, p) => {
      vistos.push(JSON.stringify(p.turnos));
      const partes = respuestas.at(Math.min(i++, respuestas.length - 1)) ?? [];
      return { partes, entrada: 1000, salida: 100 };
    };
    usarModeloCamila(f);
  };
  const entrega = (d: object = BUENA): Parte[] => [
    { functionCall: { name: 'entregar_respuesta', args: { ...d } } },
  ];
  const busca = (dato: string): Parte[] => [
    { functionCall: { name: 'buscar_cuenta', args: { dato }, id: 'l1' } },
  ];
  const vuelta = () => prepararBorradores(env(), m.DB);
  const ver = async (ref = 'C-1') => (await puerta('GET', `/casos/${ref}`)).datos;
  return {
    m,
    env,
    enviados,
    puerta,
    ana,
    gerente,
    abrir,
    vistos,
    modelo,
    entrega,
    busca,
    vuelta,
    ver,
  };
}

describe('C-CASOS-SOPORTE-BORRADOR: la IA prepara la respuesta y el equipo decide', () => {
  it('prepara una sola vez por mensaje, no manda nada, y al enviarla sale por el camino de siempre', async () => {
    const e = await escenario();
    e.modelo(e.entrega());
    expect(await e.vuelta()).toEqual({ listos: 1, fallos: 0 });
    expect(await e.vuelta()).toEqual({ listos: 0, fallos: 0 });
    expect(e.vistos).toHaveLength(1);
    expect(e.enviados).toHaveLength(0);
    const antes = await e.ver();
    expect(antes.borrador).toMatchObject({ estado: 'listo', te_toca: BUENA.te_toca });
    expect(antes.caso.estado).toBe('recibido');
    // Desde el panel, con el botón.
    const enviar = () =>
      e.m.admin('POST', 'casos-soporte/C-1/borrador', {
        id: antes.borrador.id,
        accion: 'enviar',
      });
    const r = await enviar();
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(e.enviados).toHaveLength(1);
    expect(e.enviados[0]?.texto).toContain(BUENA.te_toca);
    // Lo del equipo no viaja.
    expect(e.enviados[0]?.texto).not.toContain(BUENA.analisis);
    expect((await e.ver()).caso.estado).toBe('esperando_gerente');
    // Dos toques no mandan dos correos.
    expect((await enviar()).estado).toBe(409);
    expect(e.enviados).toHaveLength(1);
  });

  it('lo que el equipo cambia queda como corrección y la IA lo ve en el caso siguiente, sin el nombre del afectado', async () => {
    const e = await escenario();
    e.modelo(e.entrega());
    await e.vuelta();
    await e.puerta('POST', '/casos/C-1/paso', {
      hicimos: 'Le pedimos que apague y encienda el teléfono.',
    });
    expect((await e.ver()).borrador).toBeNull();
    const fila = await e.m.DB.prepare('SELECT estado, final FROM casos_soporte_borradores').first();
    expect(fila).toMatchObject({ estado: 'corregido' });
    await e.abrir({ resumen: 'Otro conductor sin viajes' });
    await e.vuelta();
    expect(e.vistos.at(-1)).toContain('apague y encienda el teléfono');
  });

  it('solo busca cuentas de la ciudad de quien pide', async () => {
    const e = await escenario();
    const c = await e.m.conductor('Zafiro Conductora');
    e.modelo(e.busca('Zafiro Conductora'), e.entrega());
    await e.vuelta();
    expect(e.vistos.at(-1)).toContain('Cuenta de Zafiro Conductora');
    // La misma cuenta, ahora de otra ciudad: para esta gerencia no existe.
    await e.m.DB.prepare(
      "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('VE-OTRA', 'Otra', 'VE', 'USD', 'America/Caracas', 9, -71, 10, 1)",
    ).run();
    await e.m.DB.prepare("UPDATE repartidores SET zona_id = 'VE-OTRA' WHERE usuario_id = ?")
      .bind(c.id)
      .run();
    await e.abrir({ resumen: 'Otro caso de viajes' });
    e.modelo(e.busca('Zafiro Conductora'), e.entrega());
    await e.vuelta();
    expect(e.vistos.at(-1)).toContain('No hay ninguna cuenta de su ciudad');
    expect(e.vistos.at(-1)).not.toContain('Cuenta de Zafiro');
  });

  it('si la gerencia vuelve a escribir, el borrador viejo ya no se puede mandar', async () => {
    const e = await escenario();
    e.modelo(e.entrega());
    await e.vuelta();
    const { borrador } = await e.ver();
    await e.m.DB.prepare(
      "INSERT INTO casos_soporte_publico (id, caso_id, autor, texto, creado_en) SELECT 'nueva', id, 'gerente', 'Ya se arregló', datetime('now', '+1 minute') FROM casos_soporte WHERE numero = 1",
    ).run();
    expect((await e.ver()).borrador).toBeNull();
    const r = await e.m.admin('POST', 'casos-soporte/C-1/borrador', {
      id: borrador.id,
      accion: 'enviar',
    });
    expect(r.estado).toBe(409);
    expect(e.enviados).toHaveLength(0);
  });

  it('quien pidió que no se usen sus datos con IA no llega al modelo', async () => {
    const e = await escenario();
    await e.m.DB.prepare(
      "INSERT OR IGNORE INTO camila_personas (id, usuario_id, nombre) VALUES ('p-ana', ?, 'Ana Gerente')",
    )
      .bind(e.ana.usuarioId)
      .run();
    await marcarSoloPersonas(e.m.DB, { usuario_id: e.ana.usuarioId });
    e.modelo(e.entrega());
    expect(await e.vuelta()).toEqual({ listos: 0, fallos: 0 });
    expect(e.vistos).toHaveLength(0);
  });

  it('apagada, sin llave o llegada al tope del día, no llama al modelo', async () => {
    const e = await escenario();
    e.modelo(e.entrega());
    const poner = (encendida: boolean) =>
      e.m.admin('PUT', 'casos-soporte/borradores', { encendida });
    expect((await poner(false)).datos.ia.encendida).toBe(false);
    await e.vuelta();
    expect((await poner(true)).datos.ia.encendida).toBe(true);
    await prepararBorradores({ ...e.env(), DEEPSEEK_API_KEY: '' } as Env, e.m.DB);
    await e.m.DB.prepare(
      "INSERT INTO casos_soporte_gasto (dia, microdolares, llamadas) VALUES (date('now'), ?, 1)",
    )
      .bind(TOPE_BORRADORES_CENTAVOS * 10_000)
      .run();
    await e.vuelta();
    expect(e.vistos).toHaveLength(0);
    await e.m.DB.prepare('DELETE FROM casos_soporte_gasto').run();
    await e.vuelta();
    expect(e.vistos).toHaveLength(1);
    const g = await e.m.DB.prepare('SELECT microdolares FROM casos_soporte_gasto').first<number>(
      'microdolares',
    );
    expect(g).toBeGreaterThan(0);
  });

  it('si falla, reintenta con tope y nunca deja una respuesta a medias', async () => {
    const e = await escenario();
    e.modelo(e.entrega({ ...BUENA, hicimos: 'Soy el asistente virtual.' }));
    for (let i = 0; i < INTENTOS_POR_BORRADOR + 2; i++) await e.vuelta();
    expect(e.vistos).toHaveLength(INTENTOS_POR_BORRADOR);
    expect((await e.ver()).borrador).toBeNull();
  });

  it('«Nada por ahora» no deja el caso esperando a la gerencia', async () => {
    const e = await escenario();
    e.modelo(e.entrega({ ...BUENA, te_toca: 'Nada por ahora.' }));
    await e.vuelta();
    expect((await e.ver()).borrador.te_toca).toBe('');
  });

  it('avisa de números que no salieron de los datos y de cambios que la IA no puede hacer', () => {
    expect(revisarBorrador('Pagó 1.250 bolívares.', 'monto 1.250')).toEqual([]);
    expect(revisarBorrador('Pagó 9.999 bolívares.', 'monto 1.250')?.[0]).toContain('9999');
    expect(revisarBorrador('Ya acreditamos la diferencia.', '')?.[0]).toContain('compruébalo');
    expect(revisarBorrador('Soy una inteligencia artificial.', '')).toBeNull();
  });
});
