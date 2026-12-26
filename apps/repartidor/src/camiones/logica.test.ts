import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PASOS_CAMION, type PasoCamion } from '@tumbite/compartido';
import {
  type AcuerdoMio,
  type CargaParaMi,
  type RespuestaCargas,
  type RespuestaFicha,
  acuerdoInicial,
  botonDelPaso,
  conPrimera,
  destinoDelAviso,
  diaCorto,
  diaLargo,
  entradaDe,
  faltaSaldo,
  franja,
  hoyLocal,
  porcentajeDe,
  seCancela,
  textoDias,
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
  it('la tarjeta sale llena con la carga y su precio, o con el que pidió el cliente', () => {
    expect(acuerdoInicial(carga, null, 18_000, 'USD')).toMatchObject({
      queLleva: 'Nevera',
      dia: '2026-12-28',
      adelanto: '',
    });
    const precioDe = (a: Partial<AcuerdoMio> | null) =>
      Number(acuerdoInicial(carga, a as AcuerdoMio | null, 18_000, 'USD').precio);
    expect(precioDe(null)).toBe(180);
    const base = { ...carga, moneda: 'USD', precio: 17_000, adelanto: 5_000 };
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
