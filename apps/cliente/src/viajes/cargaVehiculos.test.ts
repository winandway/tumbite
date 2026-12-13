import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosInicioNuevo } from '../inicio/textosNuevo';
import { VEHICULOS_CARGA, textosCarga } from './cargaVehiculos';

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
    expect(leer('PedirMoto.tsx')).toMatch(/!esEnvio && CargaYMudanzas \? <CargaYMudanzas/);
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
    expect(c).toContain("serviciosAbiertos(catalogo?.servicios ?? null).has('carga')");
    expect(c).toMatch(/params: \{ servicio: 'carga', vehiculo:/);
    expect(c).toMatch(/if \(!abierta\) return setElegido\(id\)/);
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
    expect(p).toMatch(/tamano: esCarga \? 'grande'/);
    const ride = leer('..', 'app', 'ride.tsx');
    expect(ride).toMatch(/pedido === 'carga'/);
    expect(ride).toContain('vehiculoInicial={vehiculoInicial}');
  });
});
