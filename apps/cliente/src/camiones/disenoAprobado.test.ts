import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AVISO_CELULAR,
  LINEA_RESPALDO,
  MARCA_VERIFICADO,
  PASOS_CAMION,
  bannerDeCamiones,
  nombrePais,
  textoCuandoPaga,
  lineaDeGuia,
} from '@tumbite/compartido';
import { diaLargo, diaTitulo, nombreDePaso, textosCamiones } from './textos';

/**
 * C-CAMIONES-DISENO-APROBADO (Richard, 26 dic 2026): «que no se rompa el diseño que yo aprobé… como me
 * lo mostraste en el HTML, así lo quiero». La referencia salió de la demostración aprobada. Si esto
 * falla se corrige la app, no la referencia.
 */
type Pantalla = {
  app: string;
  textos: string[];
  fuera: { texto: string; motivo: string }[];
  enSuLugar?: string[];
};
const RAIZ = join(__dirname, '..', '..', '..', '..');
const REFERENCIA = JSON.parse(
  readFileSync(join(RAIZ, 'docs/disenos/camiones-demo/referencia.json'), 'utf8'),
) as {
  anadidos: { pantalla: string; texto: string; despuesDe: string }[];
  pantallas: Record<string, Pantalla>;
};
const PANTALLAS = new Map(Object.entries(REFERENCIA.pantallas));

/** Lo que la app tiene que decir, en orden: lo aprobado menos lo que quedó fuera con su motivo. */
function aprobado(id: string): string[] {
  const p = PANTALLAS.get(id);
  if (!p) throw new Error(`No está en la referencia: ${id}`);
  const fuera = new Set(p.fuera.map((f) => f.texto));
  const sale = p.textos.filter((x) => !fuera.has(x));
  for (const a of REFERENCIA.anadidos.filter((x) => x.pantalla === id))
    sale.splice(sale.indexOf(a.despuesDe) + 1, 0, a.texto);
  return sale;
}

const t = textosCamiones('es');
const LLEVA = 'Una sala, una nevera y diez cajas';
const DIA = '2026-12-28';
const DE = 'El Vigía';
const A = 'Valencia';
const RUTA = t.deA(DE, A);
const PASOS = PASOS_CAMION.map((p) => nombreDePaso('es', p));
const TITULO_DIA = diaTitulo(DIA, 'es');
const DIAS = `${t.faltan(2)} · ${diaLargo(DIA, 'es')}`;
const VERIFICADO = [MARCA_VERIFICADO.es.titulo, MARCA_VERIFICADO.es.cuerpo];
const LUGARES = [t.recoger, 'El Vigía, Mérida', t.entregar, 'Valencia, Carabobo'];
const VIVO = [t.tuCamion, t.ayuda, ...PASOS];
const RECIBO = [
  ...VIVO,
  t.confirmoPago('Luis'),
  t.recibo,
  t.camion,
  'Camioneta de estacas · Luis',
  t.queSeLlevo,
  LLEVA,
  t.ruta,
  RUTA,
  t.precioAcordado,
  '$180.00',
  t.pago,
  t.pagoConfirmado(true),
  t.quedaEnPedidos,
];
const CHAT = [
  'Luis · Camioneta de estacas',
  LINEA_RESPALDO.es,
  AVISO_CELULAR.es.titulo,
  AVISO_CELULAR.es.cuerpo,
];
const ACUERDO = [t.queSeLleva, LLEVA, t.ruta, RUTA, t.diaDelViaje, TITULO_DIA, t.precio, '$180.00'];
const CUANDO = [
  t.cuandoPagas,
  textoCuandoPaga({ cuandoPaga: 'al_entregar', precio: 18_000, moneda: 'USD' }, 'es'),
];
const camion = (nombre: string, kg: string, on: boolean) => [
  nombre,
  `${t.carga(`Hasta ${kg} kg`)} · ${DE}`,
  on ? t.conectado : t.desconectado,
];
const banner = bannerDeCamiones('es');

