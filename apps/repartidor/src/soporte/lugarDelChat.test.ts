import { describe, expect, it } from 'vitest';
import { AVISO_DEL_NO, textosLineaIa } from '@tumbite/compartido';
import {
  CORTE_LINEA,
  GuiaDelChat,
  loQueTapaElTeclado,
  renglonesHasta,
  topeDeLaCasilla,
  vaJusto,
} from './lugarDelChat';

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (27 dic 2026) — todos los países, Driver fuera del iPhone. Una pantalla de mentira que
 * mide y desliza como la de verdad: a dónde va la conversación y qué marca sale.
 */
type Pieza = { clave: string; alto: number };
function pantalla(letra = 1) {
  let desde = 0;
  let vista = 0;
  let alto = 0;
  let piezas: Pieza[] = [];
  let espera: (() => void) | undefined;
  const guia = new GuiaDelChat(letra, (hacer) => {
    espera = hacer;
  });
  /** Pasa el rato de quedarse quieta. */
  const asienta = () => {
    const hacer = espera;
    espera = undefined;
    hacer?.();
  };
  guia.conectar((y, animado) => {
    const meta = Math.max(0, Math.min(y, alto - vista));
    // Con animación el teléfono avisa de cada posición por la que pasa, como si se hubiera parado ahí.
    if (animado)
      for (let n = 1; n < 20; n++) guia.deslizo(Math.round(desde + ((meta - desde) * n) / 20));
    desde = meta;
    guia.deslizo(desde);
  });
  const y = (clave: string) => {
    let suma = 0;
    for (const p of piezas) {
      if (p.clave === clave) return suma;
      suma += p.alto;
    }
    return NaN;
  };
  return {
    guia,
    asienta,
    y,
    desde: () => desde,
    alFinal: () => desde === Math.max(0, alto - vista),
    seVe: (clave: string) => y(clave) >= desde && y(clave) < desde + vista,
    caja(nueva: number) {
      vista = nueva;
      desde = Math.max(0, Math.min(desde, alto - vista));
      guia.midioVista(vista);
    },
    pinta(nuevas: Pieza[], ultimo?: string) {
      piezas = nuevas;
      alto = nuevas.reduce((n, p) => n + p.alto, 0);
      const hay = (c: string) => nuevas.some((p) => p.clave === c);
      guia.mostrando({ conLinea: hay('linea'), conAviso: hay('aviso'), ultimo });
      for (const p of nuevas) guia.midioLugar(p.clave, y(p.clave), p.alto);
      guia.midioContenido(alto);
    },
    arrastra(a: number) {
      asienta();
      guia.soltar();
      desde = a;
      guia.deslizo(a);
    },
  };
}
const HILO = [
  { clave: 'cabeza', alto: 70 },
  { clave: 'm:a', alto: 300 },
  { clave: 'm:b', alto: 260 },
  { clave: 'extras', alto: 30 },
];
const linea = (alto: number) => ({ clave: 'linea', alto });

