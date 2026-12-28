import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type AcuerdoDeCamion, textoValeHasta } from '@tumbite/compartido';
import {
  diaVale,
  fletePagado,
  hoyEn,
  lugaresAlGuardar,
  seVeEnTusCargas,
  tusCargas,
} from './logica';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela, visible desde cualquier país. Los casos de
 * docs/SIMULACION-CAMIONES.md que se cierran en la app del cliente.
 */
const leer = (n: string) => readFileSync(join(__dirname, n), 'utf8');
const acuerdo = (x: Partial<AcuerdoDeCamion> = {}): AcuerdoDeCamion => ({
  id: 'a1',
  cargaId: 'g1',
  estado: 'propuesto',
  queLleva: 'Una sala',
  recoger: 'A',
  entregar: 'B',
  dia: '2026-12-28',
  precio: 18_000,
  moneda: 'USD',
  cuandoPaga: 'al_entregar',
  pagoCarga: { avisado: false, confirmado: false },
  paso: null,
  pasos: {},
  pagoAvisado: false,
  fotoRecogida: '',
  conductor: 'Luis',
  cliente: 'Ana',
  camion: 'Camión cava',
  ...x,
});

describe('caso 3 · el día se cuenta en la hora de la ciudad de recogida, no en la del teléfono', () => {
  // 11:30 de la noche del 26 en Michigan: en Venezuela ya es 27. En Madrid ya son las 5:30 del 27.
  const noche = new Date('2026-12-27T04:30:00Z');
  it('hoy en Caracas y en Detroit no son el mismo día a esa hora', () => {
    expect(hoyEn('America/Caracas', noche)).toBe('2026-12-27');
    expect(hoyEn('America/Detroit', noche)).toBe('2026-12-26');
    // Temprano en España, en Venezuela todavía es el día anterior: ese día vale.
    expect(hoyEn('America/Caracas', new Date('2026-12-27T01:00:00Z'))).toBe('2026-12-26');
    expect(hoyEn(undefined, noche)).toBeNull();
    expect(hoyEn('No/Existe', noche)).toBeNull();
  });
  it('sin la hora de la ciudad no se rechaza un día bien escrito: decide el servidor', () => {
    expect(diaVale('2026-12-26', undefined, noche)).toBe(true);
    expect(diaVale('2026-12-26', 'America/Caracas', noche)).toBe(false);
    expect(diaVale('2026-12-27', 'America/Caracas', noche)).toBe(true);
    expect(diaVale('2026-13-40', undefined, noche)).toBe(false);
    expect(diaVale('', undefined, noche)).toBe(false);
  });
  it('la pantalla de publicar no mira el reloj del teléfono y muestra el error del servidor', () => {
    const f = leer('PantallaPublicar.tsx');
    expect(f).not.toContain('hoyDelTelefono');
    expect(f).toContain('diaVale(b.dia, ');
    expect(leer('PreguntasCarga.tsx')).toContain('t.horaDe(ciudad)');
    // El tope de cargas abiertas (429) llega con su propio mensaje.
    expect(f).toContain('setError(e instanceof ErrorApi && e.message ? e.message : t.sinRed)');
  });
});

describe('caso 1 · el acuerdo que espera al cliente lleva al chat correcto', () => {
  // De quién es lo dice el servidor: se prueba con la pantalla de verdad en datosDelServidor.test.ts.
  it('la pantalla lo pone arriba, con lo que dice el servidor', () => {
    const f = leer('PantallaCarga.tsx');
    expect(f).toContain('d.acuerdoPorAceptar');
    expect(f.indexOf('testID="camiones-acuerdo-espera"')).toBeLessThan(f.indexOf('<AvisoVerde'));
  });
});

describe('cambiar la carga · los puntos del mapa no se pierden', () => {
  const p = { lat: 8.6, lng: -71.6 };
  const q = { lat: 10.2, lng: -68 };
  const igual = { recoger: 'El Vigía', entregar: 'Valencia', puntoRecoger: p, puntoEntregar: q };
  const previa = { ...igual, zonaEntregaId: 'valencia' };
  it('sin cambiar las direcciones, van los puntos y la ciudad de entrega del servidor', () => {
    const suyos = { puntoRecoger: p, puntoEntregar: q, zonaEntregaId: 'valencia' };
    expect(lugaresAlGuardar(igual, previa)).toEqual(suyos);
    // Borró una letra y la volvió a escribir: la dirección es la misma y su punto vuelve.
    const reescrita = { ...igual, entregar: 'Valencia ', puntoRecoger: null, puntoEntregar: null };
    expect(lugaresAlGuardar(reescrita, previa)).toEqual(suyos);
  });
  it('con otro destino no va la ciudad de antes; el punto, solo si escogió uno', () => {
    const otra = { ...igual, entregar: 'Barquisimeto', puntoEntregar: null };
    expect(lugaresAlGuardar(otra, previa)).toEqual({
      puntoRecoger: p,
      puntoEntregar: null,
      zonaEntregaId: null,
    });
    const nuevo = { lat: 10, lng: -69 };
    expect(lugaresAlGuardar({ ...otra, puntoEntregar: nuevo }, previa)).toMatchObject({
      puntoEntregar: nuevo,
      zonaEntregaId: null,
    });
    // El mismo texto con otro punto escogido también es otro destino.
    expect(lugaresAlGuardar({ ...igual, puntoEntregar: nuevo }, previa)).toMatchObject({
      puntoEntregar: nuevo,
      zonaEntregaId: null,
    });
    expect(lugaresAlGuardar({ ...igual, recoger: 'Otra', puntoRecoger: null }, previa)).toEqual({
      puntoRecoger: null,
      puntoEntregar: q,
      zonaEntregaId: 'valencia',
    });
  });
  it('una carga nueva manda solo lo que la persona escogió', () => {
    expect(lugaresAlGuardar(igual, null)).toEqual({
      puntoRecoger: p,
      puntoEntregar: q,
      zonaEntregaId: null,
    });
  });
  it('guardar sin cambiar nada no manda nada (retiraría los acuerdos propuestos)', () => {
    const f = leer('PantallaPublicar.tsx');
    expect(f).toContain('if (editando && previa && !huboCambio(b, previa.valores))');
    expect(f).toContain("api.pedir<Publicada>('PUT', `/datos/camiones/cargas/${editando}`");
  });
});

