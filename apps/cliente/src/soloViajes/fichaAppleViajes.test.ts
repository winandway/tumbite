import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  APPS_APPLE,
  QUE_PROBAR,
  TOPES_FICHA,
  appsPedidas,
  carpetaDeCapturas,
  fichaEscribeNotas,
  respuestasDeEdad,
  textosDeFicha,
} from '../../../../scripts/tiendas/fichaApple.mjs';

/**
 * C-IPHONE-SOLO-VIAJES (12 dic 2026, condición del auditor de tiendas) — todos los países. La ficha,
 * las categorías, la edad, las capturas y la prueba pública del cliente de iPhone hablan solo de
 * viajes, y ningún guion que escribe en Apple corre sin que se nombre la app: así una carga del
 * cliente no toca Driver ni Merchant. Android y la web conservan la ficha completa.
 */
const REPO = resolve(__dirname, '..', '..', '..', '..');
const TIENDAS = join(REPO, 'scripts', 'tiendas');
const json = (f: string) => JSON.parse(readFileSync(join(TIENDAS, f), 'utf8'));
const PLAY = json('fichas-google-play.json');
const VIAJES = json('ficha-apple-cliente-viajes.json');
const app = (n: string) => APPS_APPLE.find((a: { nombre: string }) => a.nombre === n);
const codigo = (f: string) =>
  readFileSync(join(TIENDAS, f), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
/** Lo que el iPhone del cliente ya no lleva: no puede salir en nada de lo que ve Apple. */
const FUERA =
  /food|restaurant|meal|grocer|deliver|courier|store|shop|gift card|plus|alcohol|liquor|referr|package|parcel|comida|restaurante|tienda|mercado|domicilio|repart|licor|tarjetas? de regalo|referid|paquete|env[ií]o|miami|stripe/i;
const CLAVES_EDAD = [
  'advertising',
  'alcoholTobaccoOrDrugUseOrReferences',
  'ageAssurance',
  'gambling',
  'kidsAgeBand',
  'messagingAndChat',
  'userGeneratedContent',
  'violenceRealistic',
  'ageRatingOverrideV2',
];

describe('la ficha de Apple del cliente de iPhone habla solo de viajes', () => {
  it('sus textos salen de la ficha de viajes, caben en los topes de Apple y no nombran lo que no lleva', () => {
    const textos = textosDeFicha(app('cliente'), PLAY, VIAJES);
    expect(textos.map((t: { locale: string }) => t.locale)).toEqual(['en-US', 'es-MX']);
    for (const t of textos) {
      for (const [campo, tope] of Object.entries(TOPES_FICHA)) {
        const valor = String(new Map(Object.entries(t)).get(campo));
        expect(valor.length, `${t.locale} ${campo}`).toBeGreaterThan(0);
        expect(valor.length, `${t.locale} ${campo}`).toBeLessThanOrEqual(tope as number);
        expect(valor, `${t.locale} ${campo}`).not.toMatch(FUERA);
      }
    }
    expect(textos[0]?.name).toBe('Divoox: Moto & Car Rides');
    expect(textos[1]?.description).toMatch(/en moto o en carro/);
  });

  it('no promete un precio que no cambia: el destino y las paradas lo pueden mover', () => {
    for (const t of textosDeFicha(app('cliente'), PLAY, VIAJES))
      expect(t.description).not.toMatch(/price you pay|precio que pagas/i);
  });

  it('va en Viajes y Navegación, con chat y sin contenido de usuarios, alcohol ni verificación de edad', () => {
    expect(app('cliente')).toMatchObject({ categoria: 'TRAVEL', segunda: 'NAVIGATION' });
    const edad = respuestasDeEdad(app('cliente'), CLAVES_EDAD);
    expect(edad).toEqual({
      advertising: false,
      alcoholTobaccoOrDrugUseOrReferences: 'NONE',
      ageAssurance: false,
      gambling: false,
      messagingAndChat: true,
      userGeneratedContent: false,
      violenceRealistic: 'NONE',
    });
    // El restaurante sí tiene reseñas y sus respuestas.
    expect(respuestasDeEdad(app('restaurante'), CLAVES_EDAD).userGeneratedContent).toBe(true);
  });

  it('sus capturas salen de la carpeta de viajes y su prueba pública no habla de comida', () => {
    expect(carpetaDeCapturas(app('cliente'))).toEqual([
      'capturas-tiendas-viajes',
      'Divoox (cliente)',
    ]);
    expect(carpetaDeCapturas(app('repartidor'))[0]).toBe('capturas-tiendas-con-titulo');
    expect(QUE_PROBAR.get('cliente')).toMatch(/moto or car ride/);
    expect(QUE_PROBAR.get('cliente')).not.toMatch(FUERA);
  });

  it('la ficha no pisa las notas del revisor del cliente: esas las escribe el guion de notas', () => {
    expect(fichaEscribeNotas(app('cliente'))).toBe(false);
    expect(fichaEscribeNotas(app('repartidor'))).toBe(true);
    expect(codigo('fichas-app-store.mjs')).toMatch(/\.\.\.\(fichaEscribeNotas\(app\)/);
  });

  it('Driver y Merchant conservan su ficha de siempre', () => {
    const driver = textosDeFicha(app('repartidor'), PLAY, VIAJES);
    expect(driver[0]?.name).toBe(PLAY['com.windoce.tumbite.driver']['en-US'].title);
    expect(driver[1]?.subtitle).toBe('Reparte y gana a tu ritmo');
    expect(app('restaurante')).toMatchObject({ categoria: 'BUSINESS', segunda: 'FOOD_AND_DRINK' });
  });
});

describe('ningún guion escribe en Apple sin que se nombre la app', () => {
  it('sin nombre, o con un nombre que no existe, no devuelve ninguna app', () => {
    expect(appsPedidas([]).apps).toBeUndefined();
    expect(appsPedidas(['--medir']).error).toMatch(/Sin nombre no se escribe nada/);
    expect(appsPedidas(['cliente', 'driver']).apps).toBeUndefined();
    expect(appsPedidas(['cliente']).apps?.map((a: { id: string }) => a.id)).toEqual(['6829108108']);
  });

  it('la ficha, las capturas y la prueba pública recorren solo las apps nombradas', () => {
    for (const guion of [
      'fichas-app-store.mjs',
      'capturas-app-store.mjs',
      'testflight-publico.mjs',
    ]) {
      const c = codigo(guion);
      expect(c, guion).toMatch(/const APPS = appsPedidasOSalir\(process\.argv\.slice\(2\)\);/);
      // Ninguno trae su propia lista de apps ni sus números de Apple.
      expect(c, guion).not.toMatch(/68291083|6829108108/);
      // La lista se pide antes de la primera llamada a Apple.
      expect(c.indexOf('appsPedidasOSalir(process.argv'), guion).toBeLessThan(
        c.indexOf('await asc('),
      );
    }
  });
});