describe('dónde arranca la conversación', () => {
  it('si la línea cabe, arranca al final; si no cabe, en su comienzo', () => {
    const p = pantalla();
    p.caja(300);
    p.pinta([...HILO, linea(110)], 'b');
    expect(p.alFinal()).toBe(true);
    const baja = pantalla(1.6);
    baja.caja(120);
    baja.pinta([...HILO, linea(330)], 'b');
    expect(baja.desde()).toBe(baja.y('linea') - 4);
  });

  it('con el aviso de quien dijo «no», arranca en el comienzo del aviso, también con una captura en el borrador', () => {
    const p = pantalla(1.6);
    p.caja(140);
    p.pinta([...HILO, { clave: 'aviso', alto: 200 }, linea(330)], 'b');
    expect(p.desde()).toBe(p.y('aviso') - 4);
    p.pinta(
      [
        ...HILO.slice(0, 3),
        { clave: 'extras', alto: 90 },
        { clave: 'aviso', alto: 200 },
        linea(330),
      ],
      'b',
    );
    p.guia.ir('pie');
    expect(p.desde()).toBe(p.y('aviso') - 4);
  });

  it('al abrirse el teclado la caja se achica y la línea sigue a la vista', () => {
    const p = pantalla();
    p.caja(400);
    p.pinta([...HILO, linea(110)], 'b');
    p.guia.vaAEnviar();
    p.caja(90);
    expect(p.seVe('linea')).toBe(true);
  });

  it('un mensaje nuevo se ve al llegar aunque la línea no quepa, y aunque la persona hubiera deslizado', () => {
    const p = pantalla(1.6);
    p.caja(200);
    p.pinta([...HILO, linea(330)], 'b');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    expect(p.seVe('linea')).toBe(true);
    p.arrastra(0);
    p.pinta(
      [...HILO.slice(0, 3), { clave: 'm:c', alto: 180 }, { clave: 'extras', alto: 30 }, linea(330)],
      'c',
    );
    p.guia.llegaron({ cargados: ['a', 'b', 'c'], pendiente: false });
    expect(p.desde()).toBe(p.y('m:c') - 4);
    // Al escribir el siguiente, la línea vuelve: en cada envío, no solo el primero.
    p.guia.vaAEnviar();
    expect(p.desde()).toBe(p.y('linea') - 4);
  });

  it('con texto ya escrito, si un mensaje saca la línea, vuelve al seguir escribiendo o al tocar la casilla', () => {
    const p = pantalla(1.6);
    p.caja(150);
    p.pinta([...HILO, linea(330)], 'b');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    p.guia.vaAEnviar();
    p.pinta(
      [...HILO.slice(0, 3), { clave: 'm:c', alto: 400 }, { clave: 'extras', alto: 30 }, linea(330)],
      'c',
    );
    p.guia.llegaron({ cargados: ['a', 'b', 'c'], pendiente: false });
    expect(p.seVe('linea')).toBe(false);
    p.guia.escribe(false);
    expect(p.seVe('linea')).toBe(true);
    // Solo esa tecla: si después sube a releer, las siguientes no la mueven.
    p.arrastra(40);
    p.guia.escribe(false);
    expect(p.desde()).toBe(40);
  });

  it('cada tecla no devuelve la vista: quien sube a releer mientras escribe se queda ahí', () => {
    const p = pantalla(1.6);
    p.caja(150);
    p.pinta([...HILO, linea(330)], 'b');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    p.arrastra(0);
    // La primera letra de un mensaje vacío sí la trae.
    p.guia.escribe(true);
    expect(p.seVe('linea')).toBe(true);
    p.arrastra(60);
    p.guia.escribe(false);
    p.guia.escribe(false);
    expect(p.desde()).toBe(60);
    // Y al tocar la casilla, también.
    p.guia.vaAEnviar();
    expect(p.seVe('linea')).toBe(true);
  });

  it('si llegó algo pero la persona ya deslizó a leerlo, la tecla no la mueve', () => {
    const p = pantalla(1.6);
    p.caja(150);
    p.pinta([...HILO, linea(330)], 'b');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    p.pinta(
      [...HILO.slice(0, 3), { clave: 'm:c', alto: 400 }, { clave: 'extras', alto: 30 }, linea(330)],
      'c',
    );
    p.guia.llegaron({ cargados: ['a', 'b', 'c'], pendiente: false });
    p.arrastra(p.y('m:c') + 100);
    p.guia.escribe(false);
    expect(p.desde()).toBe(p.y('m:c') + 100);
  });

  it('si ya se ve todo, tocar la casilla y escribir no mueven nada', () => {
    const p = pantalla();
    p.caja(320);
    p.pinta([...HILO, { clave: 'aviso', alto: 100 }, linea(110)], 'b');
    const antes = p.desde();
    p.guia.vaAEnviar();
    p.guia.vaAEnviar();
    expect(p.desde()).toBe(antes);
    expect(p.alFinal()).toBe(true);
  });

  it('la consulta de cada ocho segundos no le mueve la vista a quien está leyendo arriba', () => {
    const p = pantalla();
    p.caja(300);
    p.pinta([...HILO, linea(110)], 'b');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    p.arrastra(40);
    p.pinta([...HILO, linea(112)], 'b');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    expect(p.desde()).toBe(40);
  });
});

/** Renglones de `alto` con ese texto, partidos a lo ancho como lo haría el teléfono. */
function renglones(texto: string, letras: number, alto: number) {
  const salida: string[] = [];
  for (const palabra of texto.split(' ')) {
    const ultimo = salida.at(-1);
    if (ultimo !== undefined && `${ultimo}${palabra}`.length <= letras)
      salida[salida.length - 1] = `${ultimo}${palabra} `;
    else salida.push(`${palabra} `);
  }
  return salida.map((t, n) => ({ y: n * alto, alto, texto: t }));
}