describe('casos 16 y 23 · nada desaparece de la portada', () => {
  it('la vencida se queda unos días; la cerrada y la contratada no', () => {
    const ahora = Date.parse('2026-12-30T12:00:00Z');
    const c = (estado: 'abierta' | 'vencida' | 'cerrada' | 'contratada', creadaEn: string) => ({
      estado,
      creadaEn,
      dia: '2026-12-28',
    });
    expect(seVeEnTusCargas(c('abierta', '2026-12-01 10:00:00'), ahora)).toBe(true);
    expect(seVeEnTusCargas(c('vencida', '2026-12-26 10:00:00'), ahora)).toBe(true);
    expect(seVeEnTusCargas(c('vencida', '2026-11-26 10:00:00'), ahora)).toBe(false);
    expect(seVeEnTusCargas(c('cerrada', '2026-12-29 10:00:00'), ahora)).toBe(false);
    expect(seVeEnTusCargas(c('contratada', '2026-12-29 10:00:00'), ahora)).toBe(false);
  });
  it('la vencida que ya se publicó otra vez no sale dos veces', () => {
    const c = (id: string, estado: 'abierta' | 'vencida', queLleva = 'Una sala') => ({
      id,
      estado,
      queLleva,
      recoger: 'A',
      entregar: 'B',
      creadaEn: '2026-12-26 10:00:00',
    });
    const ahora = Date.parse('2026-12-30T12:00:00Z');
    const lista = [c('nueva', 'abierta'), c('vieja', 'vencida'), c('otra', 'vencida', 'Arena')];
    expect(tusCargas(lista, ahora).map((x) => x.id)).toEqual(['nueva', 'otra']);
  });
  it('las cargas y los fletes se leen y se pintan sin ciudad escogida ni ciudades abiertas', () => {
    const f = leer('PantallaCamiones.tsx');
    expect(f).toContain('useSondeo(cargarMias, 30_000, aLaVista && Boolean(usuario))');
    const mias = f.slice(f.indexOf('const cargarMias'), f.indexOf('const cargar = '));
    expect(mias).toContain('/datos/camiones/contratos/vivo');
    expect(mias).not.toContain('zona');
    expect(f.indexOf('{misCosas}')).toBeLessThan(f.indexOf('{!ciudades ? ('));
  });
});

describe('casos 4, 7 y 12 · se dice la verdad de a quién le llegó', () => {
  const f = leer('PantallaCarga.tsx');
  it('sin camiones lo dice y ofrece las ciudades cercanas', () => {
    expect(f).toContain('t.sinCamionesEn(g.ciudad)');
    expect(f).toContain('testID={`camiones-cercana-${c.zonaId}`}');
    expect(textosCamiones('es').sinCamionesEn('El Vigía')).toBe(
      'Todavía no hay camiones en El Vigía para esta carga',
    );
  });
  it('a un desconectado nunca «le avisamos» a secas', () => {
    expect(f.indexOf('t.leDejamosElAviso')).toBeGreaterThan(f.indexOf('t.leAvisamos('));
    expect(textosCamiones('es').leDejamosElAviso).toBe(
      'Le dejamos el aviso; lo ve cuando abra Driver.',
    );
  });
  it('la carga para un solo camión se abre a todos, y la vencida pide solo el día', () => {
    expect(f).toContain('/abrir`');
    expect(f).toContain('testID="camiones-abrir-a-todos"');
    expect(f).toContain('/repetir`');
    expect(f).toContain('testID="camiones-dia-nuevo"');
    expect(f.match(/<CampoFecha/g)).toHaveLength(1);
    expect(f).not.toMatch(/<CampoDireccion/);
  });
});

