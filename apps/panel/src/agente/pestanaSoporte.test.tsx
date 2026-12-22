import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Agente } from './Agente';
import { TEXTOS_SOPORTE } from './Soporte';

/**
 * C-SOPORTE-GERENTE (13 dic 2026, Richard por Gerencia): la pestaña «Soporte» del panel del gerente
 * existe SOLO con el permiso encendido; lleva arriba la franja de que Camila contesta sola; su número
 * son las personas que esperan y se vacía al responder.
 */
const YO = {
  nombre: 'Gerente De Ejemplo',
  ciudad: 'Ciudad De Ejemplo',
  servicioActivo: true,
  moneda: 'USD',
  pagaEn: 'USD',
  tasa: null,
  fondo: 10_000,
  fondoBajo: false,
  deuda: 0,
  pagadoHoy: 0,
  vendidoHoy: 0,
  topePago: 10_000,
  topeDia: 50_000,
  topeVenta: 10_000,
  ventaMinima: 100,
  topeDeuda: 50_000,
  pagosBloqueados: false,
  tienePin: true,
  pais: 'VE',
};
const conversacion = (esperando: boolean) => ({
  id: 'persona-1',
  nombre: 'Persona De Ejemplo',
  canal: 'whatsapp',
  ciudad: 'Ciudad De Ejemplo',
  actualizado: '2026-12-13 15:00:00',
  resumen: 'No puede entrar a su cuenta',
  ultimo: 'Necesito ayuda con mi cuenta',
  ultimoAutor: esperando ? 'persona' : 'equipo',
  esperando,
  esperaDesde: esperando ? '2026-12-13 15:00:00' : null,
  casoAbierto: true,
  subioADivoox: false,
  tomada: !esperando,
});

function servidor(permisos: Record<string, boolean> | undefined) {
  const pedidas: string[] = [];
  let respondido = false;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    pedidas.push(`${init?.method ?? 'GET'} ${ruta}`);
    if (ruta.includes('/media/')) return new Response(null, { status: 503 });
    if (ruta === '/datos/agent/me')
      return new Response(JSON.stringify({ agente: { ...YO, ...(permisos ? { permisos } : {}) } }));
    if (ruta === '/datos/agent/support')
      return new Response(
        JSON.stringify({
          zonas: [{ id: 'ZONA-1', nombre: 'Ciudad De Ejemplo' }],
          horasSube: 3,
          esperando: respondido ? 0 : 1,
          conversaciones: [conversacion(!respondido)],
        }),
      );
    if (ruta === '/datos/agent/support/persona-1')
      return new Response(
        JSON.stringify({
          persona: {
            id: 'persona-1',
            nombre: 'Persona De Ejemplo',
            canal: 'whatsapp',
            idioma: 'es',
            tomada: respondido,
          },
          mensajes: [
            {
              id: 'm1',
              canal: 'whatsapp',
              autor: 'persona',
              texto: 'Necesito ayuda con mi cuenta',
              fecha: '2026-12-13 15:00:00',
              adjunto: false,
              medio: 'audio',
            },
          ],
          casos: [{ id: 'k1', resumen: 'No puede entrar a su cuenta', motivo: 'ayuda', fecha: '' }],
        }),
      );
    if (ruta === '/datos/agent/support/persona-1/reply') {
      respondido = true;
      return new Response(JSON.stringify({ ok: true, enviado: true, motivo: null }));
    }
    // Lo demás del panel (equipo, promo, retiros) no viene al caso: sin datos, esas piezas no se dibujan.
    return new Response(JSON.stringify({ error: 'No hay datos.' }), { status: 404 });
  });
  return pedidas;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-SOPORTE-GERENTE: la pestaña «Soporte»', () => {
  it.each([
    ['sin la lista de permisos (servidor de antes)', undefined],
    ['con el permiso apagado', { 'soporte.ver': false, 'registros.ver': true }],
  ])('%s: no hay pestaña y nunca se pide la bandeja', async (_, permisos) => {
    const pedidas = servidor(permisos);
    render(<Agente ruta="/es/gerente" idioma="es" />);
    await screen.findByTestId('agente-inicio');
    expect(screen.queryByRole('button', { name: /Soporte/ })).toBeNull();
    expect(pedidas.some((p) => p.includes('/datos/agent/support'))).toBe(false);
  });

  it('con el permiso: la franja de Camila arriba, el número de quien espera, y se vacía al responder', async () => {
    const pedidas = servidor({ 'soporte.ver': true });
    render(<Agente ruta="/es/gerente" idioma="es" />);
    await screen.findByTestId('agente-inicio');
    const pestana = await screen.findByRole('button', { name: /Soporte/ });
    expect(await within(pestana).findByText('1')).toBeTruthy();
    await userEvent.click(pestana);
    const franja = await screen.findByTestId('franja-automatica');
    expect(franja.textContent).toContain(TEXTOS_SOPORTE.es.franja);
    // Sin nombrar a ningún proveedor.
    expect(franja.textContent).not.toMatch(/deepseek|gemini|openai|claude|gpt/i);
    expect((await screen.findByTestId('soporte-esperan')).textContent).toBe(
      TEXTOS_SOPORTE.es.esperan(1),
    );
    await userEvent.click(screen.getByTestId('soporte-conversacion'));
    await screen.findByTestId('soporte-hilo');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir audio' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Intenta de nuevo');
    expect(screen.getByRole('alert').textContent).not.toContain('reenvíen');
    expect(screen.getByText(TEXTOS_SOPORTE.es.por('WhatsApp'))).toBeTruthy();
    await userEvent.type(screen.getByTestId('soporte-texto'), 'Ya revisé tu cuenta.');
    await userEvent.click(screen.getByTestId('soporte-enviar'));
    expect((await screen.findByTestId('soporte-ok')).textContent).toBe(TEXTOS_SOPORTE.es.enviado);
    expect(pedidas).toContain('POST /datos/agent/support/persona-1/reply');
    await userEvent.click(screen.getByRole('button', { name: TEXTOS_SOPORTE.es.volver }));
    expect((await screen.findByTestId('soporte-esperan')).textContent).toBe(
      TEXTOS_SOPORTE.es.nadieEspera,
    );
    expect(within(screen.getByRole('button', { name: /Soporte/ })).queryByText('1')).toBeNull();
  });
});

describe('C-SOPORTE-GERENTE: las franjas no nombran proveedores', () => {
  it('la del soporte y la de la verificación, en los dos idiomas', async () => {
    const { T_VERIFICACION } = await import('./Verificacion');
    const { TEXTOS_TAREAS_ZONA } = await import('./TareasZona');
    for (const i of ['es', 'en'] as const) {
      const textos = [
        TEXTOS_SOPORTE[i].franja,
        T_VERIFICACION[i].automatico,
        TEXTOS_TAREAS_ZONA[i].kycAutomatico,
      ];
      for (const x of textos) expect(x).not.toMatch(/deepseek|gemini|openai|claude|gpt|google/i);
    }
    expect(TEXTOS_SOPORTE.es.franja).toBe(
      'Camila, del equipo de soporte, responde lo que puede resolver. Aquí te quedan solo los casos que necesitan a alguien de tu ciudad.',
    );
    expect(T_VERIFICACION.es.automatico).toBe(
      'La revisión de documentos es automática. Aquí te quedan solo los casos que el sistema no pudo aprobar solo.',
    );
  });
});