describe('qué hay que haber visto: renglones reales, hasta el corte del auditor', () => {
  it('el corte está en la línea de cada idioma y el aviso llega hasta la frase que corta', () => {
    for (const i of ['es', 'en'] as const) expect(textosLineaIa(i).linea).toContain(CORTE_LINEA[i]);
    expect(AVISO_DEL_NO.es).toContain('No usen mis datos');
    expect(AVISO_DEL_NO.en).toContain('Don’t use my data');
  });

  it('cuenta los renglones hasta «tus mensajes» o «your messages», también si la frase queda partida en dos', () => {
    for (const i of ['es', 'en'] as const)
      for (const letras of [14, 22, 26, 34, 60]) {
        const l = renglones(textosLineaIa(i).linea, letras, 27);
        const hasta = renglonesHasta(l, CORTE_LINEA[i]);
        const texto = hasta.map((x) => x.texto).join('');
        expect(texto).toContain(CORTE_LINEA[i]);
        expect(
          hasta
            .slice(0, -1)
            .map((x) => x.texto)
            .join('')
            .includes(CORTE_LINEA[i]),
        ).toBe(false);
      }
  });

  it('une el corte aunque Android lo parta: «tus» al final de un renglón y «mensajes» en el siguiente', () => {
    // Con y sin el espacio que Android a veces se come al partir.
    for (const partidos of [
      ['Lo que recibe: ', 'tus ', 'mensajes ', 'y tus fotos.'],
      ['Lo que recibe: tus', 'mensajes y', 'tus fotos.'],
    ]) {
      const l = partidos.map((texto, n) => ({ y: n * 27, alto: 27, texto }));
      const hasta = renglonesHasta(l, CORTE_LINEA.es);
      expect(hasta.at(-1)?.texto).toContain('mensajes');
      expect(hasta).toHaveLength(partidos.findIndex((t) => t.includes('mensajes')) + 1);
    }
  });

  it('si el corte no aparece, se exige todo', () => {
    const l = renglones('uno dos tres cuatro', 6, 20);
    expect(renglonesHasta(l, 'otra cosa')).toHaveLength(l.length);
    expect(renglonesHasta(l)).toHaveLength(l.length);
  });
});

