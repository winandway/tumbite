import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { sembrarTabuladorVigia } from './semillaTabuladorVigia';
import { olvidarCacheTarifas } from './rutas/tarifasWeb';
import { bloqueDeTarifas, respuestaDeTarifas, tarifasDelMensaje } from './camila/tarifas';

/**
 * C-TABULADOR-PRIVADO (17 dic 2026, Richard por Gerencia): «no quiero que el tabulador de precios sea
 * público, para que la competencia no lo copie». El cliente ve el precio de SU viaje; el conductor, el
 * de su oferta; el tabulador completo solo lo ven el superadmin y el Gerente de esa zona.
 */
async function elVigiaAbierto() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const r = await m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: EVG.id,
        nombre: EVG.nombre,
        lat: EVG.lat,
        lng: EVG.lng,
        radioKm: EVG.radioKm,
        zonaHoraria: EVG.zonaHoraria,
      },
      motivo: 'El Vigía para Moto',
    },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  expect(await sembrarTabuladorVigia(m.DB)).not.toBeNull();
  return m;
}

describe('C-TABULADOR-PRIVADO: ninguna ruta abierta entrega la lista de precios', () => {
  beforeEach(() => olvidarCacheTarifas());

  it('GET /datos/web/tarifas/:ciudad ya no existe, ni con la ciudad abierta y sus precios cargados', async () => {
    const m = await elVigiaAbierto();
    for (const ruta of [
      '/datos/web/tarifas/el-vigia',
      '/datos/web/tarifas/el-vigia?servicio=moto',
      '/datos/web/tarifas/EL-VIGIA',
    ]) {
      const r = await m.llamar('GET', ruta);
      expect(r.estado, ruta).toBe(404);
      const texto = JSON.stringify(r.datos);
      expect(texto, ruta).not.toMatch(/La Vega|Mérida|Tovar|"dia"|"noche"/);
    }
  });

  it('con sesión de cliente tampoco: la lista no sale por esa ruta', async () => {
    const m = await elVigiaAbierto();
    const reg = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Luis Pasajero',
      correo: `cliente-${Math.random().toString(36).slice(2)}@ejemplo.test`,
      clave: 'clave-segura-1',
      rol: 'cliente',
      idioma: 'es',
    });
    expect(reg.estado, JSON.stringify(reg.datos)).toBe(201);
    const r = await m.llamar('GET', '/datos/web/tarifas/el-vigia', undefined, reg.datos.token);
    expect(r.estado).toBe(404);
  });

  it('el archivo de precios que se publica con la web va vacío en el repositorio (el repositorio es público)', () => {
    const f = join(__dirname, '..', '..', 'panel', 'src', 'sitio', 'tarifasCiudades.json');
    const j = JSON.parse(readFileSync(f, 'utf8')) as { tarifas: Record<string, unknown> };
    expect(Object.keys(j.tarifas)).toEqual([]);
  });
});

describe('C-TABULADOR-PRIVADO: Camila da el precio de lo que le preguntan, nunca la lista', () => {
  beforeEach(() => olvidarCacheTarifas());

  async function conCamila(pregunta: string) {
    const m = await elVigiaAbierto();
    const c = {
      env: { SITIO_DE_PRUEBAS: 'si' },
      db: m.DB,
      persona: { zona_id: EVG.id },
      idioma: 'es',
      ajustes: {},
      pregunta,
    } as unknown as Parameters<typeof tarifasDelMensaje>[0];
    return { c, encontrado: await tarifasDelMensaje(c) };
  }

  it('«cuánto cuesta» sin destino: solo el mínimo y la noche; no enumera los lugares ni manda a una página con la lista', async () => {
    const { encontrado } = await conCamila('cuánto cuesta un viaje en moto');
    expect(encontrado).not.toBeNull();
    const texto = `${bloqueDeTarifas(encontrado ?? [], 'es')}\n${respuestaDeTarifas(encontrado ?? [], 'es')}`;
    expect(texto).not.toMatch(/Lugares con precio fijo|Places with a fixed price|Lista completa/);
    expect(texto).not.toMatch(/\/city\/[a-z-]+\/prices/);
    expect(texto).not.toMatch(/La Vega|Tovar|Mérida/);
  });

  it('con varios destinos en la pregunta, contesta solo uno (el precio de SU viaje, no la tabla)', async () => {
    const { encontrado } = await conCamila(
      'cuánto cuesta de El Vigía a La Vega I, a Tovar, a Mérida y a Pedeca',
    );
    expect(encontrado).not.toBeNull();
    const lugares = (encontrado ?? []).flatMap((e) => e.lugares);
    expect(lugares.length).toBeLessThanOrEqual(1);
  });
});
