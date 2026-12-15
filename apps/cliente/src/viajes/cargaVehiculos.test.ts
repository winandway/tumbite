import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosInicioNuevo } from '../inicio/textosNuevo';
import { FILA_CARGA, VEHICULOS_CARGA, textosCarga } from './cargaVehiculos';

const leer = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');

// C-CARGA-SE-VE (7 dic 2026, orden de Richard) — todos los países. Los camiones llegan después, pero
// el cliente tiene que ver que ese servicio viene: pick-up, van y tres camiones a la vista al pedir
// Moto o Carro; tocarlos abre la hoja «Muy pronto en tu zona» y deja pedir el aviso.
describe('carga y mudanzas a la vista', () => {
  it('son los cinco vehículos de carga, en español y en inglés', () => {
    expect(VEHICULOS_CARGA).toEqual([
      'carga_pickup',
      'carga_van',
      'carga_350',
      'carga_cava',
      'carga_refrigerado',
      'carga_mudanza',
    ]);
    for (const idioma of ['es', 'en'] as const) {
      const t = textosCarga(idioma);
      const nombres = textosInicioNuevo(idioma).aunNoHay.nombres as Record<string, string>;
      expect(t.titulo.length).toBeGreaterThan(5);
      for (const id of VEHICULOS_CARGA) {
        expect(t.vehiculos[id][0]).toBeTruthy();
        expect(t.vehiculos[id][1]).toBeTruthy();
        expect(nombres[id]).toBe(t.vehiculos[id][0]);
      }
    }
  });

  it('el servidor guarda el «Avísame» de cada uno', () => {
    const ruta = leer('..', '..', '..', 'servidor', 'src', 'rutas', 'avisameServicio.ts');
    for (const id of VEHICULOS_CARGA) expect(ruta).toContain(`'${id}'`);
  });

  it('se ve al pedir Moto o Carro (no en Envíos ni en la propia Carga) y abre la hoja de «Muy pronto»', () => {
    // C-IPHONE-SOLO-VIAJES: la pieza se carga por `cargaOpcional` (la variante «viajes» no la lleva).
    expect(leer('PedirMoto.tsx')).toMatch(
      /!esEnvio && (?:!ph\.activo && )?CargaYMudanzas \? <CargaYMudanzas/,
    );
    expect(leer('cargaOpcional.ts')).toContain("require('./CargaYMudanzas')");
    const c = leer('CargaYMudanzas.tsx');
    expect(c).toContain('<HojaAunNoHay');
    expect(c).toContain("'/datos/servicios/avisame'");
    expect(c).toContain('conCuenta={Boolean(usuario)}');
  });
});

// C-CARGA (8 dic 2026, orden de Richard: «que quede funcional»): con Carga abierta en la ciudad, la
// fila abre el pedido real con ese vehículo; el formulario pide vehículo, ayudantes, carga y quién
// recibe, y manda el vehículo y los ayudantes al cotizar.
describe('Carga se pide de verdad', () => {
  it('la fila abre /ride con servicio carga y el vehículo del servidor cuando Carga está abierta', () => {
    const c = leer('CargaYMudanzas.tsx');
    expect(c).toContain('serviciosAbiertos(catalogo?.servicios ?? null)');
    expect(c).toMatch(/params: \{ servicio: 'carga', vehiculo:/);
    expect(c).toMatch(/if \(!abiertos\.has\('carga'\)\) return setElegido\(id\)/);
  });

  it('cada dibujo de la fila corresponde a un vehículo de Carga del servidor', async () => {
    const { VEHICULOS_CARGA: DEL_SERVIDOR } = await import('@tumbite/compartido');
    const { VEHICULO_DEL_SERVIDOR } = await import('./cargaVehiculos');
    expect(VEHICULOS_CARGA.map((id) => VEHICULO_DEL_SERVIDOR.get(id))).toEqual([...DEL_SERVIDOR]);
  });

  it('el formulario de Carga manda vehículo y ayudantes y la pantalla los acepta', () => {
    const p = leer('PedirMoto.tsx');
    expect(p).toMatch(/esCarga \? \{ vehiculo: vehiculoCarga, ayudantes: nAyudantes \} : \{\}/);
    expect(p).toContain('<ElegirCarga');
    expect(p).toMatch(/tamano: comoCarga \? 'grande'/);
    const ride = leer('..', 'app', 'ride.tsx');
    expect(ride).toMatch(/pedido === 'carga'/);
    expect(ride).toContain('vehiculoInicial={vehiculoInicial}');
  });
});

// C-MOTOCARGA (13 dic 2026, orden de Richard): la Motocarga es la primera de la fila, con su dibujo,
// y abre su propio pedido (servicio «motocarga», con su precio); cerrada, la hoja «Muy pronto».
describe('Motocarga en la fila de carga', () => {
  it('va primera, con nombre y para qué sirve en los dos idiomas, y su «Avísame»', () => {
    expect(FILA_CARGA[0]).toBe('carga_motocarga');
    expect(VEHICULOS_CARGA).not.toContain('carga_motocarga' as never);
    expect(textosCarga('es').vehiculos.carga_motocarga).toEqual([
      'Motocarga',
      'Para lo que no cabe en una moto',
    ]);
    expect(textosCarga('en').vehiculos.carga_motocarga[0]).toBe('Cargo trike');
    for (const idioma of ['es', 'en'] as const) {
      const nombres = textosInicioNuevo(idioma).aunNoHay.nombres as Record<string, string>;
      expect(nombres.motocarga).toBe(textosCarga(idioma).vehiculos.carga_motocarga[0]);
    }
    const ruta = leer('..', '..', '..', 'servidor', 'src', 'rutas', 'avisameServicio.ts');
    expect(ruta).toContain("'motocarga'");
  });

  it('abre /ride con servicio motocarga si está abierta; si no, «Muy pronto»', () => {
    const c = leer('CargaYMudanzas.tsx');
    expect(c).toContain("import motocarga from '../../assets/inicio-nuevo/carga-motocarga.png'");
    expect(c).toMatch(
      /if \(!abiertos\.has\(SERVICIO_MOTOCARGA\)\) return setElegido\(SERVICIO_MOTOCARGA\)/,
    );
    expect(c).toMatch(/params: \{ servicio: SERVICIO_MOTOCARGA \}/);
    const ride = leer('..', 'app', 'ride.tsx');
    expect(ride).toMatch(/pedido === 'motocarga'/);
    // Solo en los países que la ofrecen (Venezuela): en Estados Unidos la fila sigue como siempre.
    expect(c).toContain('muestraMotocarga(catalogo?.zona?.id.slice(0, 2))');
    expect(c).toContain("id !== 'carga_motocarga' || conMotocarga");
  });

  it('el formulario muestra su tarjeta con dibujo, para qué sirve y el precio', () => {
    const p = leer('PedirMoto.tsx');
    expect(p).toContain('testID="tipo-motocarga"');
    expect(p).toContain('imagen={dibujoMotocarga}');
    expect(p).toContain('detalle={paraQueMotocarga(idioma)}');
    expect(p).toMatch(/tamano: comoCarga \? 'grande'/);
  });
});
