import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { crearApi } from './api';
import {
  TEXTO_SIN_SERVICIO_EN_LUGAR,
  busquedaBloqueada,
  escucharRegionNoDisponible,
  jurisdiccionBloqueada,
  lugarBloqueado,
  lugarBloqueadoEnDatos,
  lugarSimulado,
  olvidarRegionNoDisponible,
  puntoBloqueado,
  regionNoDisponible,
} from './geobloqueo';

/** C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe): lo que comparten las apps, la web y el servidor. */
describe('C-GEOBLOQUEO-SANCIONES · compartido', () => {
  afterEach(() => olvidarRegionNoDisponible());

  it('la lista: Cuba, Irán, Corea del Norte, Siria y las regiones ocupadas', () => {
    for (const p of ['CU', 'cu', 'IR', 'KP', 'SY'])
      expect(jurisdiccionBloqueada({ pais: p })).toBe(p.toUpperCase());
    for (const p of ['US', 'VE', 'CO', 'PE', 'ES', 'UA', 'RU', '', null])
      expect(jurisdiccionBloqueada({ pais: p })).toBeNull();
    expect(jurisdiccionBloqueada({ pais: 'UA', regionCode: '43' })).toBe('UA-43');
    expect(jurisdiccionBloqueada({ pais: 'UA', regionCode: 'UA-14' })).toBe('UA-14');
    expect(jurisdiccionBloqueada({ pais: 'UA', regionCode: '30' })).toBeNull();
    expect(lugarSimulado('ua-43')).toEqual({ pais: 'UA', regionCode: '43', region: null });
    expect(lugarSimulado('Cuba')).toBeNull();
  });

  it('un 451 marcado del servidor avisa a la pantalla; otro error no', async () => {
    let avisos = 0;
    const quitar = escucharRegionNoDisponible(() => avisos++);
    const respuesta = (estado: number, cuerpo: unknown) =>
      (async () => new Response(JSON.stringify(cuerpo), { status: estado })) as typeof fetch;
    const otro = crearApi({ base: '', fetch: respuesta(422, { error: 'x' }) });
    await expect(otro.pedir('POST', '/datos/pedidos', {})).rejects.toThrow();
    expect(regionNoDisponible()).toBe(false);
    const bloqueada = crearApi({
      base: '',
      fetch: respuesta(451, {
        error: 'Divoox is not available in your region.',
        codigo: 'region_no_disponible',
      }),
    });
    await expect(bloqueada.pedir('POST', '/datos/pedidos', {})).rejects.toThrow(
      'Divoox is not available in your region.',
    );
    expect(regionNoDisponible()).toBe(true);
    expect(avisos).toBe(1);
    quitar();
  });

  it('las tres apps montan la pantalla «no disponible en tu región»', () => {
    for (const app of ['cliente', 'repartidor', 'restaurante']) {
      const raiz = readFileSync(
        resolve(__dirname, `../../../apps/${app}/src/app/_layout.tsx`),
        'utf8',
      );
      expect(raiz, app).toContain('<RegionNoDisponible />');
    }
    const web = readFileSync(resolve(__dirname, '../../../apps/panel/src/App.tsx'), 'utf8');
    expect(web).toContain('escucharRegionNoDisponible');
  });
});

