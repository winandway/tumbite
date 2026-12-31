import { marcarSoloPersonas } from '../camila/atencionPersonas';
import { type LlamadaModelo, type Parte, usarModeloCamila } from '../camila/modelo';
import { prepararBorradores } from '../casosSoporte/borrador';
import { ponerEnvioSolo } from '../casosSoporte/envioSolo';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { mundo } from './agentesMundo';
import { EL_VIGIA } from './comidaVe';

/** El mundo de pruebas de los borradores de casos: una gerencia, su caso C-1 y un modelo de mentira. */
const TOKEN = 'token-de-la-puerta-de-casos-de-soporte-0123456789';
export const BUENA = {
  entendimos: 'Un conductor no recibe viajes.',
  hicimos: 'Revisamos su cuenta.',
  falta: '',
  te_toca: 'Dinos el nombre completo del conductor.',
  analisis: 'Falta saber de quién se trata.',
  tema: 'informativo',
  fuente: 'pregunta',
};

export async function escenario({ solo = false }: { solo?: boolean } = {}) {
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
  /** Un caso con el mensaje de la gerencia ya escrito: el que espera nuestra respuesta. */
  const escribe = (numero: number, texto: string, cuando = '+0 seconds') =>
    m.DB.prepare(
      `INSERT INTO casos_soporte_publico (id, caso_id, autor, texto, creado_en)
       SELECT ?1, id, 'gerente', ?2, datetime('now', ?3) FROM casos_soporte WHERE numero = ?4`,
    )
      .bind(`g-${numero}-${Math.random()}`, texto, cuando, numero)
      .run();
  const abrir = async (mas: { resumen?: string; persona?: string } = {}) => {
    const resumen = mas.resumen ?? 'Un conductor no recibe viajes desde ayer';
    const r = await puerta('POST', '/casos', { persona: ana.codigo, ...mas, resumen });
    await escribe(Number(r.datos.caso.numero), resumen);
  };
  // Los borradores se prueban con el envío solo apagado; `solo` lo deja como nace, encendido.
  if (!solo) await ponerEnvioSolo(m.DB, false);
  await abrir();
  enviados.length = 0;
  /** El modelo de mentira: contesta por turno y guarda todo lo que se le mandó. */
  const vistos: string[] = [];
  /** Lo que contesta la segunda revisión, y lo que se le mostró. */
  const revisor = {
    dice: '{"delicado":false,"contesta":true,"respaldada":true}',
    vio: [] as string[],
  };
  const modelo = (...respuestas: Parte[][]) => {
    let i = 0;
    const f: LlamadaModelo = async (_e, p) => {
      if (p.json) {
        revisor.vio.push(JSON.stringify([p.sistema, p.turnos]));
        return { partes: [{ text: revisor.dice }], entrada: 500, salida: 10 };
      }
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
  const noQuiereIa = async (usuario: string, nombre: string) => {
    await m.DB.prepare(
      "INSERT OR IGNORE INTO camila_personas (id, usuario_id, nombre) VALUES ('p-' || ?1, ?1, ?2)",
    )
      .bind(usuario, nombre)
      .run();
    await marcarSoloPersonas(m.DB, { usuario_id: usuario });
  };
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
    noQuiereIa,
    escribe,
    vistos,
    revisor,
    modelo,
    entrega,
    busca,
    vuelta,
    ver,
  };
}
