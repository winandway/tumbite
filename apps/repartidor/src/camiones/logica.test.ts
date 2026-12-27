import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PASOS_CAMION, type PasoCamion } from '@tumbite/compartido';
import {
  pesoEscrito,
  type AcuerdoMio,
  type CargaParaMi,
  type FichaDeCamion,
  type RespuestaCargas,
  type RespuestaFicha,
  SIN_VISTAS,
  TOPE_VISTAS,
  acuerdoInicial,
  avisoDelProblema,
  botonDelPagoAlCargar,
  botonDelPaso,
  camionesQuePueden,
  cargasQueSaltan,
  conPrimera,
  destinoDelAviso,
  esperaAlViaje,
  diaCorto,
  diaLargo,
  entradaDe,
  esAvisoDeCargaNueva,
  faltaSaldo,
  fleteElMismoDia,
  franja,
  hojaPuedeSaltar,
  hoyEnCiudad,
  hoyLocal,
  juntarHoja,
  leerVistas,
  perdidasNuevas,
  porcentajeDe,
  seCancela,
  sumarVistas,
  textoDias,
  detalleDeRuta,
} from './logica';
import { TEXTOS_CAMIONES } from './textos';

// C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. Lo que Driver decide en Camiones.
const flete = (paso: PasoCamion | null, estado: AcuerdoMio['estado'] = 'aceptado') => ({
  estado,
  paso,
  cliente: 'Ana',
});

describe('C-CAMIONES-CLASIFICADOS: un solo botón por paso', () => {
  it('cada paso lleva al siguiente, con su texto y su ruta', () => {
    const b = PASOS_CAMION.map((p) => botonDelPaso(flete(p), 'es'));
    expect(b.map((x) => x?.texto ?? null)).toEqual([
      'Ya recogí la carga',
      'Salí de viaje',
      'Entregué la carga',
      'Recibí el pago de Ana',
      null,
    ]);
    expect(b.map((x) => x?.ruta ?? null)).toEqual([
      'recogida',
      'en-viaje',
      'entregado',
      'pago-recibido',
      null,
    ]);
    expect(botonDelPaso(flete('contratado'), 'en')?.texto).toBe('I picked up the load');
  });
  it('sin aceptar todavía, no hay botón de paso', () => {
    expect(botonDelPaso(flete(null, 'propuesto'), 'es')).toBeNull();
    expect(botonDelPaso(flete('contratado', 'cancelado'), 'es')).toBeNull();
  });
  it('se cancela solo antes de recoger', () => {
    expect(PASOS_CAMION.filter((p) => seCancela(flete(p)))).toEqual(['contratado']);
    expect(seCancela(flete(null, 'propuesto'))).toBe(true);
    expect(seCancela(flete(null, 'cambio_pedido'))).toBe(true);
  });
});