/** Lo que dice cada pantalla de la app con los mismos datos de la demostración. */
const APP = new Map<string, string[]>([
  [
    'inicio',
    [
      t.contrataste,
      t.lleva('Luis', LLEVA),
      t.desdeHasta(DE, A),
      ...PASOS,
      DIAS,
      banner.texto,
      banner.titulo,
    ],
  ],
  ['inicio_mas', [banner.texto, banner.titulo]],
  ['inicio_banner_us', [banner.titulo]],
  [
    'ciudades',
    [
      t.titulo,
      t.enQueCiudad,
      nombrePais('VE', 'es').toUpperCase(),
      DE,
      t.ciudadCon('Mérida', 3),
      A,
      t.ciudadCon('Carabobo', 2),
      'Ciudad Guayana',
      t.ciudadCon('Bolívar', 4),
    ],
  ],
  [
    'lista',
    [
      t.titulo,
      t.publicaTitulo,
      t.publicaSub(DE),
      t.publicar,
      t.eligeTu,
      DE,
      A,
      'Ciudad Guayana',
      ...camion('Camión 350 con baranda', '3.500', true),
      ...camion('Camión cava', '5.000', false),
      ...camion('Camioneta de estacas', '1.200', false),
      t.cuantos(3, DE, 1),
    ],
  ],
  [
    'publicar',
    [
      t.pedirUnCamion,
      t.preguntaQue,
      t.siguiente,
      t.preguntaRecoger,
      t.soloElSector,
      t.creditoBarrios,
      t.preguntaEntregar,
      t.preguntaCuando,
      t.hoy,
      t.manana,
      t.otroDia,
      t.horaDe(DE),
      t.cualquierHora,
      t.revisa,
      t.queLlevas,
      LLEVA,
      t.recoger,
      'La Blanca',
      t.entregar,
      'Barrio Rosa Virginia',
      t.diaYHora,
      diaTitulo(DIA, 'es', '08:00'),
      t.siQuieres,
      t.fotos,
      t.tipoDeCamion,
      t.cualquierCamion,
      t.ayudantes,
      t.pisoYAscensor,
      t.puntoDeReferencia,
      t.quienRecibeFila,
      t.pesoYTipo,
      t.contestanLosQueQuieran,
      t.enviarA(3),
    ],
  ],
  [
    'ya_tienes',
    [
      t.yaTienes,
      t.avisadosYPrecios(3, 1),
      t.seguirPedido,
      t.cambiarCarga,
      t.seEnteran,
      t.cerrarCarga,
      t.nadieLoVe,
      t.pedirOtro,
    ],
  ],
  [
    'documentos',
    [
      t.tuCamion,
      t.documentosTitulo,
      lineaDeGuia('mudanza', 'es'),
      t.documentosSub,
      t.datosGuia,
      t.adjuntar(2),
      t.listo,
    ],
  ],
  [
    'publicada',
    [
      t.tuCarga,
      t.avisados(3, DE),
      t.cuandoContesten,
      t.cuandoContestenSub,
      t.queLlevas,
      LLEVA,
      t.ruta,
      RUTA,
      t.diaCorto,
      TITULO_DIA,
      t.cambiarCarga,
      t.siCambiaTodo,
    ],
  ],
  [
    'respuestas',
    [
      t.tuCarga,
      t.contestaron(2),
      `${RUTA} · ${diaLargo(DIA, 'es')}`,
      'Camioneta de estacas',
      t.deQuien('Luis', 'Hasta 1.200 kg'),
      MARCA_VERIFICADO.es.corto,
      `${(4.8).toFixed(1)} · ${t.calificaciones(12)}`,
      '$180.00',
      'Camión cava',
      t.deQuien('Pedro', 'Hasta 5.000 kg'),
      MARCA_VERIFICADO.es.corto,
      '$210.00',
      t.noContesta('Camión 350 con baranda'),
    ],
  ],
  [
    'fichaOn',
    [
      t.titulo,
      'Camión cava',
      `${t.carga('Hasta 5.000 kg')} · ${A}`,
      t.conectado,
      ...VERIFICADO,
      'L',
      'Luis',
      t.conductorDe,
    ],
  ],
  ['pedido', []],
  [
    'fichaOff',
    [
      t.titulo,
      'Camioneta de estacas',
      `${t.carga('Hasta 1.200 kg')} · ${DE}`,
      t.estaDesconectado,
      ...VERIFICADO,
      t.siDesconectado,
      t.avisarle,
    ],
  ],
  [
    'espera',
    [
      t.titulo,
      t.leAvisamos('Luis'),
      t.apenasSeConecte,
      t.apenasSeConecteSub,
      t.leDejamosElAviso,
      'Camioneta de estacas',
      'Luis · El Vigía',
      t.desconectado,
      ...LUGARES,
      t.abrirATodos,
      t.verOtros,
    ],
  ],
  [
    'espera_conectado',
    [
      t.titulo,
      t.seConecto('Luis'),
      t.enLinea,
      t.enLineaSub,
      'Camioneta de estacas',
      'Luis · El Vigía',
      t.conectado,
      ...LUGARES,
      t.abrirATodos,
      t.abrirElChat,
    ],
  ],
  [
    'chat',
    [
      ...CHAT,
      t.acuerdoDe('Luis'),
      ...ACUERDO,
      ...CUANDO,
      t.aceptar,
      t.pedirCambio,
      t.escribe,
      t.enviar,
    ],
  ],
  [
    'chat_acordado',
    [
      ...CHAT,
      t.acordado,
      ...ACUERDO,
      ...CUANDO,
      t.acordadoSub('al_entregar', true),
      t.verFlete,
      t.escribe,
      t.enviar,
    ],
  ],
  [
    'recogida',
    [
      ...VIVO,
      t.yaRecogio('Luis'),
      t.saleDe(LLEVA, DE, A),
      'L',
      'Luis',
      'Camioneta de estacas',
      t.problema,
    ],
  ],
  ['viaje', [...VIVO, t.vaEnCamino, 'L', 'Luis', 'Camioneta de estacas', t.problema]],
  [
    'pago',
    [
      ...VIVO,
      t.entregadaEn(A),
      t.precioCon('Luis'),
      '$180.00',
      t.pagaPor('$180.00'),
      t.banco,
      'Banco de ejemplo',
      t.pagaSub,
      t.problema,
      t.yaPague,
    ],
  ],
  ['recibo', [...RECIBO, t.califica('Luis'), t.problema]],
  [
    'recibo_calificado',
    [...RECIBO, t.calificaste('Luis'), t.tambienTeCalifico('Luis', 5), t.problema],
  ],
]);

