import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  LLAVE_VISITA_CAMILA,
  esVisitaCamila,
  esperaDeEscrituraMs,
  usarEsperaDeEscritura,
} from '@tumbite/compartido';
import { ChatSoporte } from './ChatSoporte';

/**
 * C-CAMILA-CHAT (17 nov 2026) — todos los países. La burbuja del chat de soporte de las páginas
 * públicas: mirar no escribe, la ficha del navegador viaja en su cabecera, los nombres de Camila y
 * del equipo salen en sus mensajes, lo escrito no se pierde si falla y se avisa cuando una persona
 * del equipo tiene la conversación.
 */
type Llamada = { metodo: string; url: string; cabeceras: Headers; cuerpo: unknown };

function servidor(responder: (l: Llamada) => Response) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const l = {
      metodo: init?.method ?? 'GET',
      url: String(url),
      cabeceras: new Headers(init?.headers),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
    };
    llamadas.push(l);
    return responder(l);
  });
  return llamadas;
}
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

const HILO = {
  verificada: false,
  equipoAtendiendo: false,
  permisoIa: true,
  mensajes: [
    {
      id: 'a',
      autor: 'persona',
      texto: '¿Cómo recargo mi saldo?',
      creado_en: '2026-11-17 10:00:00',
    },
    {
      id: 'b',
      autor: 'camila',
      texto: 'Por pago móvil, desde Ganancias.',
      creado_en: '2026-11-17 10:00:01',
    },
  ],
};

/** C-PERMISO-IA-CHAT: un visitante nuevo contesta el permiso antes de escribir (aquí, que sí). */
async function conPermiso() {
  const si = await screen.findByTestId('chat-permiso-ia-si').catch(() => null);
  if (si) await userEvent.click(si);
  await waitFor(() => expect(screen.queryByTestId('chat-permiso-ia')).toBeNull());
}