describe('la marca dice la verdad', () => {
  const marca = (p: ReturnType<typeof pantalla>) => {
    p.asienta();
    return p.guia.marca('AVISO', 'LINEA');
  };
  type Medida = { idioma: 'es' | 'en'; letrasAviso: number; letrasLinea: number; escala: number };
  /** Abre el chat con sus renglones reales. `aviso`: la persona tiene un «no» pendiente. */
  function abre(vista: number, m: Medida, conAviso: boolean) {
    const p = pantalla(m.escala);
    const aviso = renglones(AVISO_DEL_NO[m.idioma], m.letrasAviso, 20 * m.escala);
    const texto = renglones(textosLineaIa(m.idioma).linea, m.letrasLinea, 17 * m.escala);
    p.caja(vista);
    p.pinta(
      [
        ...HILO,
        ...(conAviso ? [{ clave: 'aviso', alto: aviso.length * 20 * m.escala }] : []),
        linea(texto.length * 17 * m.escala),
      ],
      'b',
    );
    if (conAviso) p.guia.midioRenglones('aviso', aviso);
    p.guia.midioRenglones('linea', texto, CORTE_LINEA[m.idioma]);
    p.guia.ir('pie');
    p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    p.asienta();
    return p;
  }
  // Letras por renglón con Montserrat, sacadas del ancho de la fuente.
  const MAX_320 = { letrasAviso: 23, letrasLinea: 26, escala: 1.6 };
  const MAX_360 = { letrasAviso: 26, letrasLinea: 30, escala: 1.6 };
  const NORMAL_360 = { letrasAviso: 40, letrasLinea: 46, escala: 1 };

  it('sin «no» pendiente sale sola en la pantalla más chica con la letra al máximo, y el teclado no la borra', () => {
    for (const idioma of ['es', 'en'] as const) {
      const p = abre(200, { idioma, ...MAX_320 }, false);
      expect(marca(p)).toBe('LINEA');
      p.guia.vaAEnviar();
      p.caja(43);
      expect(marca(p)).toBe('LINEA');
    }
  });

  it('con «no» pendiente, abrir, tocar y escribir bastan en los tamaños acordados', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const [vista, m] of [
        [290, NORMAL_360],
        [370, MAX_360],
      ] as const) {
        const p = abre(vista, { idioma, ...m }, true);
        expect(p.seVe('aviso')).toBe(true);
        p.guia.vaAEnviar();
        p.caja(vista - 166);
        p.guia.vaAEnviar();
        expect(marca(p)).toBe('AVISO');
      }
  });

  it('aviso a medias, aunque la línea se vea entera: sin «/aviso»; al deslizar lo que faltaba, se suma y va', () => {
    const p = abre(200, { idioma: 'es', ...MAX_320 }, true);
    p.guia.vaAEnviar();
    expect(p.seVe('linea')).toBe(true);
    expect(marca(p)).toBe('LINEA');
    p.arrastra(p.y('linea') - 200);
    expect(marca(p)).toBe('AVISO');
  });

  it('lo que pasa de largo al llegar un mensaje no cuenta como visto', () => {
    const p = abre(200, { idioma: 'es', ...MAX_320 }, true);
    p.guia.vaAEnviar();
    p.asienta();
    // Manda, y la conversación sube de la línea a su mensaje cruzando el aviso, que solo se vio a medias.
    const aviso = p.y('linea') - p.y('aviso');
    p.pinta(
      [
        ...HILO.slice(0, 3),
        { clave: 'm:c', alto: 180 },
        { clave: 'extras', alto: 30 },
        { clave: 'aviso', alto: aviso },
        linea(300),
      ],
      'c',
    );
    p.guia.llegaron({ cargados: ['a', 'b', 'c'], pendiente: false });
    expect(p.seVe('m:c')).toBe(true);
    expect(marca(p)).toBe('LINEA');
  });

  it('aviso entero y línea sin ver: no va; al tocar la casilla se ve la línea y va', () => {
    const p = abre(265, { idioma: 'es', ...MAX_320 }, true);
    expect(marca(p)).toBeNull();
    p.guia.vaAEnviar();
    expect(marca(p)).toBe('AVISO');
  });

  it('solo el primer renglón de la línea no cuenta; el corte visto en dos partes, sí', () => {
    const p = abre(35, { idioma: 'es', ...MAX_320 }, false);
    expect(marca(p)).toBeNull();
    p.arrastra(p.y('linea') + 27);
    expect(marca(p)).toBeNull();
    p.arrastra(p.y('linea') + 54);
    p.arrastra(p.y('linea') + 81);
    expect(marca(p)).toBe('LINEA');
  });

  it('sin alto para la conversación no se vio nada: no va ninguna marca', () => {
    const p = abre(0, { idioma: 'es', ...NORMAL_360 }, true);
    p.guia.vaAEnviar();
    expect(marca(p)).toBeNull();
  });

  it('sin renglones medidos (la web) se exige el bloque entero, sumando partes', () => {
    const p = pantalla();
    p.caja(80);
    p.pinta([...HILO, linea(119)], 'b');
    expect(marca(p)).toBeNull();
    p.arrastra(p.y('linea') + 39);
    expect(marca(p)).toBe('LINEA');
  });

  it('si cambian los renglones, lo contado a medias empieza de nuevo', () => {
    const p = abre(35, { idioma: 'es', ...MAX_320 }, false);
    p.arrastra(0);
    p.guia.midioRenglones('linea', renglones(textosLineaIa('es').linea, 60, 27), CORTE_LINEA.es);
    p.arrastra(p.y('linea') + 27);
    expect(marca(p)).toBeNull();
  });

  it('a quien atienden personas no le sale ninguna', () => {
    const p = abre(300, { idioma: 'es', ...NORMAL_360 }, false);
    p.pinta(HILO, 'b');
    expect(marca(p)).toBeNull();
  });
});

