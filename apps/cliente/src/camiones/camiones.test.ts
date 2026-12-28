import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PASOS_CAMION } from '@tumbite/compartido';
import {
  cargaConPeso,
  diaLargo,
  hoyDelTelefono,
  nombreDePaso,
  textoPeso,
  textosCamiones,
} from './textos';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * Las pantallas de React Native no se pintan en node: aquí se revisa su código y sus textos.
 */
const leer = (n: string) => readFileSync(join(__dirname, n), 'utf8');
const pantallas = () =>
  readdirSync(__dirname)
    .filter((n) => n.endsWith('.tsx'))
    .map((n) => [n, leer(n)] as const);

describe('C-CAMIONES-CLASIFICADOS · Camiones en la app del cliente', () => {
  it('los textos están completos en español y en inglés, y ninguno pide aceptar nada', () => {
    const es = textosCamiones('es');
    const en = textosCamiones('en');
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    for (const [clave, v] of Object.entries(en)) {
      const otro = new Map(Object.entries(es)).get(clave);
      if (typeof v === 'string' && typeof otro === 'string' && !['pagoMovil', 'no'].includes(clave))
        expect(v, clave).not.toBe(otro);
    }
    const todo = JSON.stringify([es, en]) + leer('textos.ts');
    expect(todo).not.toMatch(/acepto los|términos|terms and|i agree|consentimiento|consent/i);
    expect(todo).not.toMatch(/\bvale\b|ordenador|móvil\b(?<!pago móvil)/i);
    // Nada de «pronto», «beta» ni comisión: al cliente no se le muestra la comisión.
    expect(todo).not.toMatch(/\bpronto\b|coming soon|\bbeta\b|comisi[oó]n|commission|\bfee\b/i);
  });

  it('los cinco pasos tienen nombre en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const paso of PASOS_CAMION) expect(nombreDePaso(idioma, paso).length).toBeGreaterThan(3);
    expect(PASOS_CAMION.map((p) => nombreDePaso('es', p))).toEqual([
      'Contratado',
      'Carga recogida',
      'En viaje',
      'Entregado',
      'Pagado',
    ]);
  });

  it('el día se dice entero y «mañana» es el día siguiente del teléfono', () => {
    expect(diaLargo('2026-12-28', 'es')).toBe('lunes 28 de diciembre');
    expect(diaLargo('2026-12-28', 'en')).toBe('Monday, December 28');
    const fin = new Date(2026, 11, 31, 23, 30);
    expect(hoyDelTelefono(fin)).toBe('2026-12-31');
    expect(hoyDelTelefono(fin, 1)).toBe('2027-01-01');
  });

  it('publicar son cuatro datos y un botón: direcciones con sugerencias y sin casillas de aceptar', () => {
    const f = leer('PantallaPublicar.tsx');
    expect(f.match(/<CampoDireccion/g)).toHaveLength(2);
    expect(f).toContain('<CampoFecha');
    expect(f).toContain('useBorrador');
    expect(f).not.toMatch(/Switch|Checkbox|casilla de/);
    expect(f.match(/<Boton/g)).toHaveLength(1);
    // Con «Avisarle que lo necesito» el aviso va solo a ese camión.
    expect(f).toMatch(/params\.camion \? \{ camionId: params\.camion \} : \{\}/);
  });

  it('el peso es opcional: vacío no se manda, y se escribe y se lee en la unidad de cada idioma', () => {
    const f = leer('PantallaPublicar.tsx');
    expect(f).toContain('...(peso ? { pesoKg: kilos } : {})');
    // Quien ve libras escribe libras: el servidor recibe los kilos de esa unidad.
    expect(f).toContain('pesoEn: unidad');
    // Cambiar solo el peso también es un cambio: sin esto se perdería sin avisar.
    expect(f).toContain("(kilos !== kilosDe(Number(previa.valores.peso || 0), 'kg') ||");
    expect(f).toContain("kilosDe(Number(b.peso || 0), b.pesoEn ?? 'kg')");
    expect(textosCamiones('en').peso).toContain('(lb)');
    expect(textosCamiones('en').pesoMalo).toContain('pounds');
    expect(textosCamiones('es').peso).toContain('(kg)');
    expect(f.indexOf('testID="camiones-que-llevas"')).toBeLessThan(
      f.indexOf('testID="camiones-peso"'),
    );
    expect(f.indexOf('testID="camiones-peso"')).toBeLessThan(f.indexOf('<CampoDireccion'));
    expect(textoPeso(5_000, 'es')).toBe('Unos 5.000 kg');
    expect(textoPeso(12_050, 'en')).toBe('About 26,565 lb');
    expect(textoPeso(800, 'es')).toBe('Unos 800 kg');
    expect(textoPeso(null, 'es')).toBe('');
    expect(cargaConPeso({ queLleva: 'Cemento' }, 'es')).toBe('Cemento');
    expect(cargaConPeso({ queLleva: 'Cemento', pesoKg: 5_000 }, 'es')).toBe(
      'Cemento · Unos 5.000 kg',
    );
  });

  // C-CAMIONES-ENCARGADO (Richard, 27 dic 2026): lo único que se pide es el de quien recibe al camión, y
  // el conductor lo ve solo contratado (horaYEncargado.test.ts, en el servidor).
  it('ninguna pantalla muestra ni pide un número de teléfono, ni abre el marcador o WhatsApp', () => {
    const piden = [...pantallas()].filter(([, f]) => f.includes('tipo="celular"'));
    expect(piden.map(([nombre]) => nombre)).toEqual(['QuienRecibe.tsx']);
    for (const [nombre, f] of pantallas()) {
      expect(f, nombre).not.toMatch(/tel:|wa\.me|whatsapp|Linking\./i);
      expect(f, nombre).not.toMatch(/\.telefono|\.celular/);
    }
  });

  it('el chat lleva la línea del respaldo fija arriba y el aviso amarillo no frena nada', () => {
    const f = leer('PantallaChat.tsx');
    expect(f.indexOf('testID="camiones-respaldo"')).toBeLessThan(f.lastIndexOf('<ScrollView'));
    expect(f).toContain('LINEA_RESPALDO');
    const i = f.indexOf('m.avisoCelular ?');
    const aviso = f.slice(i, f.indexOf(') : null}', i));
    expect(aviso).toContain('COLOR.avisoSuave');
    // Informa: sin botón, sin casilla y sin tocar la casilla de escribir.
    expect(aviso).not.toMatch(/<Boton|Pressable|onPress|editable/);
    expect(f).not.toMatch(/editable=\{/);
  });

  it('el acuerdo se acepta con «Aceptar precio», en rojo como en la demostración, y lleva a la tarjeta viva', () => {
    const f = leer('PantallaChat.tsx');
    expect(f).toMatch(/<Boton\s+texto=\{t\.aceptar\}/);
    // El precio que acepta está escrito en la misma tarjeta, justo encima del botón.
    expect(f.indexOf('<ResumenAcuerdo acuerdo={a}')).toBeLessThan(f.indexOf('texto={t.aceptar}'));
    expect(f).toMatch(/clave === 'aceptar'\) router\.dismissTo\(`\/haul\/\$\{carga\}`\)/);
    expect(textosCamiones('es').aceptar).toBe('Aceptar precio');
  });

  it('la tarjeta viva pinta la franja de cinco pasos; al entregar da el pago móvil y luego la calificación', () => {
    const p = leer('piezas.tsx');
    expect(p).toMatch(/PASOS_CAMION\.map\(\(p, i\) =>[\s\S]{0,400}i < actual \? COLOR\.exito/);
    const f = leer('TarjetaViva.tsx');
    expect(f).toMatch(/paso === 'entregado' \? \([\s\S]{0,200}testID="camiones-pago"/);
    expect(f).toContain("hacer('pague', 'pague', { parte: porPagar.parte })");
    expect(f).toMatch(/\(paso === 'entregado' \|\| paso === 'pagado'\) && !contrato\.calificado/);
    // Cancelar pregunta antes y solo existe mientras no se ha recogido la carga.
    expect(f).toMatch(/paso === 'contratado' \? \(\s+cancelando \?/);
  });

  it('se mira sin cuenta; publicar, la carga y el chat piden entrar', () => {
    const app = (n: string) => readFileSync(join(__dirname, '..', 'app', n), 'utf8');
    expect(app('trucks.tsx')).not.toContain('conCuenta');
    expect(app('truck/[id].tsx')).not.toContain('conCuenta');
    for (const n of ['haul/new.tsx', 'haul/[id].tsx', 'haul/chat.tsx'])
      expect(app(n)).toContain('export default conCuenta(');
  });

  it('un aviso de Camiones abre su carga, y el de un mensaje o un acuerdo abre ese chat', async () => {
    const { rutaDeAvisoDeCamiones } = await import('./rutaDeAviso');
    expect(rutaDeAvisoDeCamiones({ tipo: 'viaje', viajeId: 'v1' })).toBeNull();
    expect(rutaDeAvisoDeCamiones({ tipo: 'camiones_respuesta', cargaId: 'carga-123' })).toBe(
      '/haul/carga-123',
    );
    expect(
      rutaDeAvisoDeCamiones({
        tipo: 'camiones_mensaje',
        cargaId: 'carga-123',
        conductorId: 'cond-456',
      }),
    ).toEqual({ pathname: '/haul/chat', params: { carga: 'carga-123', conductor: 'cond-456' } });
    expect(
      rutaDeAvisoDeCamiones({ tipo: 'camiones_paso', cargaId: 'carga-123', paso: 'entregado' }),
    ).toBe('/haul/carga-123');
    // Un id raro nunca arma una ruta: cae a la portada de Camiones.
    expect(rutaDeAvisoDeCamiones({ tipo: 'camiones_paso', cargaId: '../../x' })).toBe('/trucks');
  });

  it('un fallo de red se dice: la lista no se queda en «Cargando…» y cerrar la carga avisa si no pudo', () => {
    const lista = leer('PantallaCamiones.tsx');
    expect(lista).toMatch(/catch \(e\) \{[\s\S]{0,200}setFalloLista\(true\);\s+throw e;/);
    expect(lista).toMatch(
      /!camiones \? \(\s+<EstadoDeCarga\s+idioma=\{idioma\}\s+fallo=\{falloLista\}/,
    );
    const carga = leer('PantallaCarga.tsx');
    expect(carga).toMatch(/catch \{\s+setFalloCerrar\(true\);/);
    expect(carga).toMatch(/falloCerrar \? \([\s\S]{0,260}\{t\.noSeCerro\}/);
    for (const i of ['es', 'en'] as const)
      expect(textosCamiones(i).noSeCerro.length).toBeGreaterThan(20);
  });

  it('la tarjeta viva del inicio sigue aunque apaguen la ciudad, y con Camiones apagado nadie más pregunta', () => {
    const f = leer('FletesVivos.tsx');
    // Pregunta con Camiones abierto O si el teléfono recuerda un flete en curso de ESTA cuenta.
    expect(f).toContain('const preguntar = Boolean(usuario) && (activo || recordado);');
    expect(f).toContain('setRecordado(v === cuenta)');
    expect(f).toContain('useSondeo(leer, 60_000, preguntar);');
    // Al terminar el flete se olvida: no queda preguntando para siempre.
    expect(f).toContain('almacenTelefono.borrar(LLAVE_FLETE_VIVO)');
  });
});
