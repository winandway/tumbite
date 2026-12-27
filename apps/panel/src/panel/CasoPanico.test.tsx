// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CasoPanico, type CasoPanicoDatos } from './CasoPanico';

/**
 * C-PANICO-PREGUNTA: la tarjeta del caso dice en qué está (rojo «Llamar ya», verde «sin querer»,
 * ámbar esperando), cuántas veces tocó, deja llamar y escribir con las preguntas listas, y cierra
 * con opciones: «Fue sin querer» solo si la persona lo dijo, y «Otro» pide escribir.
 */
afterEach(cleanup);

const caso = (extra: Record<string, unknown> = {}): CasoPanicoDatos => ({
  id: 'p1',
  operacion_id: 'op1',
  rol: 'pasajero',
  nombre: 'Pasajero De Ejemplo',
  creado_en: '2026-12-16 18:00:00',
  toques: 1,
  respuesta: null,
  escalada_en: null,
  cliente_nombre: 'Pasajero De Ejemplo',
  cliente_telefono: '+1 555 0100',
  conductor_nombre: 'Conductor De Ejemplo',
  conductor_telefono: null,
  ...extra,
});

function montar(c: CasoPanicoDatos) {
  const pedir = vi.fn().mockResolvedValue({ mensajes: [] });
  const alCerrar = vi.fn();
  render(
    <CasoPanico
      caso={c}
      idioma="es"
      pedir={pedir as never}
      rutaChat="/chat"
      rutaCerrar="/cerrar"
      rutaTomar="/tomar"
      alCerrar={alCerrar}
    />,
  );
  return { pedir, alCerrar };
}