describe('Android coloca antes de acomodar lo que se pintó', () => {
  /**
   * React Native ejecuta las órdenes de deslizar antes de acomodar las vistas del mismo lote: la conversación se queda
   * donde le alcance con el alto VIEJO, y si no se movió ni siquiera avisa.
   */
  function android() {
    let desde = 0;
    let acomodado = 0;
    let espera: (() => void) | undefined;
    let ordenes = 0;
    const VISTA = 200;
    const guia = new GuiaDelChat(1.6, (hacer) => {
      espera = hacer;
    });
    guia.conectar((y) => {
      ordenes++;
      const llega = Math.max(0, Math.min(y, acomodado - VISTA));
      if (llega === desde) return;
      desde = llega;
      guia.deslizo(desde);
    });
    const LINEA = renglones(textosLineaIa('es').linea, 26, 27);
    const alto = 660 + LINEA.length * 27;
    const medidas = [
      () => guia.midioVista(VISTA),
      () => guia.midioContenido(alto),
      () => guia.midioLugar('linea', 660, LINEA.length * 27),
      () => guia.midioLugar('extras', 630, 30),
      () => guia.midioRenglones('linea', LINEA, CORTE_LINEA.es),
      () => guia.midioLugar('m:b', 370, 260),
      () => guia.midioLugar('m:a', 70, 300),
    ];
    guia.mostrando({ conLinea: true, conAviso: false, ultimo: 'b' });
    guia.ir('pie');
    guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
    return {
      guia,
      medidas,
      desde: () => desde,
      ordenes: () => ordenes,
      acomoda: (hasta = alto) => (acomodado = hasta),
      dedo(y: number) {
        guia.soltar();
        desde = y;
        guia.deslizo(y);
      },
      pasa(veces: number) {
        for (let n = 0; n < veces; n++) {
          const hacer = espera;
          espera = undefined;
          hacer?.();
        }
      },
      hayEspera: () => espera !== undefined,
      marca: () => guia.marca('AVISO', 'LINEA'),
    };
  }

  it('con las medidas en cualquier orden y lo pintado acomodándose tarde, la línea queda a la vista y sale la marca', () => {
    for (let vuelta = 0; vuelta < 7; vuelta++) {
      const p = android();
      const orden = [...p.medidas.slice(vuelta), ...p.medidas.slice(0, vuelta)];
      if (vuelta % 2) orden.reverse();
      for (const medir of orden) medir();
      p.pasa(2);
      expect(p.marca()).toBeNull();
      p.acomoda();
      p.pasa(2);
      expect(p.desde()).toBe(656);
      expect(p.marca()).toBe('LINEA');
      // Ya llegó: nadie sigue empujando.
      const van = p.ordenes();
      p.pasa(5);
      expect(p.ordenes()).toBe(van);
      expect(p.hayEspera()).toBe(false);
    }
  });

  it('si la persona desliza antes de que llegue, no se la mueve', () => {
    const p = android();
    for (const medir of p.medidas) medir();
    p.pasa(1);
    p.acomoda();
    p.dedo(120);
    p.pasa(5);
    expect(p.desde()).toBe(120);
  });

  it('si al tocar la casilla la línea ya se ve entera, se olvida lo que faltaba y no se mueve', () => {
    const p = android();
    for (const medir of p.medidas) medir();
    // Quedó seis puntos antes de su sitio, con la línea entera a la vista.
    p.acomoda(850);
    p.pasa(1);
    expect(p.desde()).toBe(650);
    p.guia.vaAEnviar();
    p.acomoda();
    p.pasa(5);
    expect(p.desde()).toBe(650);
    expect(p.marca()).toBe('LINEA');
  });

  it('si nunca puede llegar, deja de intentarlo; la medida siguiente lo vuelve a poner', () => {
    const p = android();
    for (const medir of p.medidas) medir();
    p.pasa(100);
    expect(p.hayEspera()).toBe(false);
    p.acomoda();
    p.medidas[1]?.();
    expect(p.desde()).toBe(656);
  });
});

describe('el teclado y la casilla', () => {
  it('el teclado quita su alto menos la barra de pestañas, y cerrado no quita nada', () => {
    expect(loQueTapaElTeclado(280, 60)).toBe(220);
    expect(loQueTapaElTeclado(0, 60)).toBe(0);
    expect(loQueTapaElTeclado(40, 60)).toBe(0);
  });

  it('solo se achica cuando falta sitio: los tamaños normales no se mueven', () => {
    expect(vaJusto(301, 0)).toBe(true); // 320 × 568 con la letra al máximo
    expect(vaJusto(395, 0)).toBe(false); // 360 × 640 con letra normal
    expect(vaJusto(620, 0)).toBe(false);
    expect(vaJusto(395, 166)).toBe(true);
    expect(vaJusto(0, 0)).toBe(false);
  });

  it('la casilla: un renglón si está vacía y falta sitio; escrita crece hasta 120 sin dejar la conversación en nada', () => {
    const base = { altoLibre: 400, justo: false, vacia: true, renglon: 66 };
    expect(topeDeLaCasilla(base)).toBe(120);
    expect(topeDeLaCasilla({ ...base, justo: true })).toBe(66);
    expect(topeDeLaCasilla({ ...base, justo: true, vacia: false })).toBe(120);
    expect(topeDeLaCasilla({ ...base, altoLibre: 150, justo: true, vacia: false })).toBe(94);
    expect(topeDeLaCasilla({ ...base, altoLibre: 60, justo: true, vacia: false })).toBe(66);
    expect(topeDeLaCasilla({ ...base, altoLibre: 0 })).toBe(120);
  });
});