const leer = (n: string) => readFileSync(join(__dirname, n), 'utf8');
/** Cada marca aparece después de la anterior. */
function enOrden(codigo: string, marcas: string[]) {
  let desde = 0;
  for (const m of marcas) {
    const i = codigo.indexOf(m, desde);
    expect(i, `Falta o cambió de lugar: ${m}`).toBeGreaterThanOrEqual(0);
    desde = i + m.length;
  }
}
const trozo = (codigo: string, desde: string, hasta?: string) => {
  const i = codigo.indexOf(desde);
  expect(i, desde).toBeGreaterThanOrEqual(0);
  return codigo.slice(i, hasta ? codigo.indexOf(hasta, i) : undefined);
};

describe('C-CAMIONES-DISENO-APROBADO · los textos son los de la demostración', () => {
  it('ninguna pantalla del cliente se queda sin comparar, y lo que quedó fuera dice por qué', () => {
    const suyas = [...PANTALLAS].filter(([, p]) => p.app === 'cliente').map(([id]) => id);
    expect([...APP.keys()].sort()).toEqual(suyas.sort());
    for (const [id, p] of PANTALLAS)
      for (const f of p.fuera) expect(f.motivo.length, `${id}: ${f.texto}`).toBeGreaterThan(15);
  });

  it.each([...APP.keys()])('%s: mismas palabras y mismo orden', (id) => {
    expect(APP.get(id)).toEqual(aprobado(id));
  });

  it('de las frases a medias sale la parte que ya es verdad', () => {
    expect(PANTALLAS.get('ciudades')?.enSuLugar).toEqual([t.enQueCiudadSub]);
  });
});

