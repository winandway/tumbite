import { RUTAS_FIJAS } from './docs/paginasBuscador';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { direccionNueva, enIdiomaDireccion, presentacionDivoox } from '@tumbite/compartido';
import { App } from '../App';
import { FormGerente } from './GerentesZona';
import { DOCS } from './docs/guias';

/**
 * C-POSTULACION-GERENTE (30 nov 2026, orden de Richard por Gerencia): la página del cargo de Gerente
 * de Zona (bilingüe, en el pie, en Docs, sin números ni «startup») y su formulario de postulación
 * (casillas revisadas en su idioma, borrador que no se pierde, envío al servidor).
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');

const PLAN =
  'Arranco con los grupos de conductores que ya conozco y con diez comercios de mi zona. El primer mes hago publicidad en redes y en la calle, con uniformes para el equipo, y un evento de lanzamiento en la plaza.';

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
  // Cada pregunta de opciones es un grupo con su título y sus botones.
  const elegir = async (pregunta: string, opcion: string) =>
    userEvent.click(
      within(screen.getByRole('group', { name: pregunta })).getByRole('radio', { name: opcion }),
    );
  // C-CANDIDATO-CAPITAL v2: las preguntas de la página «antes y después» que aprobó Richard.
  await elegir(
    t(
      '¿Cuál ha sido tu negocio o cargo más importante?',
      'What has been your most important business or role?',
    ),
    t('Dueño de negocio con empleados', 'Business owner with employees'),
  );
  await elegir(
    t('¿Cuántas personas tenías a cargo?', 'How many people did you manage?'),
    t('11 a 50', '11 to 50'),
  );
  await elegir(
    t('¿Cuántos años lo llevaste?', 'For how many years?'),
    t('Más de 3', 'More than 3'),
  );
  await userEvent.selectOptions(
    screen.getByLabelText(
      t(
        '¿Con cuánto crees que se hace el lanzamiento de una app de reparto en tu ciudad?',
        'How much do you think it takes to launch a delivery app in your city?',
      ),
    ),
    '25000',
  );
  await elegir(
    t('¿Has pagado publicidad para un negocio?', 'Have you paid for advertising for a business?'),
    t('Las dos', 'Both'),
  );
  await elegir(
    t('¿Cuánto llegaste a invertir en un mes?', 'How much did you invest in one month, at most?'),
    t('300 a 1.000 USD', 'US$300 to US$1,000'),
  );
  await elegir(
    t(
      '¿A cuántos conductores podrías sumar el primer mes?',
      'How many drivers could you bring in the first month?',
    ),
    t('20 a 100', '20 to 100'),
  );
  await elegir(
    t('¿Y cuántos comercios o restaurantes?', 'And how many businesses or restaurants?'),
    t('10 a 30', '10 to 30'),
  );
  await elegir(
    t(
      '¿Diriges o conoces a algún dueño de línea de taxi o moto?',
      'Do you run, or know the owner of, a taxi or motorcycle-taxi line?',
    ),
    t('Conozco a varios', 'I know several'),
  );
  await elegir(
    t(
      '¿Tienes empresa registrada (RIF jurídico o similar)?',
      'Do you have a registered company (EIN or similar)?',
    ),
    t('Sí', 'Yes'),
  );
  await elegir(
    t('¿Tienes local u oficina en la ciudad?', 'Do you have a shop or office in the city?'),
    t('Sí, propio o alquilado', 'Yes, owned or rented'),
  );
  await elegir(t('¿Cuándo podrías lanzar?', 'When could you launch?'), t('Este mes', 'This month'));
  await userEvent.selectOptions(
    screen.getByLabelText(t('Horas al día que puedes dedicarle', 'Hours a day you can dedicate')),
    '5-6',
  );
  await userEvent.selectOptions(
    screen.getByLabelText(t('¿A qué hora es mejor llamarte?', 'What time is best to call you?')),
    'tarde',
  );
  await userEvent.type(
    screen.getByLabelText(
      t(
        'En pocas líneas: ¿cómo harías que tu ciudad conozca Divoox en los primeros tres meses?',
        'In a few lines: how would you make your city know Divoox in the first three months?',
      ),
    ),
    PLAN,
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
      // Cómo gana se conversa con la Gerencia: ningún número, ni «beta» o «estamos empezando».
      // C-STARTUP-DONDE-HACE-FALTA (16 dic 2026, Richard): «startup» solo en la frase aprobada de
      // presentación, con orgullo; fuera de ella sigue prohibida.
      const idiomaPagina = ruta.startsWith('/es') ? 'es' : 'en';
      expect(main.textContent).toContain(presentacionDivoox(idiomaPagina));
      expect(String(main.textContent).split(presentacionDivoox(idiomaPagina)).join('')).not.toMatch(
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

  it('quien nunca pagó publicidad no ve «cuánto invertiste en un mes»', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    render(<FormGerente idioma="es" />);
    const grupo = screen.getByRole('group', { name: '¿Has pagado publicidad para un negocio?' });
    await userEvent.click(within(grupo).getByRole('radio', { name: 'Sí, en redes sociales' }));
    expect(
      screen.getByRole('group', { name: '¿Cuánto llegaste a invertir en un mes?' }),
    ).toBeTruthy();
    await userEvent.click(within(grupo).getByRole('radio', { name: 'Nunca' }));
    expect(
      screen.queryByRole('group', { name: '¿Cuánto llegaste a invertir en un mes?' }),
    ).toBeNull();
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
    expect(encabezado).toHaveTextContent('con su propio capital');
    expect(encabezado).toHaveTextContent('El monto exacto sale de un estudio que hacemos juntos');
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
    // C-CANDIDATO-CAPITAL: sin la casilla del capital ni el plan de 200 caracteres no se envía.
    expect(screen.getByText('Marca esta casilla para enviar tu postulación.')).toBeInTheDocument();
    expect(screen.getByText('Cuéntanos tu plan en al menos 200 caracteres.')).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        '¿Con cuánto crees que se hace el lanzamiento de una app de reparto en tu ciudad?',
      ),
    ).toHaveAttribute('aria-invalid', 'true');
    // Lo que se quitó: nunca se le pregunta cuánto capital tiene ni de dónde sale.
    expect(document.body.textContent).not.toMatch(/con cuánto capital cuentas|de dónde saldría/i);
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
      horas: '5-6',
      horario: 'tarde',
      acepta: true,
      idioma: 'en',
      // C-CANDIDATO-CAPITAL v2
      cargo: 'dueno_empleados',
      aCargo: '11_50',
      anios: 'mas_3',
      estimado: '25000',
      publicidad: 'ambas',
      publicidadMes: '300_1000',
      conductores: '20_100',
      comercios: '10_30',
      lineas: 'conozco',
      empresa: 'si',
      local: 'si',
      instagram: '',
      lanzar: 'este_mes',
      plan: PLAN,
      aceptaCapital: true,
    });
    expect(await screen.findByRole('status')).toHaveTextContent('We received your application');
  });

  it('en celular cada opción guarda su círculo pequeño y el texto entero a su lado', () => {
    // Caso real (16 dic 2026): el estilo general de las casillas estiraba el círculo y «1 a 10» salía
    // en tres renglones. La regla propia de la opción va DESPUÉS de la general y fija su ancho.
    const css = readFileSync(join(__dirname, '..', 'estilos.css'), 'utf8');
    const propia = css.indexOf(".form-gerente .gerentes-opcion input[type='radio'] {");
    expect(propia).toBeGreaterThan(-1);
    const regla = css.slice(propia, css.indexOf('}', propia));
    expect(regla).toMatch(/flex:\s*none/);
    expect(regla).toMatch(/width:\s*18px/);
    // Y las casillas dobles (País y Ciudad, Cédula y Celular) se apilan en celular.
    expect(css).toMatch(
      /@media \(max-width: 480px\)[^@]*\.form-gerente \.ld-dos \{\s*grid-template-columns: 1fr;/,
    );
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