describe('casos 15, 18, 19 y 22 · el flete tiene salida en todos sus pasos', () => {
  const f = leer('TarjetaViva.tsx');
  it('se califica desde «Entregado», aunque falte confirmar el pago', () => {
    expect(f).toMatch(
      /\(paso === 'entregado' \|\| paso === 'pagado'\) && !contrato\.calificado \? \(\s+<Calificar/,
    );
  });
  it('«Tengo un problema con este flete» no depende del paso', () => {
    const i = f.indexOf('<ProblemaDelFlete');
    expect(i).toBeGreaterThan(0);
    expect(f.slice(i - 60, i)).not.toMatch(/paso ===/);
    expect(f).toContain('/problema`');
    expect(f).toContain('LARGO_PROBLEMA');
  });
  it('en disputa no ofrece cancelar, y si el servidor lo rechaza muestra su mensaje', () => {
    expect(f).toMatch(/contrato\.enDisputa \? null : paso === 'contratado' \? \(\s+cancelando \?/);
    expect(f).toMatch(/e\.estado === 409\) alCambiar\(\)/);
  });
  it('un flete pagado que salió de los vivos conserva su recibo y su calificación', () => {
    const r = fletePagado(acuerdo({ estado: 'aceptado', paso: 'pagado', miCalificacion: 5 }));
    expect(r).toMatchObject({ calificado: true, pagoMovil: null, conductorId: '' });
    expect(fletePagado(acuerdo({ estado: 'aceptado', paso: 'pagado' }))?.calificado).toBe(false);
    expect(fletePagado(acuerdo({ estado: 'aceptado', paso: 'entregado' }))).toBeNull();
    expect(fletePagado(null)).toBeNull();
  });
  it('los datos del pago móvil solo en el paso de pagar; la frase del pago es la de la demo', () => {
    const usos = [...f.matchAll(/\bc\.pagoMovil\./g)].map((m) => m.index);
    const desde = f.indexOf('function PagoDelFlete');
    const hasta = f.indexOf('testID="camiones-pago-avisado"');
    expect(usos.length).toBe(3);
    for (const i of usos) expect(i > desde && i < hasta).toBe(true);
    expect(f).not.toContain('contrato.pagoMovil.');
    // Ese bloque sale en dos sitios: con la carga recogida (si se paga al cargar) y al entregar.
    expect(f.match(/<PagoDelFlete/g)).toHaveLength(1);
    expect(f).toMatch(/porPagar \|\| avisado \? \(\s*<PagoDelFlete/);
    expect(f).toMatch(/paso === 'recogida' \|\| paso === 'en_viaje' \? pago : null/);
    // La de quien está fuera de Venezuela es otra línea, y solo sale entonces.
    expect(f).toMatch(/c\.desdeFuera \? \(\s*<Text[^>]*testID="camiones-pago-desde-fuera"/);
    expect(f).toContain('t.pagaSub');
  });
});

describe('quien pide desde fuera de Venezuela sabe cómo se paga antes de publicar', () => {
  it('una línea, solo para quien está fuera, sin casilla ni botón', () => {
    const p = leer('PantallaPublicar.tsx');
    expect(p).toMatch(/desdeFuera \? \(\s*<Text[^>]*testID="camiones-pago-desde-fuera"/);
    expect(p).not.toMatch(/Checkbox|Casilla|Switch/);
  });
});

describe('los avisos nuevos abren su carga', () => {
  it.each(['camiones_atraso', 'camiones_vencida', 'camiones_cambio'])('%s', async (tipo) => {
    const { rutaDeAvisoDeCamiones } = await import('./rutaDeAviso');
    expect(rutaDeAvisoDeCamiones({ tipo, cargaId: 'carga-123', accion: 'repetir' })).toBe(
      '/haul/carga-123',
    );
  });
});

describe('«Ayuda» y Pedidos', () => {
  it('hasta cuándo vale se lee con un solo punto: la hora en español ya termina en «p. m.»', () => {
    const vence = '2026-12-30T04:00:00.000Z';
    for (const idioma of ['es', 'en'] as const) {
      const cuando = textoValeHasta(vence, 'America/Caracas', idioma);
      const t = textosCamiones(idioma);
      for (const frase of [t.publicadaHasta(cuando), t.preciosHasta(cuando)])
        expect(frase).toMatch(/11:59 (p\. m\.|PM\.)$/);
    }
  });
  it('«Ayuda» lleva a la ayuda de la cuenta, donde están los casos con Soporte', () => {
    expect(leer('Armazon.tsx')).toContain("router.push('/account')");
    expect(leer('TarjetaViva.tsx')).toMatch(/<PantallaDeCamiones\s[\s\S]{0,120}\sayuda\s/);
  });
  it('los fletes contratados salen en la pestaña Pedidos y abren su carga', () => {
    const pedidos = readFileSync(join(__dirname, '..', 'app', 'orders.tsx'), 'utf8');
    expect(pedidos).toContain('<FletesEnPedidos');
    const f = leer('FletesEnPedidos.tsx');
    expect(f).toContain("'/datos/camiones/cargas/mias'");
    expect(f).toContain('router.push(`/haul/${g.id}`)');
  });
});