describe('C-CAMIONES-DISENO-APROBADO · las piezas de cada pantalla, en su orden', () => {
  it('ciudades y lista', () => {
    const f = leer('PantallaCamiones.tsx');
    enOrden(f, [
      '{t.enQueCiudad}',
      '{t.enQueCiudadSub}',
      'nombrePais(',
      'location-outline',
      'c.nombre',
      't.ciudadCon(',
    ]);
    enOrden(trozo(f, 'testID="camiones-publica"'), [
      '{t.publicaTitulo}',
      't.publicaSub(',
      'texto={t.publicar}',
      '{t.eligeTu}',
      'testID="camiones-cambiar-ciudad"',
      'testID={`camiones-camion-${c.id}`}',
      '<FotoCamion',
      '{c.nombre}',
      't.carga(c.capacidad)',
      '<EstadoConexion',
      't.cuantos(',
    ]);
  });

  it('la ficha del camión', () => {
    const f = leer('PantallaCamion.tsx');
    // C-CAMIONES-GALERIA: con fotos se deslizan y se abren en grande; sin fotos, el dibujo de siempre.
    enOrden(f, ['camion.fotos?.length ?', '<TiraDeFotos', 'alTocar={setGrande}', '<FotoCamion']);
    enOrden(trozo(f, '<FotoCamion'), [
      '{camion.nombre}',
      't.carga(',
      '<EstadoConexion',
      'testID="camiones-aviso-desconectado"',
      '<MarcaVerificado idioma={idioma} entera',
      '{camion.rotc ? <MarcaRotc',
      '<TarjetaConductor',
      't.siDesconectado',
    ]);
    expect(f).toContain('texto={camion.conectado ? t.pedirEste : t.avisarle}');
  });

  // C-CAMIONES-ASISTENTE: la lámina que aprobó Richard el 27 dic 2026.
  it('pedir un camión: cuatro preguntas, el resumen y lo opcional en su orden', () => {
    const f = leer('PantallaPublicar.tsx');
    enOrden(f, ['<Progreso', '<PreguntaQue', '<PreguntaLugar', '<PreguntaCuando', '<ResumenCarga']);
    enOrden(f, ['? t.guardarCambios', '? t.avisarle', ': t.enviarA(']);
    enOrden(leer('ResumenCarga.tsx'), [
      "['fotos', t.fotos]",
      "['tipo', t.tipoDeCamion]",
      "['ayudantes', t.ayudantes]",
      "['pisos', t.pisoYAscensor]",
      "['referencia', t.puntoDeReferencia]",
      "['recibe', t.quienRecibeFila]",
      "['peso', t.pesoYTipo]",
    ]);
    const p = leer('PreguntasCarga.tsx');
    enOrden(p, [
      'etiqueta={t.queLlevas}',
      '<CampoDireccion',
      '{t.soloElSector}',
      '{t.creditoBarrios}',
    ]);
    enOrden(p, [
      'texto: t.hoy',
      'texto: t.manana',
      'texto: t.otroDia',
      '<CampoHora',
      'texto: t.cualquierHora',
    ]);
  });

  it('los documentos: título, para quién son, los que hay, adjuntar y «Listo»', () => {
    const f = leer('PantallaDocumentos.tsx');
    expect(f).toContain('texto={t.listo}');
    enOrden(trozo(f, '{t.documentosTitulo}'), [
      '{linea}',
      '{t.documentosSub}',
      '<DatosDeLaGuia',
      '<FilasDeDocumentos',
      'secundario',
      'texto={t.adjuntar(hay)}',
    ]);
  });

  it('la carga publicada, la espera y los precios que contestaron', () => {
    const f = leer('PantallaCarga.tsx');
    enOrden(f, [
      'texto={t.abrirElChat}',
      'secundario',
      'texto={t.verOtros}',
      // «Cambiar el día, la hora o la ruta»: botón con borde en el pie, como en la demostración.
      'secundario',
      'texto={t.cambiarCarga}',
    ]);
    enOrden(trozo(f, '<AvisoVerde'), [
      't.cuandoContesten',
      't.cuandoContestenSub',
      'testID="camiones-escribirle-avisado"',
      '<EstadoConexion',
      '<Ruta ',
      't.contestaron(',
      'testID="camiones-carga-resumen"',
      '[t.queLlevas,',
      '[t.ruta,',
      '[t.diaCorto,',
      '<FotoCamion camion={r.camion}',
      '{r.camion.nombre}',
      't.deQuien(',
      '<MarcaVerificado',
      '<Estrellas ',
      'testID={`camiones-precio-${r.conductorId}`}',
      't.noContesta(',
    ]);
  });

  it('el chat: respaldo, mensajes, aviso amarillo, acuerdo y la barra de escribir', () => {
    const f = leer('PantallaChat.tsx');
    enOrden(trozo(f, 'shield-checkmark-outline'), [
      'testID="camiones-respaldo"',
      '<ScrollView',
      'm.avisoCelular ?',
      '{aviso.titulo}',
      '{aviso.cuerpo}',
    ]);
    enOrden(trozo(f, '{t.acuerdoDe('), ['<ResumenAcuerdo', 'texto={t.aceptar}', '{t.pedirCambio}']);
    enOrden(trozo(f, '<Caja verde testID="camiones-acordado"'), [
      '{t.acordado}',
      '<ResumenAcuerdo',
      't.acordadoSub',
      't.verFlete',
    ]);
    // «Enviar» va en verde y «Aceptar precio» en el rojo del botón principal.
    expect(trozo(f, 'testID="camiones-chat-enviar"', '</Pressable>')).toContain('COLOR.exito');
    expect(f).not.toMatch(/<Boton\s+(?:exito|secundario)\s+texto=\{t\.aceptar\}/);
    enOrden(trozo(leer('piezas.tsx'), 'export function ResumenAcuerdo'), [
      '[t.queSeLleva,',
      '[t.ruta,',
      '[t.diaDelViaje,',
      '[t.precio,',
      '[t.cuandoPagas,',
    ]);
  });

  it('la tarjeta del inicio y «Tu camión» paso a paso, hasta el recibo y las estrellas', () => {
    const f = leer('TarjetaViva.tsx');
    enOrden(trozo(f, 'export function TarjetaViva', 'export function PantallaFlete'), [
      '{t.contrataste}',
      't.lleva(',
      't.desdeHasta(',
      '<FranjaPasos',
      '<DiasQueFaltan',
    ]);
    const flete = trozo(f, 'export function PantallaFlete', 'export function ReciboDelViaje');
    expect(flete).toContain('titulo={t.tuCamion}');
    expect(flete).toContain('texto={t.yaPague}');
    enOrden(trozo(flete, '<FranjaPasos'), [
      '<DiasQueFaltan',
      't.yaRecogio(',
      't.vaEnCamino',
      "paso === 'contratado' ? pago",
      't.saleDe(',
      '<FotoRecogida',
      "paso === 'recogida' || paso === 'en_viaje' ? pago",
      't.entregadaEn(',
      't.precioCon(',
      '{pago}',
      '<ReciboDelViaje',
      '<Calificar',
      't.tambienTeCalifico(',
      '<TarjetaConductor',
      '<LlamadaPorApp',
      '<ProblemaDelFlete',
    ]);
    // C-CAMIONES-CUANDO-PAGA: los datos, con el monto de ESE pago, igual al cargar que al entregar.
    enOrden(trozo(f, 'function PagoDelFlete'), ['t.pagaPor(', '<Renglones', '{t.pagaSub}']);
    expect([t.pagaPor('$90.00'), t.banco, 'Banco de ejemplo', t.pagaSub, t.yaPague]).toEqual(
      REFERENCIA.anadidos.filter((x) => x.pantalla === 'recogidaPago').map((x) => x.texto),
    );
    enOrden(trozo(f, 'export function ReciboDelViaje'), [
      't.confirmoPago(',
      '{t.recibo}',
      '[t.camion,',
      '[t.queSeLlevo,',
      '[t.ruta,',
      '[t.precioAcordado,',
      '[t.pago,',
      '{t.quedaEnPedidos}',
      't.califica(nombre)',
      'nombre="star"',
    ]);
  });

  it('la franja: cinco barras con su nombre debajo y la de ahora que late', () => {
    const f = trozo(leer('piezas.tsx'), 'export function FranjaPasos', 'export function DiasQue');
    enOrden(f, ['PASOS_CAMION.map(', '<BarraQueLate', '{nombreDePaso(idioma, p)}']);
    const m = readFileSync(join(RAIZ, 'packages/movil/src/movimiento.tsx'), 'utf8');
    const late = trozo(m, 'export function BarraQueLate');
    // El ritmo de la demostración: de 1 a 0,35 y vuelve en 1,2 s; quieta con «reducir movimiento».
    expect(late).toContain('a(0.35), a(1)');
    expect(late).toContain('duration: 600');
    expect(late).toMatch(/if \(reducir\) \{\s+opacidad\.setValue\(1\);\s+return;/);
  });

  it('donde la demostración tiene un dibujo va la foto real del camión', () => {
    const f = trozo(leer('piezas.tsx'), 'export function FotoCamion', 'export function EstadoCon');
    expect(f).toContain('camion.foto');
  });
});
