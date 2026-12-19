import { expect, it, afterEach } from 'vitest';
import { crearBasePruebas } from './pruebas/d1';
import { asegurarEsquema } from './esquema';
import { TERRITORIOS_VE } from './territorios';
import { planDeMudanza } from './mudanza';
import { celdaDeZonaConCatalogo, olvidarCatalogoZonas } from './celdas';
import { cobertura } from './territorio';
import { claveCiudadPublica } from './rutas/servicios';
// Corte del 19 dic. Coordenadas de /datos/zonas, servicios de /datos/web/paises.
// Código de región observado en el catálogo central y letra ISO esperada.
// Sin cuentas reales ni cambios de configuración.
const zonas = [
  {
    id: 'VE-ACARIGUA',
    nombre: 'Acarigua',
    regionEnsayo: 'P',
    lat: 9.555,
    lng: -69.196,
    radio: 12,
    servicios: ['comida'],
    region: 'P',
  },
  {
    id: 'VE-AGUABLANCA',
    nombre: 'Agua Blanca',
    regionEnsayo: 'L',
    lat: 9.112,
    lng: -71.135,
    radio: 12,
    servicios: [],
    region: 'L',
  },
  {
    id: 'VE-ARA-MARACAY',
    nombre: 'Maracay',
    regionEnsayo: 'D',
    lat: 10.2494,
    lng: -67.5933,
    radio: 30,
    servicios: ['moto', 'carro'],
    region: 'ARA',
  },
  {
    id: 'VE-BARQUISIMETO',
    nombre: 'Barquisimeto',
    regionEnsayo: 'K',
    lat: 10.065,
    lng: -69.357,
    radio: 12,
    servicios: ['comida'],
    region: 'K',
  },
  {
    id: 'VE-BEJUMA',
    nombre: 'Bejuma',
    regionEnsayo: 'G',
    lat: 10.174,
    lng: -68.259,
    radio: 12,
    servicios: [],
    region: 'G',
  },
  {
    id: 'VE-BOL-CAICARA',
    nombre: 'Caicara del Orinoco',
    regionEnsayo: 'F',
    lat: 7.6367,
    lng: -66.17,
    radio: 10,
    servicios: ['comida', 'moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-CIUDADBOLIVAR',
    nombre: 'Ciudad Bolívar',
    regionEnsayo: 'F',
    lat: 8.1222,
    lng: -63.5497,
    radio: 20,
    servicios: ['moto', 'carro', 'envios'],
    region: '',
  },
  {
    id: 'VE-BOL-CIUDADPIAR',
    nombre: 'Angostura (Ciudad Piar y La Paragua)',
    regionEnsayo: 'F',
    lat: 7.45,
    lng: -63.3167,
    radio: 15,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-ELCALLAO',
    nombre: 'El Callao',
    regionEnsayo: 'F',
    lat: 7.3475,
    lng: -61.8253,
    radio: 10,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-ELPALMAR',
    nombre: 'El Palmar',
    regionEnsayo: 'F',
    lat: 8.0236,
    lng: -61.8803,
    radio: 10,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-GUASIPATI',
    nombre: 'Guasipati',
    regionEnsayo: 'F',
    lat: 7.4667,
    lng: -61.9,
    radio: 10,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-GUAYANA',
    nombre: 'Puerto Ordaz y San Félix (Ciudad Guayana)',
    regionEnsayo: 'F',
    lat: 8.296,
    lng: -62.711,
    radio: 30,
    servicios: ['comida', 'moto', 'carro', 'envios', 'motocarga', 'carga'],
    region: '',
  },
  {
    id: 'VE-BOL-MARIPA',
    nombre: 'Maripa',
    regionEnsayo: 'F',
    lat: 7.4136,
    lng: -65.1883,
    radio: 10,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-SANTAELENA',
    nombre: 'Santa Elena de Uairén',
    regionEnsayo: 'F',
    lat: 4.6011,
    lng: -61.11,
    radio: 10,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-TUMEREMO',
    nombre: 'Tumeremo',
    regionEnsayo: 'F',
    lat: 7.2975,
    lng: -61.5022,
    radio: 15,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-BOL-UPATA',
    nombre: 'Upata',
    regionEnsayo: 'F',
    lat: 8.0086,
    lng: -62.3989,
    radio: 15,
    servicios: ['moto', 'carro'],
    region: '',
  },
  {
    id: 'VE-CAJASECA',
    nombre: 'Caja Seca',
    regionEnsayo: 'V',
    lat: 9.142,
    lng: -71.067,
    radio: 12,
    servicios: [],
    region: 'V',
  },
  {
    id: 'VE-CAR-VALENCIA',
    nombre: 'Valencia',
    regionEnsayo: 'G',
    lat: 10.1828,
    lng: -68.0033,
    radio: 30,
    servicios: ['moto', 'carro', 'carga'],
    region: 'CAR',
  },
  {
    id: 'VE-CARACAS',
    nombre: 'Caracas',
    regionEnsayo: 'A',
    lat: 10.488,
    lng: -66.879,
    radio: 12,
    servicios: [],
    region: 'A',
  },
  {
    id: 'VE-CORO',
    nombre: 'Coro',
    regionEnsayo: 'I',
    lat: 11.408,
    lng: -69.678,
    radio: 12,
    servicios: [],
    region: 'I',
  },
  {
    id: 'VE-GUACARA',
    nombre: 'Guacara',
    regionEnsayo: 'G',
    lat: 10.226,
    lng: -67.877,
    radio: 12,
    servicios: [],
    region: 'G',
  },
  {
    id: 'VE-GUACHIZON',
    nombre: 'Guachizón',
    regionEnsayo: 'L',
    lat: 8.889,
    lng: -71.355,
    radio: 12,
    servicios: ['moto', 'carro', 'envios'],
    region: 'L',
  },
  {
    id: 'VE-MARIARA',
    nombre: 'Mariara',
    regionEnsayo: 'G',
    lat: 10.295,
    lng: -67.718,
    radio: 12,
    servicios: [],
    region: 'G',
  },
  {
    id: 'VE-MER-ELVIGIA',
    nombre: 'El Vigía',
    regionEnsayo: 'L',
    lat: 8.6219,
    lng: -71.6506,
    radio: 15,
    servicios: ['moto', 'carro', 'envios', 'motocarga', 'carga'],
    region: 'MER',
  },
  {
    id: 'VE-MER-TUCANI',
    nombre: 'Tucaní',
    regionEnsayo: 'L',
    lat: 8.9679,
    lng: -71.2741,
    radio: 10,
    servicios: ['moto', 'carro', 'envios'],
    region: 'MER',
  },
  {
    id: 'VE-MERIDA',
    nombre: 'Mérida',
    regionEnsayo: 'L',
    lat: 8.579,
    lng: -71.169,
    radio: 12,
    servicios: ['moto', 'carro', 'envios'],
    region: 'L',
  },
  {
    id: 'VE-MIRANDA',
    nombre: 'Miranda',
    regionEnsayo: 'G',
    lat: 10.151,
    lng: -68.393,
    radio: 12,
    servicios: [],
    region: 'G',
  },
  {
    id: 'VE-NUEVABOLIVIA',
    nombre: 'Nueva Bolivia',
    regionEnsayo: 'L',
    lat: 9.14,
    lng: -71.091,
    radio: 12,
    servicios: [],
    region: 'L',
  },
  {
    id: 'VE-OCUMAREDELTUY',
    nombre: 'Ocumare del Tuy',
    regionEnsayo: 'M',
    lat: 10.118,
    lng: -66.775,
    radio: 12,
    servicios: [],
    region: 'M',
  },
  {
    id: 'VE-SANCARLOS',
    nombre: 'San Carlos',
    regionEnsayo: 'H',
    lat: 9.664,
    lng: -68.587,
    radio: 12,
    servicios: [],
    region: 'H',
  },
  {
    id: 'VE-SANCARLOSDELZULIA',
    nombre: 'San Carlos del Zulia',
    regionEnsayo: 'V',
    lat: 9.001,
    lng: -71.927,
    radio: 12,
    servicios: ['moto', 'carro', 'envios'],
    region: 'V',
  },
  {
    id: 'VE-SANFELIPE',
    nombre: 'San Felipe',
    regionEnsayo: 'U',
    lat: 10.34,
    lng: -68.743,
    radio: 12,
    servicios: [],
    region: 'U',
  },
  {
    id: 'VE-TACARIGUA',
    nombre: 'Tacarigua',
    regionEnsayo: 'G',
    lat: 10.086,
    lng: -67.92,
    radio: 12,
    servicios: ['moto', 'carro'],
    region: 'G',
  },
  {
    id: 'VE-UMUQUENA',
    nombre: 'Umuquena',
    regionEnsayo: 'S',
    lat: 8.267,
    lng: -72.064,
    radio: 12,
    servicios: ['moto', 'carro'],
    region: 'S',
  },
  {
    id: 'VE-YARITAGUA',
    nombre: 'Yaritagua',
    regionEnsayo: 'U',
    lat: 10.081,
    lng: -69.124,
    radio: 12,
    servicios: [],
    region: 'U',
  },
];
afterEach(olvidarCatalogoZonas);
async function ciudad() {
  const db = crearBasePruebas();
  await asegurarEsquema(db);
  for (const z of zonas) {
    await db
      .prepare(
        "INSERT INTO zonas(id,nombre,pais,moneda,zona_horaria,lat,lng,radio_km,activa,region) VALUES(?,?,'VE','USD','America/Caracas',?,?,?,1,?)",
      )
      .bind(z.id, z.nombre, z.lat, z.lng, z.radio, z.region)
      .run();
  }
  return db;
}
it('las 35 zonas conservan su centro y su ruta con los círculos de ensayo', async () => {
  const db = await ciudad();
  expect(new Set(zonas.map((z) => claveCiudadPublica(z.nombre))).size).toBe(35);
  expect(zonas.filter((z) => z.servicios.length)).toHaveLength(22);
  for (const z of zonas) {
    const t = TERRITORIOS_VE.find((t) => t.iso === z.regionEnsayo);
    expect(t).toBeDefined();
    expect(await celdaDeZonaConCatalogo({ DB: db }, z.id), z.id).toBe(t?.celda);
    expect((await cobertura(db, z.lat, z.lng)).zona?.id, z.id).toBe(z.id);
  }
});
it('el plan separa cada ciudad por región, conserva titular y dinero y deja el equipo en central', async () => {
  const db = await ciudad();
  const roles = ['cliente', 'restaurante', 'repartidor', 'admin'];
  for (const z of zonas)
    for (const rol of roles) {
      const id = z.id + '-' + rol;
      await db
        .prepare(
          "INSERT INTO usuarios(id,correo,nombre,rol,zona_id,clave_hash) VALUES(?,?,'Ensayo',?,?,'!prueba')",
        )
        .bind(id, id + '@ejemplo.com', rol, z.id)
        .run();
      await db
        .prepare(
          "INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES(?,?,'prepago','VE','USD',123,'carga')",
        )
        .bind('mov-' + id, id)
        .run();
    }
  // Lugar declarado y zona de servicio pueden ser distintos. No asignar
  // una cuenta sin zona ni duplicar una cuenta entre dos bases.
  await db
    .prepare(
      "UPDATE usuarios SET lugar_pais='VE',lugar_estado='V',lugar_ciudad='Caja Seca' WHERE id='VE-MER-TUCANI-cliente'",
    )
    .run();
  await db
    .prepare(
      "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,lugar_pais,lugar_estado,lugar_ciudad) VALUES('sin-zona','sin@ejemplo.com','Ensayo','cliente','!prueba','VE','V','Caja Seca')",
    )
    .run();
  const errores: string[] = [];
  for (const t of TERRITORIOS_VE) {
    const plan = await planDeMudanza(db, t.celda);
    const ids = zonas
      .filter((z) => z.regionEnsayo === t.iso)
      .flatMap((z) => roles.slice(0, 3).map((rol) => z.id + '-' + rol));
    const propios = new Set(plan.mudar.usuarios ?? []);
    const asientos = new Set(plan.mudar.libro ?? []);
    if (
      propios.size !== ids.length ||
      asientos.size !== ids.length ||
      ids.some((id) => !propios.has(id) || !asientos.has('mov-' + id))
    )
      errores.push(
        t.celda +
          ' ' +
          propios.size +
          '/' +
          ids.length +
          ' ' +
          ids.filter((id) => !propios.has(id) && id.endsWith('-cliente')).join(','),
      );
  }
  expect(errores).toEqual([]);
}, 90000);