describe('C-CAMIONES-CLASIFICADOS: la franja y los días', () => {
  it('cinco pasos con nombre, los cumplidos hechos y uno solo actual', () => {
    const f = franja('en_viaje', 'es');
    expect(f.map((p) => p.nombre)).toEqual([
      'Contratado',
      'Carga recogida',
      'En viaje',
      'Entregado',
      'Pagado',
    ]);
    expect(f.map((p) => p.hecho)).toEqual([true, true, true, false, false]);
    expect(f.filter((p) => p.actual).map((p) => p.paso)).toEqual(['en_viaje']);
    expect(franja(null, 'en').some((p) => p.hecho)).toBe(false);
  });
  it('los días que faltan, en palabras; pasado el día no dice nada', () => {
    expect(textoDias('2026-12-28', '2026-12-26', 'es')).toBe('Faltan 2 días para el viaje');
    expect(textoDias('2026-12-27', '2026-12-26', 'es')).toBe('El viaje es mañana');
    expect(textoDias('2026-12-26', '2026-12-26', 'en')).toBe('The trip is today');
    expect(textoDias('2026-12-25', '2026-12-26', 'es')).toBe('');
    expect(textoDias('', '2026-12-26', 'es')).toBe('');
  });
  it('el día en cada idioma y el de hoy según el teléfono', () => {
    expect(diaCorto('2026-12-28', 'es')).toBe('lun 28 dic');
    expect(diaCorto('2026-12-28', 'en')).toBe('Mon, Dec 28');
    expect(diaLargo('2026-12-28', 'es')).toBe('lunes 28 de diciembre');
    expect(diaLargo('2026-12-28', 'en')).toBe('Monday, December 28');
    expect(hoyLocal(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    // Manda la ciudad de recogida: en Caracas todavía es el día 5.
    const noche = new Date('2026-01-06T03:30:00Z');
    expect(hoyEnCiudad('America/Caracas', noche)).toBe('2026-01-05');
    expect(hoyEnCiudad('Europe/Madrid', noche)).toBe('2026-01-06');
    expect(hoyEnCiudad('No/Existe', noche)).toBe(hoyLocal(noche));
  });
});

describe('C-CAMIONES-CLASIFICADOS: saldo, acuerdo, avisos y entrada', () => {
  it('ofrece recargar solo si lo que falta es saldo', () => {
    expect(faltaSaldo({ estado: 409, campo: 'saldo', message: 'x' })).toBe(true);
    expect(
      faltaSaldo({ estado: 409, message: 'Tienes pendiente la comisión. Recarga tu saldo.' }),
    ).toBe(true);
    expect(
      faltaSaldo({ estado: 409, message: 'You have a pending fee. Top up your balance.' }),
    ).toBe(true);
    expect(faltaSaldo({ estado: 409, message: 'Esa carga ya no está abierta.' })).toBe(false);
    expect(faltaSaldo({ estado: 422, message: 'saldo' })).toBe(false);
  });

  const carga = {
    id: 'c1',
    queLleva: 'Nevera',
    recoger: 'Calle 1',
    entregar: 'Calle 2',
    dia: '2026-12-28',
    estado: 'abierta',
  };
  it('C-CAMIONES-CUANDO-PAGA: confirma el pago al cargar aparte, y antes que el de la entrega', () => {
    const base = {
      estado: 'aceptado',
      cliente: 'Ana',
      precio: 18_000,
      moneda: 'USD',
      cuandoPaga: 'mitad',
      pagoCarga: { avisado: false, confirmado: false },
      pagoAvisado: false,
    } as const;
    const extra = (paso: PasoCamion) => botonDelPagoAlCargar({ ...base, paso }, 'es');
    expect(extra('contratado')).toBeNull();
    expect(extra('recogida')).toEqual({
      ruta: 'pago-carga-recibido',
      texto: 'Recibí $90.00 de Ana',
    });
    expect(botonDelPaso({ ...base, paso: 'recogida' }, 'es')?.ruta).toBe('en-viaje');
    expect(botonDelPaso({ ...base, paso: 'entregado' }, 'es')?.ruta).toBe('pago-carga-recibido');
    const ya = { ...base, pagoCarga: { avisado: false, confirmado: true } };
    // La otra mitad también dice su monto: un segundo toque no la confirma sin verlo.
    expect(botonDelPaso({ ...ya, paso: 'entregado' }, 'es')).toMatchObject({
      ruta: 'pago-recibido',
      texto: 'Recibí $90.00 de Ana',
    });
    expect(botonDelPagoAlCargar({ ...ya, paso: 'en_viaje' }, 'es')).toBeNull();
  });

  it('la tarjeta sale llena con la carga y su precio, o con el que pidió el cliente', () => {
    expect(acuerdoInicial(carga, null, 18_000, 'USD')).toMatchObject({
      queLleva: 'Nevera',
      dia: '2026-12-28',
      cuandoPaga: 'al_entregar',
    });
    const precioDe = (a: Partial<AcuerdoMio> | null) =>
      Number(acuerdoInicial(carga, a as AcuerdoMio | null, 18_000, 'USD').precio);
    expect(precioDe(null)).toBe(180);
    const base = { ...carga, moneda: 'USD', precio: 17_000, cuandoPaga: 'mitad' as const };
    expect(
      acuerdoInicial(carga, { ...base, estado: 'propuesto' } as AcuerdoMio, 1, 'USD'),
    ).toMatchObject({ cuandoPaga: 'mitad' });
    expect(precioDe({ ...base, estado: 'propuesto', cambio: null })).toBe(170);
    expect(
      precioDe({ ...base, estado: 'cambio_pedido', cambio: { precio: 15_000, nota: '' } }),
    ).toBe(150);
    // Un acuerdo cancelado no se arrastra al nuevo.
    expect(precioDe({ ...base, estado: 'cancelado', cambio: null })).toBe(180);
  });

  it('cada aviso abre su carga, su chat o su flete; los demás no son de Camiones', () => {
    expect(destinoDelAviso({ tipo: 'camiones_carga', cargaId: 'c1' })).toEqual({
      seccion: 'cargas',
      cargaId: 'c1',
    });
    for (const tipo of ['camiones_mensaje', 'camiones_respuesta'])
      expect(destinoDelAviso({ tipo, cargaId: 'c1' })).toMatchObject({ cargaId: 'c1', chat: true });
    expect(
      destinoDelAviso({ tipo: 'camiones_acuerdo', cargaId: 'c1', acuerdoId: 'a1' }),
    ).toMatchObject({ seccion: 'fletes', acuerdoId: 'a1' });
    // La que ya tomó otro y la que cambió, a su carga; el atraso, a su flete.
    for (const tipo of ['camiones_tomada', 'camiones_cambio'])
      expect(destinoDelAviso({ tipo, cargaId: 'c1' })).toEqual({
        seccion: 'cargas',
        cargaId: 'c1',
      });
    expect(
      destinoDelAviso({ tipo: 'camiones_atraso', cargaId: 'c1', acuerdoId: 'a1' }),
    ).toMatchObject({ seccion: 'fletes', acuerdoId: 'a1' });
    // Le falta saldo: su flete, con el botón de recargar a la vista.
    expect(
      destinoDelAviso({ tipo: 'camiones_saldo', cargaId: 'c1', acuerdoId: 'a1' }),
    ).toMatchObject({ seccion: 'fletes', acuerdoId: 'a1', faltaSaldo: true });
    expect(destinoDelAviso({ tipo: 'viaje' })).toBeNull();
  });

  const ficha = (camiones: { estado: string; visible: boolean }[], abierto = true) =>
    ({ zona: null, abierto, camiones }) as unknown as RespuestaFicha;
  const cargas = (r: Partial<RespuestaCargas>) =>
    ({ abierto: true, camion: {}, cargas: [], ...r }) as unknown as RespuestaCargas;
  it('la entrada sale con camión aprobado y ciudad abierta', () => {
    const uno = [{ estado: 'aprobado', visible: true }];
    expect(
      entradaDe(ficha(uno), cargas({ cargas: [{ sinLeer: 2 }, { sinLeer: 1 }] as CargaParaMi[] })),
    ).toEqual({ cargas: 2, sinLeer: 3 });
    expect(entradaDe(ficha([]), null)).toBeNull();
    expect(entradaDe(ficha([{ estado: 'pendiente', visible: true }]), null)).toBeNull();
    expect(entradaDe(ficha(uno, false), cargas({}))).toBeNull();
    expect(entradaDe(ficha(uno), cargas({ camion: null }))).toBeNull();
  });
  it('con un flete en curso la entrada sigue aunque el equipo cierre la ciudad', () => {
    const uno = [{ estado: 'aprobado' as const, visible: true }];
    expect(entradaDe({ ...ficha(uno, false), fletesVivos: true }, null)).toEqual({
      cargas: 0,
      sinLeer: 0,
    });
    expect(entradaDe({ ...ficha(uno, false), fletesVivos: false }, null)).toBeNull();
  });
  it('si ocultó su camión, la entrada sigue: es por donde lo vuelve a mostrar', () => {
    expect(entradaDe(ficha([{ estado: 'aprobado', visible: false }]), null)).toEqual({
      cargas: 0,
      sinLeer: 0,
    });
  });
  it('la carga del aviso va primero, sin perder ninguna', () => {
    const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as CargaParaMi[];
    expect(conPrimera(l, 'c').map((c) => c.id)).toEqual(['c', 'a', 'b']);
    expect(conPrimera(l, 'z')).toEqual(l);
  });
  it('el porcentaje de la comisión solo se dice si sale entero', () => {
    expect(porcentajeDe({ precio: 18_000, comision: 2_700, ganancia: 15_300 })).toBe(15);
    expect(porcentajeDe({ precio: 1_005, comision: 151, ganancia: 854 })).toBe(15);
    expect(porcentajeDe({ precio: 18_000, comision: 2_800, ganancia: 15_200 })).toBeNull();
    expect(porcentajeDe({ precio: 0, comision: 0, ganancia: 0 })).toBeNull();
  });
  it('los dos idiomas tienen los mismos textos', () => {
    expect(Object.keys(TEXTOS_CAMIONES.en)).toEqual(Object.keys(TEXTOS_CAMIONES.es));
  });
});

describe('C-CAMIONES-CLASIFICADOS: cómo se conecta en Driver', () => {
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('se entra desde el inicio y desde Cuenta, solo con la entrada; el aviso y la recarga llevan a su sitio', () => {
    expect(inicio).toMatch(
      /entradaCamiones && !estado\?\.activo \? \(\s+<ListaDriver testID="inicio-camiones"/,
    );
    expect(inicio).toMatch(/camiones=\{\s+entradaCamiones \? \(/);
    expect(inicio).toMatch(/destinoDelAviso\(d\);\s+if \(camiones\) \{/);
    // Recargar la comisión abre el saldo de los viajes, no las ganancias.
    expect(inicio).toMatch(
      /<Camiones[\s\S]{0,300}alRecargar=\{(?:\(\) => verSaldoViajes\(\)|verSaldoViajes)\}/,
    );
  });
});

describe('C-CAMIONES-CLASIFICADOS: la hoja «Cargas para tu camión»', () => {
  const carga = (id: string, contestada = false) =>
    ({
      id,
      miRespuesta: contestada ? { precio: 1, comision: 0, ganancia: 1 } : null,
    }) as unknown as CargaParaMi;
  const perdida = (id: string) => ({
    id,
    recoger: 'Valencia',
    entregar: 'Valera',
    motivo: 'tomada' as const,
    cuando: '',
  });
  const ids = (l: readonly { id: string }[]) => l.map((x) => x.id);

  it('salta cada carga sin contestar, una sola vez', () => {
    const l = [carga('a'), carga('b', true), carga('c')];
    expect(ids(cargasQueSaltan(l, SIN_VISTAS))).toEqual(['a', 'c']);
    const vistas = sumarVistas(SIN_VISTAS, ['a'], []);
    expect(ids(cargasQueSaltan(l, vistas))).toEqual(['c']);
    expect(cargasQueSaltan(l, sumarVistas(vistas, ['c'], []))).toEqual([]);
  });
  it('lo perdido se cuenta una vez, tres como mucho, y nunca de una carga que ya vio', () => {
    const l = ['a', 'b', 'c', 'd'].map(perdida);
    expect(ids(perdidasNuevas(l, SIN_VISTAS))).toEqual(['a', 'b', 'c']);
    expect(ids(perdidasNuevas(l, sumarVistas(SIN_VISTAS, [], ['a', 'b'])))).toEqual(['c', 'd']);
    // Le saltó y no contestó: no es cierto que «no estaba conectado».
    expect(ids(perdidasNuevas(l, sumarVistas(SIN_VISTAS, ['a'], [])))).toEqual(['b', 'c', 'd']);
    // El precio que mandó y ya venció sí se le dice, aunque haya visto la carga; y una sola vez.
    const mia = { ...perdida('m'), miPrecio: 18_000, moneda: 'USD' };
    expect(ids(perdidasNuevas([mia], sumarVistas(SIN_VISTAS, ['m'], [])))).toEqual(['m']);
    expect(perdidasNuevas([mia], sumarVistas(SIN_VISTAS, ['m'], ['m']))).toEqual([]);
    expect(perdidasNuevas(undefined, SIN_VISTAS)).toEqual([]);
  });
  it('lo recuerda el teléfono: se lee de vuelta, no crece sin fin y aguanta un dato roto', () => {
    const v = sumarVistas(sumarVistas(SIN_VISTAS, ['a'], ['p']), ['a', 'b'], ['p']);
    expect(v).toEqual({ cargas: ['a', 'b'], perdidas: ['p'] });
    expect(leerVistas(JSON.stringify(v))).toEqual(v);
    for (const roto of [null, '', '{', '[]', '{"cargas":3}', '{"cargas":[1,"a"]}'])
      expect(leerVistas(roto).perdidas).toEqual([]);
    const muchas = Array.from({ length: TOPE_VISTAS + 5 }, (_, i) => `x${i}`);
    const lleno = sumarVistas(SIN_VISTAS, muchas, []);
    expect(lleno.cargas).toHaveLength(TOPE_VISTAS);
    expect(lleno.cargas.at(-1)).toBe(`x${TOPE_VISTAS + 4}`);
  });
  it('nunca encima de un viaje, una oferta ni otra hoja; solo en el inicio', () => {
    const libre = { enInicio: true, ocupado: false, otraHoja: false };
    expect(hojaPuedeSaltar(libre)).toBe(true);
    expect(hojaPuedeSaltar({ ...libre, ocupado: true })).toBe(false);
    expect(hojaPuedeSaltar({ ...libre, otraHoja: true })).toBe(false);
    expect(hojaPuedeSaltar({ ...libre, enInicio: false })).toBe(false);
  });
  it('si un viaje la interrumpió, al volver sigue con lo que aún está abierto y suma lo nuevo', () => {
    const antes = { cargas: [carga('a'), carga('b')], perdidas: [perdida('p')] };
    const abiertas = [carga('c'), carga('b', true)];
    const h = juntarHoja(antes, abiertas, { cargas: [carga('c')], perdidas: [perdida('p')] });
    expect(ids(h.cargas)).toEqual(['b', 'c']);
    expect(h.cargas[0]?.miRespuesta).not.toBeNull();
    expect(ids(h.perdidas)).toEqual(['p']);
    // La que acaba de perderse sale de «abiertas» y no queda dos veces.
    expect(juntarHoja(null, [], { cargas: [], perdidas: [] })).toEqual({
      cargas: [],
      perdidas: [],
    });
  });
  it('en vivo solo la trae el aviso de una carga', () => {
    expect(esAvisoDeCargaNueva({ tipo: 'camiones_carga', cargaId: 'c1' })).toBe(true);
    expect(esAvisoDeCargaNueva({ tipo: 'camiones_mensaje' })).toBe(false);
    expect(esAvisoDeCargaNueva(null)).toBe(false);
  });
});

describe('C-CAMIONES-CLASIFICADOS: dos camiones, el mismo día y los problemas', () => {
  const camion = (vehiculoId: string, x: Partial<FichaDeCamion> = {}) =>
    ({
      vehiculoId,
      estado: 'aprobado',
      visible: true,
      carroceria: 'camion_350',
      capacidadKg: 0,
      ...x,
    }) as FichaDeCamion;
  it('escoge solo entre los aprobados, a la vista y que pueden con el peso', () => {
    const l = [
      camion('grande', { capacidadKg: 8_000 }),
      camion('chico', { capacidadKg: 900 }),
      camion('pendiente', { estado: 'pendiente', capacidadKg: 9_000 }),
      camion('oculto', { visible: false, capacidadKg: 9_000 }),
    ];
    expect(camionesQuePueden(l, 5_000).map((c) => c.vehiculoId)).toEqual(['grande']);
    // Sin peso caben los dos; sin kilos declarados valen los de su carrocería.
    expect(camionesQuePueden(l, null).map((c) => c.vehiculoId)).toEqual(['grande', 'chico']);
    expect(camionesQuePueden([camion('x')], 1)).toHaveLength(1);
    expect(camionesQuePueden([camion('x')], 60_000)).toEqual([]);
  });
  const uno = (x: Partial<AcuerdoMio>) =>
    ({
      cargaId: 'c1',
      estado: 'aceptado',
      paso: 'contratado',
      dia: '2026-12-28',
      ...x,
    }) as AcuerdoMio;
  it('avisa si ya tiene un flete contratado ese día, sin contar el de la misma carga ni el entregado', () => {
    const dia = '2026-12-28';
    expect(fleteElMismoDia([uno({})], dia, 'c2')).toBe(true);
    expect(fleteElMismoDia([uno({ paso: 'en_viaje' })], dia, 'c2')).toBe(true);
    expect(fleteElMismoDia([uno({})], dia, 'c1')).toBe(false);
    expect(fleteElMismoDia([uno({})], '2026-12-29', 'c2')).toBe(false);
    expect(fleteElMismoDia([uno({ paso: 'entregado' })], dia, 'c2')).toBe(false);
    expect(fleteElMismoDia([uno({ estado: 'propuesto', paso: null })], dia, 'c2')).toBe(false);
  });
  it('un problema se puede contar en todos los pasos; en disputa manda la revisión', () => {
    const p = (de: 'cliente' | 'conductor') => ({ texto: 'x', de, creadoEn: '' });
    for (const paso of PASOS_CAMION) expect(avisoDelProblema(uno({ paso }))).toBe('contar');
    expect(avisoDelProblema(uno({ problema: p('conductor') }))).toBe('recibido');
    expect(avisoDelProblema(uno({ problema: p('cliente') }))).toBe('del_cliente');
    expect(avisoDelProblema(uno({ problema: p('conductor'), enDisputa: true }))).toBe('disputa');
    expect(avisoDelProblema(uno({ estado: 'propuesto', paso: null }))).toBeNull();
  });
});

describe('C-CAMIONES-CLASIFICADOS: dónde salta la hoja en Driver', () => {
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  const i = inicio.indexOf('useHojaCargas({');
  const llamada = inicio.slice(i, inicio.indexOf('});', i));
  it('mira el viaje, la oferta, el pedido, el bloque de Flex y las demás hojas', () => {
    expect(i).toBeGreaterThan(0);
    for (const x of [
      'viajeActivo',
      'viajePerdido',
      'estado?.activo',
      'hayOfertaAVista',
      'enBloque',
      'cierreAbierto',
      'hojaSinAvisos.abierta',
      'bateria.ver',
      'pantallaCompleta.ver',
      'timbre.fase',
      "hojaLugar !== 'cerrada'",
      'hayQueMostrarAvisoIa(papeles.v)',
      'ubicacionLider.preguntar',
      'hojaDestino',
    ])
      expect(llamada, x).toContain(x);
    expect(inicio).toMatch(/<HojaCargas\s+hoja=\{hojaCargas\}/);
  });
});

describe('un aviso de carga tocado en medio de un viaje', () => {
  it('una carga nueva espera a que termine el viaje; un mensaje o un flete sí se abre', () => {
    const de = (tipo: string) => destinoDelAviso({ tipo, cargaId: 'c1', acuerdoId: 'a1' });
    for (const tipo of ['camiones_carga', 'camiones_tomada', 'camiones_cambio'])
      expect(esperaAlViaje(de(tipo)!)).toBe(true);
    for (const tipo of [
      'camiones_mensaje',
      'camiones_acuerdo',
      'camiones_atraso',
      'camiones_saldo',
    ])
      expect(esperaAlViaje(de(tipo)!)).toBe(false);
  });
});

describe('C-CAMIONES-CLASIFICADOS: la capacidad en la unidad de quien la escribe', () => {
  it('en inglés la casilla pide libras y al servidor le llegan kilos', () => {
    const f = readFileSync(join(import.meta.dirname, 'MiAviso.tsx'), 'utf8');
    expect(f).toMatch(/const kilos = kilosDe\([^;]+, unidad\);/);
    expect(f).toContain('capacidad: escrita(c.capacidadKg)');
    expect(TEXTOS_CAMIONES.en.capacidad).toContain('pounds');
    expect(TEXTOS_CAMIONES.en.capacidadMala).toContain('pounds');
    expect(TEXTOS_CAMIONES.es.capacidad).toContain('kilos');
    expect(pesoEscrito(2_722, 'en')).toBe('About 6,000 lb');
    expect(pesoEscrito(2_722, 'es')).toBe('Unos 2.722 kg');
  });
});

describe('C-CAMIONES-SOLO-SECTOR: lo que va debajo del título de la hoja', () => {
  const t = {
    deA: (a: string, b: string) => `${a} a ${b}`,
    kilometros: (km: number) => `${km} km`,
  };
  const c = { recoger: 'La Blanca, El Vigía', entregar: 'Centro, Valencia' };
  it('los sectores si el título solo dice las ciudades, y la distancia si se sabe', () => {
    const lejos = { ...c, ciudadRecoger: 'El Vigía', ciudadEntregar: 'Valencia' };
    expect(detalleDeRuta({ ...lejos, km: 312 }, t)).toBe(
      'La Blanca, El Vigía a Centro, Valencia · 312 km',
    );
    expect(detalleDeRuta(lejos, t)).toBe('La Blanca, El Vigía a Centro, Valencia');
    // En la misma ciudad el título ya los lleva.
    const cerca = { ...c, ciudadRecoger: 'El Vigía', ciudadEntregar: 'El Vigía' };
    expect(detalleDeRuta({ ...cerca, km: 4 }, t)).toBe('4 km');
    expect(detalleDeRuta(cerca, t)).toBe('');
  });
});