/** C-LUGARES-SANCIONADOS (27 dic 2026, tercer correo de Stripe): la regla única para un lugar. */
describe('C-LUGARES-SANCIONADOS · la regla única', () => {
  it('el punto: dentro de cada lugar bloqueado sí; las ciudades vecinas no', () => {
    const dentro: [string, string, number, number][] = [
      ['La Habana', 'CU', 23.11, -82.37],
      ['Varadero', 'CU', 23.15, -81.25],
      ['Santiago de Cuba', 'CU', 20.02, -75.82],
      ['Guantánamo', 'CU', 20.14, -75.21],
      ['Teherán', 'IR', 35.69, 51.39],
      ['Shiraz', 'IR', 29.59, 52.58],
      ['Mashhad', 'IR', 36.3, 59.6],
      ['Tabriz', 'IR', 38.08, 46.29],
      ['Ahvaz', 'IR', 31.32, 48.67],
      ['Pionyang', 'KP', 39.03, 125.75],
      ['Damasco', 'SY', 33.51, 36.29],
      ['Alepo', 'SY', 36.2, 37.16],
      ['Simferópol', 'UA-43', 44.95, 34.1],
      ['Sebastopol', 'UA-43', 44.6, 33.53],
      ['Donetsk', 'UA-14', 48.0, 37.8],
      ['Mariúpol', 'UA-14', 47.1, 37.55],
      ['Luhansk', 'UA-09', 48.57, 39.31],
    ];
    const fuera: [string, number, number][] = [
      ['Miami', 25.76, -80.19],
      ['Cayo Hueso', 24.55, -81.78],
      ['Cancún', 21.16, -86.85],
      ['Kingston', 17.97, -76.79],
      ['Puerto Príncipe', 18.54, -72.34],
      ['Cabo Haitiano', 19.76, -72.2],
      ['Môle-Saint-Nicolas', 19.8, -73.38],
      ['Nasáu', 25.05, -77.35],
      ['Novi', 42.48, -83.47],
      ['Cuba, Misuri', 38.06, -91.4],
      ['Valencia', 10.16, -68.0],
      ['Basora', 30.51, 47.78],
      ['Erbil', 36.19, 44.01],
      ['Bakú', 40.41, 49.87],
      ['Herat', 34.35, 62.2],
      ['Dubái', 25.2, 55.27],
      ['Seúl', 37.57, 126.98],
      ['Paju', 37.76, 126.78],
      ['Dandong', 40.13, 124.39],
      ['Beirut', 33.89, 35.5],
      ['Trípoli', 34.44, 35.84],
      ['Irbid', 32.55, 35.85],
      ['Kilis', 36.72, 37.12],
      ['Antioquía', 36.2, 36.16],
      ['Taganrog', 47.22, 38.92],
      ['Kiev', 50.45, 30.52],
      ['Járkov', 49.99, 36.23],
    ];
    for (const [nombre, codigo, lat, lng] of dentro)
      expect(puntoBloqueado(lat, lng), nombre).toBe(codigo);
    for (const [nombre, lat, lng] of fuera) expect(puntoBloqueado(lat, lng), nombre).toBeNull();
    expect(puntoBloqueado('23.11', '-82.37')).toBe('CU');
    expect(puntoBloqueado(null, undefined)).toBeNull();
  });

  it('el texto: lo bloqueado no pasa y lo que se llama parecido sí', () => {
    for (const x of [
      'Cuba',
      'Calle 23, La Habana, Cuba 10400',
      'Vedado La Habana Cuba',
      'La Habana',
      'HAVANA',
      'Calle 23, La Habana',
      'Calle 23, La Habana, Cuba, 10400',
      'Calle 23, La Habana 10400',
      'Bayamo',
      'Varadero',
      'Holguín',
      'Camagüey',
      'Guantánamo',
      'Matanzas de Cuba',
      'Trinidad de Cuba',
      'Santiago de Cuba',
    ])
      expect(lugarBloqueado({ direccion: x }), x).toBe('CU');
    for (const x of [
      'Cuba, MO, USA',
      'Cuba, Missouri',
      'Little Havana, Miami, FL',
      "Vicente's Cuban Cuisine, Detroit, MI",
      'Calle Cuba, Caracas, Venezuela',
      'Varadero, Miami, FL',
      'Cuba, MO, 65453',
      'Little Havana',
      'Calle La Habana, Valencia',
      'Matanzas',
      'Trinidad',
      'Santiago',
      'Santa Clara',
      'Damasco',
      '100 Main St, Damascus, MD',
    ])
      expect(lugarBloqueado({ direccion: x }), x).toBeNull();
    // «La Habana» también es un pueblo de Venezuela: con su punto, decide el punto.
    expect(lugarBloqueado({ direccion: 'La Habana', lat: 10.16, lng: -68 })).toBeNull();
    for (const x of ['cu', 'ir', 'cub', 'comida cubana', 'Cuba, Missouri'])
      expect(busquedaBloqueada(x), x).toBeNull();
    for (const x of ['古巴', 'República de Cuba', 'Crimea', 'Donetsk oblast'])
      expect(busquedaBloqueada(x), x).toBeTruthy();
  });

  it('las formas de escribir lo mismo: código postal, provincia, separadores, tildes y alfabetos', () => {
    const malas: Record<string, string[]> = {
      CU: [
        'CUBA 10400',
        '10400 Cuba',
        '10400, La Habana, Cuba',
        '10400 La Habana, Cuba',
        'Calle 23 La Habana 10400 Cuba',
        'Calle 23; La Habana; Cuba',
        'Calle 23\nLa Habana\nCuba',
        'Calle 23\r\nLa Habana\r\nCUBA\r\n10400',
        'Calle 23 | La Habana | Cuba',
        'Calle 23 - La Habana - Cuba',
        'Calle 23, La Habana (Cuba)',
        'La Habana, Cuba.',
        'La Habana, Cuba, C.P. 10400',
        'La Habana, Cuba CP 10400',
        'La Habana, Cuba, ZIP 10400',
        'La Habana, CU 10400',
        'Matanzas 40100, Cuba',
        'Provincia de Matanzas 40100 Cuba',
        'Holguin 80100 Cuba',
        'CAMAGUEY, 70100',
        'Santa Clara, Villa Clara, 50100, Cuba',
        'Ciego de Ávila 65100',
        'Гавана, Куба',
        'La Habana [Cuba]',
        'La Habana · Cuba',
        'La Habana_Cuba',
        'Ｌａ Ｈａｂａｎａ， Ｃｕｂａ',
        'Havanna, Kuba',
        'La Habana, CUB',
        'La Habana, Cuba 🇨🇺',
        'La Habana, Cuba ❤️',
        'Calle 23, Cuba ✈️',
        'La Habana, Cuba, Caribbean',
        'Cuba, Havana, Vedado',
        'La Habana 10400 CU',
        'La Habana Vieja',
        'Calle 23, Centro Habana',
        '哈瓦那，古巴',
      ],
      IR: [
        'Tehran 11369 Iran',
        'Teherán; Irán',
        'Shiraz, 71000, Iran',
        'IRAN 11369',
        'Isfahan Iran',
      ],
      KP: ['Pyongyang 999093 North Korea', 'Pionyang; Corea del Norte', 'Hamhung North Korea'],
      SY: ['Damascus 00963 Syria', 'Damasco; Siria', 'Homs, Syria, 1000'],
      'UA-43': ['Yalta 98600 Crimea', 'Simferopol; Ukraine', 'Sevastopol, 99000', 'Ялта, Крым'],
      'UA-14': [
        'Donetsk, Donetsk Oblast, Ukraine, 83000',
        '83000 Donetsk',
        'Donetsk; Ucrania',
        "Donets'k, Ukraine",
        'Донецк, 83000',
      ],
      'UA-09': ['Luhansk 91000 Ukraine', 'Lugansk\nUcrania', "Luhans'k, 91000", 'Луганск'],
    };
    const pasan = Object.entries(malas).flatMap(([codigo, textos]) =>
      textos
        .filter((x) => lugarBloqueado({ direccion: x }) !== codigo)
        .map((x) => `${codigo}: ${x}`),
    );
    expect(pasan).toEqual([]);
    const buenas = [
      'Cuba, MO 65453',
      '65453 Cuba, MO, USA',
      'Cuba; Missouri; 65453',
      'Cuba, New York, 14727',
      'Cuba City, WI 53807',
      'Calle Cuba',
      'Calle Cuba 123',
      'C/ Cuba',
      'Siria 1000',
      'Calle 5 c/ Cuba',
      'Cuba 1250',
      'Cuba 1250, Maracay',
      'Calle 5 # 10-20 [Apto 3], Pereira',
      'Av. Bolívar · Valencia',
      'Avenida Cuba - Valencia',
      'Calle Cuba; Valencia; 2001',
      'Café Cuba',
      'Iran St, Houston, TX 77002',
      'Damascus, MD 20872',
      'Santa Clara, CA 95050',
      'Matanzas, Puerto Ordaz 8050',
      'Trinidad and Tobago',
      '123 Main St - Novi, MI 48375',
      'Seoul 04524, South Korea',
      'Kyiv 01001, Ukraine',
      'Donetsk, Rostov Oblast, Russia',
      '48375',
      '10400',
    ];
    expect(buenas.filter((x) => lugarBloqueado({ direccion: x }))).toEqual([]);
    for (const x of ['cuba 10400', 'la habana; cuba', 'iran 11369', 'куба'])
      expect(busquedaBloqueada(x), x).toBeTruthy();
    expect(busquedaBloqueada('cuba 65453 missouri')).toBeNull();
  });

  it('en cualquier idioma y alfabeto: ni se busca ni se acepta en la respuesta de Google', () => {
    const malas = [
      ...[
        'Куба',
        'Κούβα',
        'كوبا',
        'キューバ',
        '쿠바',
        '古巴',
        'קובה',
        'क्यूबा',
        'คิวบา',
        'Küba',
        'Kuuba',
      ],
      ...['ایران', 'إيران', 'イラン', '이란', 'Ιράν', 'İran', 'Иран', 'איראן', 'ईरान'],
      ...[
        '北朝鮮',
        '북한',
        'كوريا الشمالية',
        'Nordkorea',
        'Corée du Nord',
        'Coreia do Norte',
        '朝鲜',
      ],
      ...['سوريا', 'シリア', '시리아', 'Συρία', 'Suriye', 'Syrie', 'Syrien', 'Сирия', '敘利亞'],
      ...['Крым', 'クリミア', '크림반도', 'القرم', 'Κριμαία', 'Kırım', '克里米亞', 'Севастополь'],
      ...['Донецк', 'ドネツク', 'دونيتسك', '도네츠크', 'Donezk', '頓涅茨克'],
      ...['Луганск', 'ルハンシク', 'لوهانسك', '루한스크', 'Luhansk', '盧甘斯克'],
    ];
    expect(malas.filter((x) => !busquedaBloqueada(x))).toEqual([]);
    expect(malas.filter((x) => !lugarBloqueado({ direccion: x }))).toEqual([]);
    const conCiudad = [
      'Αβάνα، Κούβα',
      'ハバナ、キューバ',
      'هافانا، كوبا',
      '아바나, 쿠바',
      'La Havane, Cuba',
    ];
    expect(conCiudad.filter((x) => !lugarBloqueado({ direccion: x }))).toEqual([]);
    const ciudades = [
      'Гавана',
      'Αβάνα',
      'هافانا',
      'ハバナ',
      '아바나',
      '哈瓦那',
      'Havanna',
      'طهران',
      '평양',
    ];
    expect(ciudades.filter((x) => !lugarBloqueado({ direccion: x }))).toEqual([]);
    const buenas = [
      ...[
        'Calle 8, Iraan',
        'Calle Siria, Caracas',
        'María Siria, Valencia',
        'Barrio Cuba, Pereira',
      ],
      ...['Cuba, MO', 'Calle Cuba', 'Barrio Cuba', 'Cuba, Pereira'],
      ...['Ira', 'Siri', 'Kubo', 'Sirio', 'Calle Sirio, Valencia', 'Kube Ave, Detroit, MI', 'Eron'],
      ...[
        '대한민국',
        '서울, 대한민국',
        '한국',
        '크림',
        'South Korea',
        'Südkorea',
        '韓国',
        'Київ, Україна',
      ],
      ...[
        'De Krim, Netherlands',
        'Al Qurm, Muscat, Oman',
        'القرم، مسقط، عمان',
        'السعودية',
        'العراق',
      ],
      ...[
        'क्यूबेक',
        'Москва, Россия',
        '東京都, 日本',
        '加拉加斯, 委内瑞拉',
        'カラカス、ベネズエラ',
      ],
    ];
    expect(buenas.filter((x) => busquedaBloqueada(x))).toEqual([]);
    expect(buenas.filter((x) => lugarBloqueado({ direccion: x }))).toEqual([]);
  });

  it('el barrio Cuba de Pereira y los pueblos Cuba de Estados Unidos: con su punto al lado, pasan', () => {
    const PEREIRA = { lat: 4.7936, lng: -75.7387 };
    const MISURI = { lat: 38.0628, lng: -91.4035 };
    const NUEVA_YORK = { lat: 42.2176, lng: -78.2753 };
    const ILLINOIS = { lat: 40.4959, lng: -90.1943 };
    const buenas: [string, object][] = [
      ['Mz 3 - Cuba', PEREIRA],
      ['Calle 5 (Cuba)', PEREIRA],
      ['Cra 25 # 70-10, Cuba', PEREIRA],
      ['Cra 25 # 70-10, Cuba, 660001', PEREIRA],
      ['200 W Washington Blvd, Cuba', MISURI],
      ['15 Water St, Cuba 14727', NUEVA_YORK],
      ['Main St, Cuba', ILLINOIS],
    ];
    for (const [direccion, p] of buenas) {
      expect(lugarBloqueadoEnDatos({ direccion, ...p }), direccion).toBeNull();
      if ('lat' in p) expect(lugarBloqueado({ direccion, ...p }), direccion).toBeNull();
    }
    // El texto suelto, el país solo, una ciudad de la isla o un punto en otra parte: igual que siempre.
    const malas: [string, object][] = [
      ['Mz 3 - Cuba', {}],
      ['Mz 3 - Cuba', { pais: 'CO' }],
      ['200 W Washington Blvd, Cuba', { country: 'US' }],
      // Revisor de calidad: con cualquier punto de Estados Unidos o Colombia entraban estas.
      ...[
        'Calle 12 #305, Cárdenas, Cuba',
        'Calle 5, Playa, Cuba',
        'Calle Obispo 252, Cuba',
        'Calle 1, Morón, Cuba',
        'Calle 1, Nueva Gerona, Cuba',
      ].flatMap((x): [string, object][] => [
        [x, { lat: 25.7617, lng: -80.1918 }],
        [x, { lat: 4.711, lng: -74.0721 }],
        [x, { pais: 'US' }],
      ]),
      // Manda el punto: dentro de la isla no hay país que valga.
      ['Calle 23, Cuba', { lat: 23.1136, lng: -82.3666, pais: 'CO' }],
      ['Mz 3 - Cuba', { lat: 20.0247, lng: -75.8219, pais: 'CO' }],
      ['Calle 5 (Cuba)', {}],
      ['Cuba', MISURI],
      ['Cuba', { pais: 'US' }],
      ['República de Cuba', MISURI],
      ['Calle 23, La Habana, Cuba', MISURI],
      ['Calle 23 Vedado, Cuba', PEREIRA],
      ['Calle 23, Matanzas, Cuba', { pais: 'CO' }],
      ['Calle 23, Cuba', { lat: 23.1136, lng: -82.3666 }],
      ['Calle 23, Cuba', { lat: 20.0247, lng: -75.8219, pais: 'US' }],
      ['Calle 23, Cuba', { lat: 40.4168, lng: -3.7038 }],
      ['Calle 23, Cuba', { pais: 'ES' }],
      ['Calle 23, Cuba', { pais: 'CU' }],
      ['Calle 1, Tehran, Iran', MISURI],
      ['Calle 1, Siria', PEREIRA],
    ];
    for (const [direccion, p] of malas)
      expect(
        lugarBloqueadoEnDatos({ direccion, ...p }),
        `${direccion} ${JSON.stringify(p)}`,
      ).toBeTruthy();
    // Un punto sirve para una dirección, no para la de al lado.
    for (const dato of [
      { direccionRecogida: '1 Main St, Cuba, MO', direccionEntrega: 'Calle 12, Cuba', ...MISURI },
      { direccion: 'Main St, Cuba', direccionFacturacion: 'Calle 12, Cárdenas, Cuba', ...MISURI },
      { direccion: 'Calle 23, Cuba', ...MISURI, lugarLat: 40.4168, lugarLng: -3.7 },
    ])
      expect(lugarBloqueadoEnDatos(dato), JSON.stringify(dato)).toBeTruthy();
  });

  it('lo que manda una pantalla: en cualquier nivel, con cualquier nombre de punto', () => {
    const habana = { lat: 23.11, lng: -82.37 };
    for (const [que, datos] of Object.entries({
      suelto: habana,
      anidado: { destino: { punto: habana } },
      lista: { paradas: [{ lat: 25.7, lng: -80.2 }, habana] },
      prefijo: { negocio_lat: 23.11, negocio_lng: -82.37 },
      camello: { destinoLat: 23.11, destinoLng: -82.37 },
      texto: { direccionEntrega: 'Calle 23, La Habana, Cuba' },
      ciudadSola: { direccion: 'La Habana' },
      pais: { pais: 'CU' },
      ciudad: { ciudad: 'La Habana, Cuba' },
      area: { poligono: [[23.11, -82.37]] },
    }))
      expect(lugarBloqueadoEnDatos(datos), que).toBeTruthy();
    for (const datos of [
      { ciudad: 'Cuba', pais: 'US', lat: 38.06, lng: -91.4 },
      { nota: 'quiero un sándwich de Cuba' },
      { direccion: 'La Habana', lat: 10.16, lng: -68 },
      { texto: 'soy de La Habana, Cuba' },
      // Bloqueamos lugares, no personas: quien nació allá y vive en Miami pasa.
      {
        nombre: 'Yoel Pérez',
        nacionalidad: 'CU',
        lugarNacimiento: 'La Habana, Cuba',
        paisDocumento: 'CU',
        direccion: '100 SW 8th St, Miami, FL',
      },
      { nombre: 'Cuba' },
      { poligono: [[10.1, -68]] },
      null,
      'Cuba',
    ])
      expect(lugarBloqueadoEnDatos(datos)).toBeNull();
  });

  it('no pesa: un lote de 300 puntos se mira en pocos milisegundos', () => {
    const lote = {
      puntos: Array.from({ length: 300 }, (_, i) => ({
        lat: 10.1 + i / 1e4,
        lng: -68,
        precision: 5,
      })),
    };
    lugarBloqueadoEnDatos(lote);
    const antes = performance.now();
    for (let i = 0; i < 20; i++) expect(lugarBloqueadoEnDatos(lote)).toBeNull();
    const ms = (performance.now() - antes) / 20;
    expect(ms).toBeLessThan(50);
  });

  it('el aviso no nombra ningún país', () => {
    for (const t of Object.values(TEXTO_SIN_SERVICIO_EN_LUGAR))
      expect(t).not.toMatch(/cuba|ir[aá]n|corea|korea|siria|syria|crimea|古巴/i);
  });
});
