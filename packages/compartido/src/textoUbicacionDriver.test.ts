/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-DRIVER-UBICACION-TEXTO-COMPLETO (14 dic 2026): Apple (5.1.1(ii) y 2.5.4) exige que el texto del
 * permiso de ubicación «Siempre» describa TODO su uso. Divoox Driver decía solo «mientras tienes una
 * entrega activa… para que el cliente y el restaurante vean dónde vas», pero la app también manda la
 * ubicación en segundo plano mientras el conductor está CONECTADO esperando ofertas, y la mayoría de
 * los trabajos son viajes con pasajeros. Cada texto (inglés, español y la hoja de permisos dentro de
 * la app) tiene que nombrar el estar conectado y los viajes, y nunca limitarse a «entrega activa».
 */
const RAIZ = join(__dirname, '..', '..', '..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');

type AppJson = {
  expo: { ios?: { infoPlist?: Record<string, unknown> }; plugins?: unknown[] };
};

function textosIngles(): Record<string, string> {
  const json = JSON.parse(leer('apps/repartidor/app.json')) as AppJson;
  const plist = json.expo.ios?.infoPlist ?? {};
  const loc = (json.expo.plugins ?? []).find(
    (p) => Array.isArray(p) && p[0] === 'expo-location',
  ) as [string, Record<string, unknown>] | undefined;
  return {
    'infoPlist.NSLocationAlwaysAndWhenInUseUsageDescription': String(
      plist.NSLocationAlwaysAndWhenInUseUsageDescription,
    ),
    'expo-location.locationAlwaysPermission': String(loc?.[1].locationAlwaysPermission),
    'expo-location.locationAlwaysAndWhenInUsePermission': String(
      loc?.[1].locationAlwaysAndWhenInUsePermission,
    ),
  };
}

function textosEspanol(): Record<string, string> {
  const es = JSON.parse(leer('apps/repartidor/idiomas/es.json')) as {
    ios: Record<string, string>;
  };
  return {
    'es.NSLocationAlwaysAndWhenInUseUsageDescription': String(
      es.ios.NSLocationAlwaysAndWhenInUseUsageDescription,
    ),
    'es.NSLocationAlwaysUsageDescription': String(es.ios.NSLocationAlwaysUsageDescription),
  };
}

/** La hoja «Otorga permisos» de la app: el texto de la fila de ubicación en cada idioma. */
function textosHoja(): { es: string; en: string } {
  const src = leer('apps/repartidor/src/app/_layout.tsx');
  const es = /titulo: 'Ubicación',\s*porque:\s*'([^']+)'/.exec(src)?.[1] ?? '';
  const en = /titulo: 'Location',\s*porque:\s*'([^']+)'/.exec(src)?.[1] ?? '';
  return { es, en };
}

function revisarIngles(nombre: string, t: string) {
  expect(t, `${nombre}: debe decir que se usa mientras está conectado`).toMatch(/online/i);
  expect(t, `${nombre}: debe nombrar los viajes`).toMatch(/\btrips?\b|\brides?\b/i);
  expect(t, `${nombre}: debe nombrar a pasajeros y clientes`).toMatch(/riders/i);
  expect(t, `${nombre}: no puede limitarse a la entrega activa`).not.toMatch(/active delivery/i);
}

function revisarEspanol(nombre: string, t: string) {
  expect(t, `${nombre}: debe decir que se usa mientras está conectado`).toMatch(/conectad/i);
  expect(t, `${nombre}: debe nombrar los viajes`).toMatch(/viaje/i);
  expect(t, `${nombre}: debe nombrar a los pasajeros`).toMatch(/pasajeros/i);
  expect(t, `${nombre}: no puede limitarse a la entrega activa`).not.toMatch(/entrega activa/i);
}

describe('C-DRIVER-UBICACION-TEXTO-COMPLETO: el permiso «Siempre» de Driver dice todo su uso', () => {
  it('los textos en inglés de iPhone hablan de estar conectado y de viajes', () => {
    for (const [nombre, t] of Object.entries(textosIngles())) revisarIngles(nombre, t);
  });

  it('los textos en español de iPhone hablan de estar conectado y de viajes', () => {
    for (const [nombre, t] of Object.entries(textosEspanol())) revisarEspanol(nombre, t);
  });

  it('la hoja de permisos dentro de la app dice lo mismo', () => {
    const { es, en } = textosHoja();
    revisarIngles('hoja en inglés', en);
    revisarEspanol('hoja en español', es);
  });
});