describe('C-PANICO-PREGUNTA: la tarjeta del caso', () => {
  it('rojo cuando pidió ayuda, dice «tocó 2 veces» y abre el chat de una', async () => {
    const { pedir } = montar(caso({ respuesta: 'ayuda', toques: 2 }));
    expect(screen.getByRole('alert').textContent).toContain('LLAMAR YA');
    expect(screen.getByText('Tocó 2 veces')).toBeTruthy();
    expect(
      screen
        .getByText(/Llamar al pasajero/)
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('tel:+15550100');
    await screen.findByText('Todavía no hay mensajes.');
    expect(pedir).toHaveBeenCalledWith('GET', '/chat');
    // La pregunta lista se manda tal cual por el canal oficial.
    fireEvent.change(screen.getByLabelText('Pregunta lista'), { target: { value: '1' } });
    expect(pedir).toHaveBeenCalledWith('POST', '/chat', { texto: '¿Dónde estás ahora?' });
  });

  it('«Fue sin querer» dice de dónde salió; «No contesta» no cierra; «Otro» no cierra sin nota', () => {
    const { pedir } = montar(caso());
    expect(screen.getByRole('status').textContent).toBe('Esperando su respuesta');
    expect(screen.queryByRole('button', { name: /lo contestó en la app/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hablamos: fue sin querer' }));
    expect(pedir).toHaveBeenCalledWith('POST', '/cerrar', {
      cierre: 'sin_querer_hablado',
      nota: undefined,
    });
    cleanup();
    const otra = montar(caso());
    fireEvent.click(screen.getByRole('button', { name: 'No contesta' }));
    expect(otra.pedir).toHaveBeenCalledWith('POST', '/cerrar', { cierre: 'no_contesta' });
    cleanup();
    montar(
      caso({
        no_contesta_en: '2026-12-16 18:03:00',
        no_contesta_por_nombre: 'Soporte Divoox',
      }),
    );
    expect(screen.getByTestId('caso-panico-no-contesta').textContent).toContain('Soporte Divoox');
    cleanup();
    const { pedir: pedirOtro } = montar(caso());
    const otro = screen.getByRole('button', { name: /^Otro/ });
    fireEvent.click(otro);
    expect(screen.getByRole('alert').textContent).toContain('Escribe en la nota qué pasó');
    expect(pedirOtro).not.toHaveBeenCalledWith('POST', '/cerrar', expect.anything());
    fireEvent.change(screen.getByLabelText(/^Nota/), { target: { value: 'Se comunicó solo' } });
    fireEvent.click(otro);
    expect(pedirOtro).toHaveBeenCalledWith('POST', '/cerrar', {
      cierre: 'otro',
      nota: 'Se comunicó solo',
    });
  });

  it('pidió ayuda y después tocó «sin querer»: sigue en rojo, lo dice con su hora, y se puede cerrar', () => {
    const { pedir } = montar(
      caso({ respuesta: 'ayuda', bien_despues_en: '2026-12-16 18:04:00', en_curso: 1 }),
    );
    expect(screen.getByRole('alert').textContent).toContain('LLAMAR YA');
    const nota = screen.getByTestId('caso-panico-bien-despues').textContent;
    expect(nota).toMatch(/Después tocó: fue sin querer · .*\d:04/);
    fireEvent.click(screen.getByRole('button', { name: 'Hablamos: fue sin querer' }));
    expect(pedir).toHaveBeenCalledWith('POST', '/cerrar', {
      cierre: 'sin_querer_hablado',
      nota: undefined,
    });
    cleanup();
    montar(caso({ respuesta: 'ayuda' }));
    expect(screen.queryByTestId('caso-panico-bien-despues')).toBeNull();
    expect(screen.getByRole('button', { name: 'Hablamos: fue sin querer' })).toBeTruthy();
  });

  it('viaje para otra persona: dice quién va y, aparte, quién lo pidió, cada uno con su teléfono', () => {
    const otra = { viajero_nombre: 'Persona Que Viaja', viajero_telefono: '+1 555 0177' };
    montar(caso(otra));
    const texto = screen.getByTestId('caso-panico-para-otra').textContent;
    expect(texto).toContain('Va en el viaje: Persona Que Viaja, +1 555 0177');
    expect(texto).toContain('Lo pidió: Pasajero De Ejemplo, +1 555 0100');
    expect(document.querySelector('.caso-panico-quien')?.textContent).toContain(
      'Lo tocó el pasajero: Persona Que Viaja',
    );
    const enlaces = [...document.querySelectorAll('a[href^="tel:"]')];
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual(['tel:+15550177', 'tel:+15550100']);
    expect(enlaces[0]?.textContent).toContain('Llamar a quien va en el viaje');
    cleanup();
    montar(caso({ ...otra, viajero_telefono: null }));
    expect(screen.getByTestId('caso-panico-para-otra').textContent).toContain('sin celular');
    cleanup();
    montar(caso());
    expect(screen.queryByTestId('caso-panico-para-otra')).toBeNull();
  });

  it('verde cuando dijo que fue sin querer, y se cierra con un toque', () => {
    const { pedir } = montar(caso({ respuesta: 'bien' }));
    expect(screen.getByRole('status').textContent).toBe('Dijo que fue sin querer');
    fireEvent.click(screen.getByRole('button', { name: 'Fue sin querer (lo contestó en la app)' }));
    expect(pedir).toHaveBeenCalledWith('POST', '/cerrar', {
      cierre: 'sin_querer',
      nota: undefined,
    });
  });

  it('lo primero es llamar a quien tocó, y la tarjeta no promete que Divoox manda ayuda', () => {
    montar(caso({ rol: 'conductor', conductor_telefono: '+1 555 0101' }));
    const enlaces = [...document.querySelectorAll('a[href^="tel:"]')].map((a) => a.textContent);
    expect(enlaces[0]).toContain('Llamar al conductor');
    const primero = document.querySelector('.caso-panico-llamar');
    const quien = document.querySelector('.caso-panico-quien');
    expect(
      (primero?.compareDocumentPosition(quien as Node) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/en camino|mandamos ayuda|enviamos ayuda/i);
  });

  it('«Tomar el caso» manda y la lista se vuelve a leer; tomado, dice quién; si vuelve a tocar, se puede tomar otra vez', async () => {
    const { pedir, alCerrar } = montar(caso({ en_curso: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Tomar el caso' }));
    expect(pedir).toHaveBeenCalledWith('POST', '/tomar', undefined);
    await vi.waitFor(() => expect(alCerrar).toHaveBeenCalled());
    cleanup();
    const tomado = { tomada_en: '2026-12-16 18:01:00', tomada_por_nombre: 'Soporte Divoox' };
    montar(caso(tomado));
    expect(screen.getByTestId('caso-panico-tomado').textContent).toContain('Soporte Divoox');
    expect(screen.queryByRole('button', { name: 'Tomar el caso' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Se avisó a la policía' })).toBeTruthy();
    cleanup();
    montar(caso({ ...tomado, ultimo_toque_en: '2026-12-16 18:02:00' }));
    expect(screen.getByRole('button', { name: 'Tomar el caso' })).toBeTruthy();
  });

  it('«Tomar el caso» solo habla de la sirena donde la hay: en ámbar sin nada en curso dice que el equipo lo ve', () => {
    const LO_VE =
      'El equipo ve que ya lo estás atendiendo. El caso sigue abierto hasta que se cierre.';
    for (const c of [caso({ en_curso: 0 }), caso({ rol: 'repartidor', en_curso: 0 })]) {
      montar(c);
      expect(screen.getByText(LO_VE)).toBeTruthy();
      expect(screen.queryByText(/Calla la sirena/)).toBeNull();
      cleanup();
    }
    for (const c of [
      caso({ en_curso: 1 }),
      caso({ en_curso: 0, respuesta: 'ayuda' }),
      caso({ rol: 'repartidor', en_curso: 1 }),
      caso({ rol: 'repartidor', en_curso: 2 }),
    ]) {
      montar(c);
      expect(screen.getByText(/^Calla la sirena para todo el equipo/)).toBeTruthy();
      expect(screen.queryByText(LO_VE)).toBeNull();
      cleanup();
    }
    // Y es verdad: tomado, la tarjeta de los demás dice quién lo tiene.
    montar(
      caso({
        en_curso: 0,
        tomada_en: '2026-12-16 18:01:00',
        tomada_por_nombre: 'Soporte Divoox',
      }),
    );
    expect(screen.getByTestId('caso-panico-tomado').textContent).toContain('Soporte Divoox');
  });

  it('si no se pudo saber si había viaje, lo dice', () => {
    montar(caso({ en_curso: 2 }));
    expect(document.body.textContent).toContain('No pudimos saber si tenía un viaje en curso');
  });
});

describe('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: de cuándo es cada ubicación', () => {
  const hace = (min: number) =>
    new Date(Date.now() - min * 60_000 - 5_000).toISOString().slice(0, 19).replace('T', ' ');
  const punto = { lat: 8.6, lng: -71.6 };
  const ubicaciones = () => screen.getByTestId('caso-panico-ubicaciones').textContent;

  it('dice hace cuánto es el punto del botón, y «hora desconocida» si el dato no viene', () => {
    montar(caso({ ...punto, ubicacion_en: hace(12) }));
    expect(ubicaciones()).toContain('Donde tocó el botón el pasajero: hace 12 minutos');
    cleanup();
    montar(caso(punto));
    expect(ubicaciones()).toContain('Donde tocó el botón el pasajero: hora desconocida');
    cleanup();
    montar(caso({ ...punto, ubicacion_en: 'no es una fecha' }));
    expect(ubicaciones()).toContain('hora desconocida');
  });

  it('«El conductor ahora» solo con la posición fresca; vieja o sin hora, es la última ubicación', () => {
    const cond = { conductor_lat: 8.6, conductor_lng: -71.6 };
    montar(caso({ ...cond, conductor_ubicacion_en: hace(1) }));
    expect(ubicaciones()).toContain('El conductor ahora: hace 1 minuto');
    cleanup();
    montar(caso({ ...cond, conductor_ubicacion_en: hace(12) }));
    expect(document.body.textContent).not.toContain('El conductor ahora');
    expect(ubicaciones()).toContain('Última ubicación del conductor: hace 12 minutos');
    cleanup();
    montar(caso(cond));
    expect(document.body.textContent).not.toContain('El conductor ahora');
    expect(ubicaciones()).toContain('Última ubicación del conductor: hora desconocida');
  });

  it('sin ninguna ubicación no inventa nada', () => {
    montar(caso());
    expect(screen.queryByTestId('caso-panico-ubicaciones')).toBeNull();
  });
});
