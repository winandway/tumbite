import { describe, expect, it } from 'vitest';
import { GuiaDelChat, loQueTapaElTeclado, topeDeLaCasilla } from './lugarDelChat';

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
  const guia = new GuiaDelChat(letra);
  guia.conectar((y) => {
    desde = Math.max(0, Math.min(y, alto - vista));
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
      for (const p of nuevas) guia.midioLugar(p.clave, y(p.clave));
      guia.midioContenido(alto);
    },
    arrastra(a: number) {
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
    p.guia.ir('pie');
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
    p.guia.ir('pie');
    expect(p.seVe('linea')).toBe(true);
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

describe('la marca dice la verdad', () => {
  const marca = (p: ReturnType<typeof pantalla>) => p.guia.marca('AVISO', 'LINEA');

  it('sin alto para la conversación no se vio nada: no va ninguna marca', () => {
    const p = pantalla();
    p.caja(0);
    p.pinta([...HILO, { clave: 'aviso', alto: 100 }, linea(110)], 'b');
    expect(marca(p)).toBeNull();
  });

  it('al abrir, sin que la persona toque nada, el aviso queda visto y sale su marca aun en la pantalla más chica', () => {
    // 86: lo que queda en 320 × 568 con la letra al máximo y el teclado abierto.
    for (const alto of [86, 140, 400]) {
      const p = pantalla(1.6);
      p.caja(alto);
      // Primero abre vacío; el hilo llega después, con el aviso y una captura que quedó en el borrador.
      p.pinta([{ clave: 'cabeza', alto: 110 }, linea(330)]);
      p.pinta(
        [
          ...HILO.slice(0, 3),
          { clave: 'extras', alto: 90 },
          { clave: 'aviso', alto: 260 },
          linea(330),
        ],
        'b',
      );
      p.guia.ir('pie');
      p.guia.llegaron({ cargados: ['a', 'b'], pendiente: false });
      expect(p.seVe('aviso')).toBe(true);
      expect(marca(p)).toBe('AVISO');
    }
  });

  it('un renglón a medias no cuenta', () => {
    const p = pantalla(1.6);
    p.caja(20);
    p.pinta([...HILO, { clave: 'aviso', alto: 100 }, linea(110)], 'b');
    expect(marca(p)).toBeNull();
  });

  it('la del aviso va cuando su comienzo estuvo a la vista, y sigue valiendo si después desliza', () => {
    const p = pantalla();
    p.caja(200);
    p.pinta([...HILO, { clave: 'aviso', alto: 100 }, linea(110)], 'b');
    p.arrastra(0);
    expect(marca(p)).toBe('AVISO');
  });

  it('si solo se vio la línea, quien tiene el aviso pendiente no manda la del aviso', () => {
    const p = pantalla();
    p.guia.ir('extras');
    p.guia.soltar();
    p.caja(120);
    p.pinta([...HILO, { clave: 'aviso', alto: 200 }, linea(110)], 'b');
    expect(marca(p)).toBeNull();
    p.arrastra(p.y('linea') - 5);
    expect(marca(p)).toBe('LINEA');
  });

  it('sin aviso, la de la línea va solo si se vio; y a quien atienden personas, ninguna', () => {
    const p = pantalla();
    p.guia.soltar();
    p.caja(120);
    p.pinta([...HILO, linea(110)], 'b');
    expect(marca(p)).toBeNull();
    p.guia.ir('pie');
    expect(marca(p)).toBe('LINEA');
    p.pinta(HILO, 'b');
    expect(marca(p)).toBeNull();
  });
});

describe('el teclado y la casilla', () => {
  it('el teclado quita su alto menos la barra de pestañas, y cerrado no quita nada', () => {
    expect(loQueTapaElTeclado(280, 60)).toBe(220);
    expect(loQueTapaElTeclado(0, 60)).toBe(0);
    expect(loQueTapaElTeclado(40, 60)).toBe(0);
  });

  it('la casilla llega a 120 si hay sitio y nunca baja de un renglón con la letra al máximo', () => {
    expect(topeDeLaCasilla(0)).toBe(120);
    expect(topeDeLaCasilla(400)).toBe(120);
    expect(topeDeLaCasilla(150)).toBe(94);
    expect(topeDeLaCasilla(60)).toBe(64);
  });
});