describe('C-CAMILA-CHAT: la burbuja de soporte de la web', () => {
  beforeEach(() => {
    localStorage.clear();
    usarEsperaDeEscritura(() => 0);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    usarEsperaDeEscritura(null);
  });

  it('cerrada no pide nada; abierta sin haber conversado tampoco lee el hilo (mirar no escribe)', async () => {
    const llamadas = servidor((l) => (l.url.endsWith('/cuentas/yo') ? json({}, 401) : json(HILO)));
    render(<ChatSoporte idioma="es" />);
    expect(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    ).toBeTruthy();
    expect(llamadas).toHaveLength(0);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    const chat = screen.getByRole('dialog', { name: 'Soporte de Divoox' });
    // El encabezado dice quién es; el saludo es corto, no se presenta ni ofrece una persona.
    expect(chat).toHaveTextContent('Camila Campos, del equipo de soporte de Divoox');
    expect(chat).toHaveTextContent('Hola. ¿En qué te ayudo?');
    expect(chat).not.toHaveTextContent('Soy Camila');
    expect(chat).not.toHaveTextContent('hablar con una persona');
    await waitFor(() => expect(llamadas.some((l) => l.url.endsWith('/cuentas/yo'))).toBe(true));
    expect(llamadas.some((l) => l.url.includes('/camila/hilo'))).toBe(false);
  });

  it('manda el mensaje con la ficha del navegador y muestra a Camila con su nombre completo', async () => {
    const llamadas = servidor((l) => {
      if (l.url.endsWith('/cuentas/yo')) return json({}, 401);
      if (l.url.endsWith('/camila/mensaje'))
        return json({ respuesta: 'Por pago móvil, desde Ganancias.', ...HILO });
      return json(HILO);
    });
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    await userEvent.type(screen.getByLabelText('Escribe tu mensaje…'), '¿Cómo recargo mi saldo?');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Por pago móvil, desde Ganancias.')).toBeTruthy();
    const envio = llamadas.find((l) => l.url.endsWith('/camila/mensaje'))!;
    expect(envio.cuerpo).toEqual({
      texto: '¿Cómo recargo mi saldo?',
      canal: 'web',
      avisoIa: 'linea-2026-12-23/web',
    });
    const visita = envio.cabeceras.get('x-camila-visita');
    expect(esVisitaCamila(visita)).toBe(true);
    expect(localStorage.getItem(LLAVE_VISITA_CAMILA)).toBe(visita);
    // La etiqueta larga va UNA vez (el encabezado); cada mensaje lleva solo «Camila».
    expect(screen.getAllByText('Camila Campos, del equipo de soporte de Divoox')).toHaveLength(1);
    expect(screen.getAllByText('Camila').length).toBeGreaterThan(0);
    // Con conversación, el saludo fijo ya no aparece.
    expect(screen.queryByText('Hola. ¿En qué te ayudo?')).toBeNull();
    // Enviado, la casilla queda vacía.
    await waitFor(() =>
      expect((screen.getByLabelText('Escribe tu mensaje…') as HTMLTextAreaElement).value).toBe(''),
    );
  });

  it('C-CAMILA-REPORTAR: cada respuesta de Camila trae «Reportar respuesta» y queda marcada', async () => {
    const hilo = {
      verificada: false,
      equipoAtendiendo: false,
      permisoIa: true,
      mensajes: [
        { id: 'm1', autor: 'persona', texto: 'hola', creado_en: '2026-11-18 01:00:00' },
        {
          id: 'm2',
          autor: 'camila',
          texto: 'Hola, te ayudo.',
          creado_en: '2026-11-18 01:00:01',
          reportado: false,
        },
      ],
    };
    const llamadas = servidor((l) => {
      if (l.url.endsWith('/cuentas/yo')) return json({}, 401);
      if (l.url.endsWith('/camila/mensaje')) return json({ respuesta: 'Hola, te ayudo.', ...hilo });
      if (l.url.endsWith('/reportar')) return json({ ok: true });
      return json(hilo);
    });
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    await userEvent.type(screen.getByLabelText('Escribe tu mensaje…'), 'hola');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    // Solo la respuesta de Camila del hilo lleva el botón (ni el saludo fijo ni lo que escribió la persona).
    const botones = await screen.findAllByRole('button', { name: 'Reportar respuesta' });
    expect(botones).toHaveLength(1);
    await userEvent.click(botones[0]!);
    expect(await screen.findByText('Respuesta reportada. El equipo la va a revisar.')).toBeTruthy();
    expect(llamadas.some((l) => l.url.endsWith('/datos/camila/mensajes/m2/reportar'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Reportar respuesta' })).toBeNull();
  });

  it('C-CAMILA-TONO: mientras llega la respuesta se ve «Camila está escribiendo» con sus tres puntitos, y espera de 2 a 4 segundos', async () => {
    usarEsperaDeEscritura(null);
    expect(esperaDeEscrituraMs('Sí.')).toBeGreaterThanOrEqual(2000);
    expect(esperaDeEscrituraMs('x'.repeat(2000))).toBe(4000);
    usarEsperaDeEscritura(null);
    expect(esperaDeEscrituraMs('Hola')).toBeGreaterThanOrEqual(2000);
    expect(esperaDeEscrituraMs('Hola')).toBeLessThanOrEqual(4000);
    usarEsperaDeEscritura(() => 150);
    servidor((l) => {
      if (l.url.endsWith('/cuentas/yo')) return json({}, 401);
      if (l.url.endsWith('/camila/mensaje')) return json({ respuesta: 'Claro.', ...HILO });
      return json(HILO);
    });
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    await userEvent.type(screen.getByLabelText('Escribe tu mensaje…'), 'hola');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    const escribiendo = await screen.findByTestId('chat-escribiendo');
    expect(escribiendo).toHaveTextContent('Camila está escribiendo');
    expect(escribiendo.querySelectorAll('.chat-soporte-puntos i')).toHaveLength(3);
    await waitFor(() => expect(screen.queryByTestId('chat-escribiendo')).toBeNull());
  });

  it('lo que la persona escribe mientras Camila «escribe» no se borra al llegar la respuesta', async () => {
    usarEsperaDeEscritura(() => 400);
    servidor((l) => {
      if (l.url.endsWith('/cuentas/yo')) return json({}, 401);
      if (l.url.endsWith('/camila/mensaje')) return json({ respuesta: 'Claro.', ...HILO });
      return json(HILO);
    });
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    const casilla = screen.getByLabelText('Escribe tu mensaje…') as HTMLTextAreaElement;
    await userEvent.type(casilla, 'hola');
    await userEvent.click(screen.getByRole('button', { name: /Enviar/ }));
    await screen.findByTestId('chat-escribiendo');
    await waitFor(() => expect(casilla.value).toBe(''));
    await userEvent.type(casilla, 'y otra cosa');
    await waitFor(() => expect(screen.queryByTestId('chat-escribiendo')).toBeNull());
    expect(casilla.value).toBe('y otra cosa');
  });

  it('si falla el envío, lo escrito se queda en la casilla', async () => {
    servidor((l) =>
      l.url.endsWith('/camila/mensaje')
        ? json({ error: 'No pudimos guardar tu mensaje.' }, 500)
        : l.url.endsWith('/camila/permiso-ia')
          ? json({ ok: true, permisoIa: true })
          : json({}, 401),
    );
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    await userEvent.type(screen.getByLabelText('Escribe tu mensaje…'), 'Hola');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByLabelText('Escribe tu mensaje…') as HTMLTextAreaElement).value).toBe(
      'Hola',
    );
  });

  it('con el equipo atendiendo, lo dice y el mensaje del equipo lleva su nombre', async () => {
    localStorage.setItem('divoox.camila.converso', '1');
    servidor(() =>
      json({
        verificada: true,
        equipoAtendiendo: true,
        permisoIa: true,
        mensajes: [
          { id: 'x', autor: 'equipo', texto: 'Ya lo revisamos.', creado_en: '2026-11-17 11:00:00' },
        ],
      }),
    );
    render(<ChatSoporte idioma="en" />);
    await userEvent.click(screen.getByRole('button', { name: 'Talk to our support team' }));
    expect(await screen.findByTestId('chat-equipo-atiende')).toHaveTextContent(
      'A person on our team will reply to you here.',
    );
    expect(screen.getByText('Divoox Support Team')).toBeTruthy();
    // Ya unida a su correo: no se ofrece unirla otra vez.
    expect(screen.queryByTestId('chat-unir')).toBeNull();
  });

  it('une el chat al correo con el código de seis números', async () => {
    const llamadas = servidor((l) => {
      if (l.url.endsWith('/cuentas/yo')) return json({}, 401);
      if (l.url.endsWith('/verificar')) return json({ ok: true });
      if (l.url.endsWith('/verificar/confirmar')) return json({ ...HILO, verificada: true });
      return json(HILO);
    });
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Habla con nuestro equipo de soporte' }),
    );
    await conPermiso();
    await userEvent.click(screen.getByTestId('chat-unir'));
    await userEvent.type(screen.getByLabelText('Tu correo'), 'ana@ejemplo.com');
    await userEvent.click(screen.getByRole('button', { name: 'Mandar el código' }));
    await userEvent.type(await screen.findByLabelText('Código de seis números'), '12a3456');
    await userEvent.click(screen.getByRole('button', { name: 'Unir el chat' }));
    expect(await screen.findByText('Listo: este chat quedó unido a tu correo.')).toBeTruthy();
    expect(llamadas.find((l) => l.url.endsWith('/verificar/confirmar'))?.cuerpo).toEqual({
      codigo: '123456',
    });
    expect(await screen.findByText('Por pago móvil, desde Ganancias.')).toBeTruthy();
  });

  it('durante la espera de «Camila está escribiendo» el botón dice «Un momento…»', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const fuente = readFileSync(join(__dirname, 'ChatSoporte.tsx'), 'utf8');
    expect(fuente).toContain('{respondiendo ? t.unMomento : enviando ? t.enviando : t.enviar}');
    expect(fuente.indexOf('setRespondiendo(true);')).toBeLessThan(
      fuente.indexOf('await esperar(r.respuesta);'),
    );
  });
});

