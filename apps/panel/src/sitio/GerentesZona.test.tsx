import { RUTAS_FIJAS } from './docs/paginasBuscador';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { direccionNueva, enIdiomaDireccion } from '@tumbite/compartido';
import { App } from '../App';
import { FormGerente } from './GerentesZona';
import { DOCS } from './docs/guias';

/**
 * C-POSTULACION-GERENTE (30 nov 2026, orden de Richard por Gerencia): la página del cargo de Gerente
 * de Zona (bilingüe, en el pie, en Docs, sin números ni «startup») y su formulario de postulación
 * (casillas revisadas en su idioma, borrador que no se pierde, envío al servidor).
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');

async function llenar(idioma: 'es' | 'en') {
  const es = idioma === 'es';
  const t = (es_: string, en_: string) => (es ? es_ : en_);
  await userEvent.type(
    screen.getByLabelText(t('Nombre y apellido', 'First and last name')),
    'Andrea Rojas',
  );
  await userEvent.type(
    screen.getByLabelText(t('Cédula o RIF', 'National ID or tax ID')),
    'V-12345678',
  );
  await userEvent.type(
    screen.getByLabelText(t('Celular con código de país', 'Mobile number with country code')),
    '+58 412 0000000',
  );
  await userEvent.type(screen.getByLabelText(t('Correo', 'Email')), 'andrea@negocio.co');
  await userEvent.selectOptions(screen.getByLabelText(t('País', 'Country')), 'Venezuela');
  await userEvent.type(screen.getByLabelText(t('Ciudad o zona', 'City or area')), 'Zona centro');
  // Sí o no dentro de su pregunta (cada pregunta es un grupo con su título).
  const elegir = async (pregunta: string, si: boolean) =>
    userEvent.click(
      within(screen.getByRole('group', { name: pregunta })).getByRole('radio', {
        name: si ? t('Sí', 'Yes') : 'No',
      }),
    );
  const opcion = async (pregunta: string, valor: string) =>
    userEvent.selectOptions(screen.getByLabelText(pregunta), valor);
  // C-CANDIDATO-CAPITAL: el perfil de emprendedor.
  await opcion(
    t('¿Vives en esa ciudad? ¿Desde hace cuánto?', 'Do you live in that city? For how long?'),
    'mas_5',
  );
  await opcion(t('¿A qué te dedicas hoy?', 'What do you do today?'), 'negocio_propio');
  await userEvent.type(
    screen.getByLabelText(t('Cuéntanos en una línea qué haces', 'Tell us in one line what you do')),
    'Comercio',
  );
  await opcion(
    t('¿Has dirigido un equipo? ¿De cuántas personas?', 'Have you led a team? How many people?'),
    '6_20',
  );
  await elegir(
    t(
      '¿Tienes o has tenido un negocio propio?',
      'Do you have, or have you had, your own business?',
    ),
    true,
  );
  await userEvent.type(screen.getByLabelText(t('¿Cuál?', 'Which one?')), 'Tienda de repuestos');
  await opcion(
    t(
      '¿Conoces comercios o restaurantes que se sumarían?',
      'Do you know businesses or restaurants that would join?',
    ),
    '6_20',
  );
  await elegir(
    t(
      '¿Tienes local, oficina o un punto donde atender a tu equipo?',
      'Do you have a shop, an office or a place to serve your team?',
    ),
    true,
  );
  await userEvent.type(
    screen.getByLabelText(t('Dirección del local u oficina', 'Address of your shop or office')),
    'Avenida principal, local 4',
  );
  await elegir(t('¿Tienes vehículo propio?', 'Do you have your own vehicle?'), false);
  await opcion(
    t(
      '¿Con cuánto capital cuentas para el lanzamiento?',
      'How much capital do you have for the launch?',
    ),
    '3000_5000',
  );
  await opcion(t('¿De dónde saldría?', 'Where would it come from?'), 'propio');
  await opcion(t('¿Cuándo podrías empezar?', 'When could you start?'), 'un_mes');
  await userEvent.type(
    screen.getByLabelText(
      t(
        'Tu experiencia dirigiendo gente o un negocio',
        'Your experience leading people or a business',
      ),
    ),
    'Dirijo un equipo de seis vendedores.',
  );
  await userEvent.selectOptions(
    screen.getByLabelText(t('Horas al día que puedes dedicarle', 'Hours a day you can dedicate')),
    '5-6',
  );
  await userEvent.type(
    screen.getByLabelText(
      t(
        '¿Cómo conseguirías conductores, negocios y clientes?',
        'How would you bring in drivers, businesses and customers?',
      ),
    ),
    'Reuniones en mi local y redes.',
  );
  await elegir(
    t(
      '¿Conoces líneas de taxi o mototaxi en tu zona?',
      'Do you know any taxi or moto-taxi lines in your area?',
    ),
    false,
  );
  await userEvent.type(
    screen.getByLabelText(t('¿Por qué quieres el cargo?', 'Why do you want the role?')),
    'Quiero crecer con Divoox.',
  );
}

describe('C-POSTULACION-GERENTE: página y formulario de Gerente de Zona', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('la página existe en los dos idiomas, sin números de ganancia ni «startup», y el pie la enlaza', () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
    for (const [ruta, titulo, gana] of [
      [
        '/es/zone-managers',
        'Gerente de Zona de Divoox',
        /porcentaje de lo que se mueve en su zona/,
      ],
      ['/zone-managers', 'Divoox Zone Manager', /percentage of what moves through their area/],
    ] as const) {
      window.history.pushState(null, '', ruta);
      const { unmount } = render(<App />);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(titulo);
      const main = screen.getByRole('main');
      expect(main).toHaveTextContent(gana);
      // Cómo gana se conversa con la Gerencia: ningún número, ni «startup», «beta» o «estamos empezando».
      expect(main.textContent).not.toMatch(
        /\d+\s*%|\bstartup\b|\bbeta\b|estamos empezando|próximamente/i,
      );
      // MODELO-GERENTE-DE-ZONA (30 nov): un empresario que invierte; nunca «gratis» ni «sin costo».
      expect(main.textContent).toMatch(
        /invierte su tiempo y sus propios recursos|invest their own time and resources/,
      );
      expect(main.textContent).not.toMatch(/gratis|sin costo|no se te cobra|\bfree\b|no cost/i);
      expect(screen.getByRole('form')).toBeInTheDocument();
      expect(
        screen.getByRole('contentinfo').querySelector('a[href$="/zone-managers"]'),
      ).not.toBeNull();
      unmount();
    }
  });

  it('/gerentes lleva a la página en español y entra al mapa del sitio', () => {
    expect(enIdiomaDireccion(direccionNueva('/gerentes')!, 'es')).toBe('/es/zone-managers');
    // C-BUSCADOR-TODO-EL-SITIO: la lista de páginas fijas vive en una sola pieza y el prearmado la usa.
    expect(RUTAS_FIJAS).toContain('/zone-managers');
    expect(readFileSync(join(RAIZ, 'apps/panel/scripts/prerender.mjs'), 'utf8')).toContain(
      '...RUTAS_FIJAS,',
    );
  });

  it('Docs tiene la guía pública en los dos idiomas', () => {
    for (const lengua of ['es', 'en'] as const) {
      const guia = DOCS[lengua]
        .find((s) => s.id === 'business')
        ?.guias.find((g) => g.id === 'zone-manager');
      expect(guia?.capturas?.length, lengua).toBeGreaterThanOrEqual(3);
    }
  });

  it('revisa cada casilla en su idioma y no envía nada con errores', async () => {
    const envios: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/gerentes/postulaciones')) envios.push(url);
      return new Response('{}', { status: 200 });
    });
    render(<FormGerente idioma="es" />);
    // C-CANDIDATO-CAPITAL: arriba dice qué es el cargo y qué prepara, sin monto fijo.
    const encabezado = screen.getByTestId('gerentes-encabezado');
    expect(encabezado).toHaveTextContent('Lleva Divoox a tu ciudad.');
    expect(encabezado).toHaveTextContent('capital de lanzamiento propio');
    expect(encabezado.textContent).not.toMatch(/\d|gratis|franquicia/i);
    await userEvent.type(screen.getByLabelText('Ciudad o zona'), 'Maracaibo');
    expect(encabezado).toHaveTextContent('Buscamos al Gerente de Zona de Maracaibo');
    await userEvent.type(screen.getByLabelText('Nombre y apellido'), 'andrea@correo.com');
    await userEvent.type(screen.getByLabelText('Celular con código de país'), '04120000000');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mi postulación' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa las casillas');
    expect(screen.getByLabelText('Nombre y apellido')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/código de tu país/)).toBeInTheDocument();
    expect(screen.getByText(/Acepta los términos/)).toBeInTheDocument();
    // C-CANDIDATO-CAPITAL: sin la casilla del capital tampoco se envía.
    expect(screen.getByText('Marca esta casilla para enviar tu postulación.')).toBeInTheDocument();
    expect(
      screen.getByLabelText('¿Con cuánto capital cuentas para el lanzamiento?'),
    ).toHaveAttribute('aria-invalid', 'true');
    expect(envios).toEqual([]);
  });

  it('envía todo con «acepta» en verdadero, borra el borrador solo al confirmar y avisa', async () => {
    const envios: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).includes('/gerentes/postulaciones')) {
        envios.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return new Response('{"ok":true}', { status: 201 });
      }
      return new Response('{}', { status: 200 });
    });
    render(<FormGerente idioma="en" />);
    await llenar('en');
    for (const casilla of screen.getAllByRole('checkbox')) await userEvent.click(casilla);
    await userEvent.click(screen.getByRole('button', { name: 'Send my application' }));
    await waitFor(() => expect(envios).toHaveLength(1));
    expect(envios[0]).toMatchObject({
      nombre: 'Andrea Rojas',
      celular: '+58 412 0000000',
      tieneLocal: 'si',
      localDireccion: 'Avenida principal, local 4',
      horas: '5-6',
      conoceLineas: 'no',
      acepta: true,
      idioma: 'en',
      // C-CANDIDATO-CAPITAL
      residencia: 'mas_5',
      ocupacion: 'negocio_propio',
      equipo: '6_20',
      negocio: 'si',
      negocioCual: 'Tienda de repuestos',
      comercios: '6_20',
      punto: 'si',
      vehiculo: 'no',
      capital: '3000_5000',
      origenCapital: 'propio',
      inicio: 'un_mes',
      aceptaCapital: true,
    });
    expect(await screen.findByRole('status')).toHaveTextContent('We received your application');
  });

  it('lo escrito vuelve al recargar (borrador) y un error del servidor no lo borra', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('/gerentes/postulaciones')
        ? new Response(JSON.stringify({ error: 'Escribe tu ciudad o zona.', campo: 'zona' }), {
            status: 400,
          })
        : new Response('{}', { status: 200 }),
    );
    const { unmount } = render(<FormGerente idioma="es" />);
    await llenar('es');
    for (const casilla of screen.getAllByRole('checkbox')) await userEvent.click(casilla);
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mi postulación' }));
    expect(await screen.findByText('Escribe tu ciudad o zona.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre y apellido')).toHaveValue('Andrea Rojas');
    await new Promise((r) => setTimeout(r, 700));
    unmount();
    render(<FormGerente idioma="es" />);
    expect(await screen.findByText('Recuperamos lo que estabas escribiendo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre y apellido')).toHaveValue('Andrea Rojas');
  });
});

describe('C-CANDIDATO-GERENTE · la invitación del registro trae su ciudad al formulario', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    window.localStorage.clear();
  });

  it('con ?zona=Novi la casilla «Ciudad o zona» llega llena', async () => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/zone-managers?zona=Novi');
    render(<FormGerente idioma="en" />);
    await waitFor(() =>
      expect((screen.getByLabelText('City or area') as HTMLInputElement).value).toBe('Novi'),
    );
  });
});
