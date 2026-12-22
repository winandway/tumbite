import { describe, expect, it } from 'vitest';
import {
  EVENTOS_CON_AVISO,
  avisoEtapa,
  etapaDeEvento,
  leerIdPaquete,
  lineaComprador,
  nombreEtapa,
} from './flexComprador';

// C-FLEX-COMPRADOR: la línea de tiempo que ve el comprador en la app Divoox.
const ev = (tipo: string, en: string, detalle?: string) => ({ tipo, en, detalle });
const estados = (l: ReturnType<typeof lineaComprador>) =>
  l.pasos.map((p) => `${p.etapa}:${p.estado}`);

describe('línea de tiempo del comprador', () => {
  it('un paquete de China muestra todas las etapas, la de ahora resaltada y las que faltan', () => {
    const l = lineaComprador(
      [
        ev('creado', '2026-12-01 10:00:00'),
        ev('origen_recibido', '2026-12-02 08:00:00', 'Guangzhou'),
        ev('manifiesto_salida', '2026-12-03 09:00:00'),
        ev('aduana_entrada', '2026-12-15 12:00:00'),
      ],
      { siguiente: false },
    );
    expect(l.internacional).toBe(true);
    expect(estados(l)).toEqual([
      'registrado:hecha',
      'origen:hecha',
      'internacional:hecha',
      'aduana:actual',
      'pais:pendiente',
      'centro:pendiente',
      'ruta:pendiente',
      'siguiente:pendiente',
      'entregado:pendiente',
    ]);
    expect(l.pasos[1]!.detalle).toBe('Guangzhou');
    expect(l.pasos[3]!.en).toBe('2026-12-15 12:00:00');
  });

  it('un paquete local no muestra etapas internacionales ni el traslado que no tuvo', () => {
    const l = lineaComprador([ev('creado', 'a'), ev('registrado_centro', 'b')], {
      siguiente: false,
    });
    expect(l.internacional).toBe(false);
    expect(estados(l)).toEqual([
      'registrado:hecha',
      'centro:actual',
      'ruta:pendiente',
      'siguiente:pendiente',
      'entregado:pendiente',
    ]);
  });

  it('el traslado entre estados aparece cuando pasa', () => {
    const l = lineaComprador(
      [ev('creado', 'a'), ev('registrado_centro', 'b'), ev('traslado_salida', 'c')],
      { siguiente: false },
    );
    expect(estados(l)).toContain('traslado:actual');
  });

  it('«eres la próxima parada» solo con el paquete en la calle y sin problema', () => {
    const base = [ev('creado', 'a'), ev('registrado_centro', 'b'), ev('en_transito', 'c')];
    expect(estados(lineaComprador(base, { siguiente: true }))).toContain('siguiente:actual');
    expect(estados(lineaComprador(base, { siguiente: false }))).toContain('ruta:actual');
    const fallo = lineaComprador([...base, ev('entrega_fallida', 'd')], { siguiente: true });
    expect(estados(fallo)).toContain('siguiente:pendiente');
    expect(fallo.problema).toEqual({ tipo: 'fallida', en: 'd' });
  });

  it('entregado: todo hecho y sin problema aunque antes hubo un intento fallido', () => {
    const l = lineaComprador(
      [
        ev('creado', 'a'),
        ev('en_transito', 'b'),
        ev('entrega_fallida', 'c'),
        ev('en_transito', 'd'),
        ev('entregado', 'e'),
      ],
      { siguiente: true },
    );
    expect(l.problema).toBeNull();
    expect(l.pasos.every((p) => p.estado === 'hecha')).toBe(true);
    // La fecha de «en ruta» es la primera salida.
    expect(l.pasos.find((p) => p.etapa === 'ruta')!.en).toBe('b');
  });

  it('el retiro en el centro no muestra «en ruta» ni «próxima parada»', () => {
    const l = lineaComprador([ev('creado', 'a'), ev('registrado_centro', 'b')], {
      siguiente: false,
      seRetira: true,
    });
    expect(estados(l)).toEqual(['registrado:hecha', 'centro:actual', 'entregado:pendiente']);
  });

  it('los eventos que no conoce se ignoran (una etapa nueva nunca rompe la app)', () => {
    expect(etapaDeEvento('algo_nuevo')).toBeNull();
    expect(etapaDeEvento('constructor')).toBeNull();
    const l = lineaComprador([ev('creado', 'a'), ev('algo_nuevo', 'b')], { siguiente: false });
    expect(l.pasos[0]!.estado).toBe('actual');
  });

  it('cancelado y devuelto quedan como problema', () => {
    expect(
      lineaComprador([ev('creado', 'a'), ev('cancelado', 'b')], { siguiente: false }).problema,
    ).toEqual({ tipo: 'cancelado', en: 'b' });
  });

  it('textos en los dos idiomas y avisos solo de las etapas de antes de la ruta', () => {
    expect(nombreEtapa('pais', 'es', 'Venezuela')).toBe('Llegó a Venezuela');
    expect(nombreEtapa('pais', 'en', 'Venezuela')).toBe('Arrived in Venezuela');
    expect(nombreEtapa('ruta', 'en')).toBe('Out for delivery');
    expect(EVENTOS_CON_AVISO).toContain('aduana_entrada');
    expect(EVENTOS_CON_AVISO).toContain('traslado_llegada');
    // Esos ya los avisa C-AVISO-PAQUETE en el momento.
    expect(EVENTOS_CON_AVISO).not.toContain('en_transito');
    expect(EVENTOS_CON_AVISO).not.toContain('entregado');
    expect(EVENTOS_CON_AVISO).not.toContain('creado');
    expect(avisoEtapa('aduana', 'es', { empresa: 'X', tipo: 'aduana_liberado' }).titulo).toBe(
      'Salió de la aduana',
    );
  });
});

describe('leerIdPaquete (la ficha del paquete)', () => {
  it('el id del envío conserva sus guiones; el número de guía se limpia', () => {
    expect(leerIdPaquete('36482dd9-8ed3-4ba8-9902-b841fc40063d')).toEqual({
      envioId: '36482dd9-8ed3-4ba8-9902-b841fc40063d',
    });
    expect(leerIdPaquete(' dvx-3fzs 7eekvm ')).toEqual({ codigo: 'DVX3FZS7EEKVM' });
  });
});