/**
 * C-CHAT-WEB-SIN-MURO (23 nov 2026, orden de Richard) — todos los países. La web NO tiene muro:
 * la persona escribe de una vez. Debajo de la casilla, una línea discreta con la política de privacidad
 * y nada más (23 dic 2026). El mensaje viaja con la marca de la línea para que el
 * servidor registre cuándo y con qué versión se informó. (Antes: C-PERMISO-IA-CHAT, el muro «Antes de
 * escribirnos: tu permiso», que sigue siendo la regla en iPhone.)
 */
describe('C-CHAT-WEB-SIN-MURO: el chat de la web deja escribir de una vez', () => {
  beforeEach(() => {
    localStorage.clear();
    usarEsperaDeEscritura(() => 0);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    usarEsperaDeEscritura(null);
  });
  const SIN_CONTESTAR = {
    verificada: false,
    equipoAtendiendo: false,
    permisoIa: null,
    mensajes: [],
  };

  it.each([
    ['es', 'Privacidad', /inteligencia artificial/, 'https://divoox.com/es/privacy'],
    ['en', 'Privacy', /artificial intelligence/, 'https://divoox.com/privacy'],
  ] as const)(
    'en %s: sin muro, la casilla está desde el principio y la línea discreta enlaza la privacidad',
    async (idioma, privacidad, proveedor, enlace) => {
      servidor((l) =>
        l.url.endsWith('/camila/mensaje')
          ? json({ ...SIN_CONTESTAR, permisoIa: true, respuesta: 'Hola.', mensajes: [] })
          : json(SIN_CONTESTAR),
      );
      render(<ChatSoporte idioma={idioma} />);
      await userEvent.click(screen.getByRole('button', { name: /soporte|support/i }));
      expect(await screen.findByRole('textbox')).toBeInTheDocument();
      expect(screen.queryByTestId('chat-permiso-ia')).toBeNull();
      expect(screen.queryByText(/Antes de escribirnos|Before you write to us/)).toBeNull();
      const linea = screen.getByTestId('chat-linea-ia');
      expect(linea.textContent).toMatch(proveedor);
      // Sin botones grandes: solo enlaces pequeños.
      expect(linea.querySelectorAll('button.boton')).toHaveLength(0);
      expect(screen.getByRole('link', { name: privacidad }).getAttribute('href')).toBe(enlace);
      // Nunca dice que Camila es una IA.
      expect(linea.textContent).not.toMatch(/soy una|asistente virtual|virtual assistant/i);
    },
  );

  it('el primer mensaje viaja con la marca de la línea (el servidor registra versión y fecha)', async () => {
    const llamadas = servidor((l) =>
      l.url.endsWith('/camila/mensaje')
        ? json({ ...SIN_CONTESTAR, permisoIa: true, respuesta: 'Hola.', mensajes: [] })
        : json(SIN_CONTESTAR),
    );
    render(<ChatSoporte idioma="es" />);
    await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
    await userEvent.type(await screen.findByRole('textbox'), '¿Cómo pago?');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/camila/mensaje'))?.cuerpo).toMatchObject({
        texto: '¿Cómo pago?',
        canal: 'web',
        avisoIa: 'linea-2026-12-23/web',
      }),
    );
  });

  it('la línea lleva solo «Privacidad»: sin «Prefiero que me atienda una persona» (23 dic, orden de Richard)', async () => {
    for (const idioma of ['es', 'en'] as const) {
      servidor(() => json(SIN_CONTESTAR));
      const { unmount } = render(<ChatSoporte idioma={idioma} />);
      await userEvent.click(screen.getByRole('button', { name: /soporte|support/i }));
      const linea = await screen.findByTestId('chat-linea-ia');
      expect(linea.querySelectorAll('button')).toHaveLength(0);
      expect(linea.querySelectorAll('a')).toHaveLength(1);
      expect(screen.getByTestId('chat-soporte').textContent).not.toMatch(
        /Prefiero que me atienda|rather talk to a person/,
      );
      unmount();
    }
  });

  it('dentro de la app de iPhone pide el permiso explícito, sin la línea ni su marca; en el navegador, no', async () => {
    document.documentElement.classList.add('en-app-ios');
    try {
      let permisoIa: boolean | null = null;
      const llamadas = servidor((l) => {
        if (l.url.endsWith('/datos/camila/permiso-ia')) {
          permisoIa = (l.cuerpo as { acepto: boolean }).acepto;
          return json({ ok: true, permisoIa });
        }
        return l.url.endsWith('/camila/mensaje')
          ? json({ ...SIN_CONTESTAR, permisoIa, respuesta: 'Hola.', mensajes: [] })
          : json({ ...SIN_CONTESTAR, permisoIa });
      });
      render(<ChatSoporte idioma="es" />);
      await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
      expect(await screen.findByTestId('chat-permiso-ia')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByTestId('chat-linea-ia')).toBeNull();
      await userEvent.click(screen.getByTestId('chat-permiso-ia-si'));
      await userEvent.type(await screen.findByRole('textbox'), '¿Cómo pago?');
      await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
      await waitFor(() =>
        expect(llamadas.some((l) => l.url.endsWith('/camila/mensaje'))).toBe(true),
      );
      const enviado = llamadas.find((l) => l.url.endsWith('/camila/mensaje'))?.cuerpo;
      expect(enviado).not.toHaveProperty('avisoIa');
      expect(screen.queryByTestId('chat-linea-ia')).toBeNull();
      // Se puede retirar ahí mismo.
      expect(await screen.findByTestId('chat-ajuste-ia-abrir')).toHaveTextContent('Permitido');
    } finally {
      document.documentElement.classList.remove('en-app-ios');
    }
  });

  it('en una página abierta dentro de la app de Android, a quien dijo que no lo atiende una persona y lo puede cambiar', async () => {
    const agente = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (Linux; Android 15) DivooxApp');
    try {
      localStorage.setItem(LLAVE_VISITA_CAMILA, 'visita-de-prueba-0123456789abcdefghij');
      servidor(() => json({ ...SIN_CONTESTAR, permisoIa: false }));
      render(<ChatSoporte idioma="es" conSesion />);
      await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
      expect(await screen.findByTestId('chat-linea-ia')).toHaveTextContent(
        /^Te atiende una persona de nuestro equipo\. Privacidad$/,
      );
      expect(screen.getByRole('textbox')).toBeInTheDocument();
      expect(screen.getByTestId('chat-ajuste-ia-abrir')).toHaveTextContent('No permitido');
    } finally {
      agente.mockRestore();
    }
  });

  it('en el visor sin marca de una app de iPhone ya instalada, también pide el permiso; en el de Instagram, no', async () => {
    const PELADO =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
    servidor(() => json({ ...SIN_CONTESTAR, permisoIa: null }));
    const agente = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(PELADO);
    try {
      const { unmount } = render(<ChatSoporte idioma="es" />);
      await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
      expect(await screen.findByTestId('chat-permiso-ia')).toBeInTheDocument();
      unmount();
      agente.mockReturnValue(`${PELADO} Instagram 361.0.0.35.82 (iPhone14,5; iOS 18_1)`);
      render(<ChatSoporte idioma="es" />);
      await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
      expect(await screen.findByTestId('chat-linea-ia')).toBeInTheDocument();
      expect(screen.queryByTestId('chat-permiso-ia')).toBeNull();
    } finally {
      agente.mockRestore();
    }
  });

  it('en el navegador, quien antes dijo que no ve la misma línea y escribe; el ajuste es solo de la app de iPhone', async () => {
    const hilo = { ...SIN_CONTESTAR, permisoIa: false };
    localStorage.setItem(LLAVE_VISITA_CAMILA, 'visita-de-prueba-0123456789abcdefghij');
    servidor(() => json(hilo));
    const { unmount } = render(<ChatSoporte idioma="es" conSesion />);
    await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
    expect(await screen.findByTestId('chat-linea-ia')).toHaveTextContent(
      'inteligencia artificial de un proveedor externo',
    );
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-ajuste-ia-abrir')).toBeNull();
    unmount();
    // Dentro del iPhone, su «no» vale y lo puede cambiar al pie del chat.
    document.documentElement.classList.add('en-app-ios');
    try {
      const llamadas = servidor((l) =>
        l.url.endsWith('/datos/camila/permiso-ia')
          ? json({ ok: true, permisoIa: (l.cuerpo as { acepto: boolean }).acepto })
          : json(hilo),
      );
      render(<ChatSoporte idioma="es" conSesion />);
      await userEvent.click(screen.getByRole('button', { name: /soporte/i }));
      const abrir = await screen.findByTestId('chat-ajuste-ia-abrir');
      expect(abrir.textContent).toBe('Ayuda con inteligencia artificial: No permitido');
      expect(screen.queryByTestId('chat-permiso-ia')).toBeNull();
      await userEvent.click(abrir);
      await userEvent.click(screen.getByRole('button', { name: 'Dar mi permiso' }));
      await waitFor(() =>
        expect(screen.getByTestId('chat-ajuste-ia-abrir')).toHaveTextContent('Permitido'),
      );
      expect(llamadas.find((l) => l.url.endsWith('/datos/camila/permiso-ia'))?.cuerpo).toEqual({
        acepto: true,
        version: '2026-12-10',
      });
    } finally {
      document.documentElement.classList.remove('en-app-ios');
    }
  });
});
