import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperSaldoClientes } from '../SuperSaldoClientes';
import { ListaCasos, TarjetaCaso } from './Piezas';

/**
 * C-TARJETA-POR-CASO (17 dic 2026, Richard): en cada lista donde hay que decidir (aprobar, rechazar,
 * acreditar…) cada caso va en SU tarjeta, con sus botones DENTRO y con el nombre de a quién afectan.
 * Richard: «siempre tengo que preguntar porque no recuerdo si es el de abajo o el de arriba».
 */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const REVISIONES = [
  {
    operacionId: 'op1',
    monto: 372,
    moneda: 'USD',
    detalle: 'Demasiado corto: 4.8 km en 11 min.',
    cliente: 'Valentina',
    conductor: 'Edduin RODRIGUEZ',
    creadoEn: '2026-12-09 17:31:48',
    ciudad: 'Valencia',
    origenes: [{ tipo: 'promocion', nombre: 'Bienvenida Valencia', monto: 372 }],
  },
  {
    operacionId: 'op2',
    monto: 165,
    moneda: 'USD',
    detalle: 'Terminó sin moverse.',
    cliente: 'Rubén',
    conductor: 'Gabriel García',
    creadoEn: '2026-12-09 16:36:15',
    ciudad: 'Guayana',
    origenes: [],
  },
];
const TOPES_MASIVA = {
  porCliente: 5000,
  porCarga: 5000,
  porDiaPersona: 20000,
  porDiaGlobal: 50000,
};
const TOPES = { porCarga: 5000, porDiaEquipo: 20000, porDiaCliente: 10000 };

function montarSaldo() {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      url,
      metodo: init?.method ?? 'GET',
      cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
    });
    if (url.includes('saldo-regalos/reglas')) return Response.json({ zonas: [] });
    if (url.includes('saldo-regalos'))
      return Response.json({ cargas: [], topes: TOPES_MASIVA, maximos: TOPES_MASIVA });
    if (init?.method === 'POST') return Response.json({ ok: true });
    return Response.json({
      clientes: [],
      resumen: { disponible: 0, apartado: 0, enRevision: 2, moneda: 'USD' },
      revisiones: REVISIONES,
      topes: TOPES,
      maximos: TOPES,
    });
  });
  render(<SuperSaldoClientes idioma="es" />);
  return llamadas;
}

describe('C-TARJETA-POR-CASO: la pieza', () => {
  it('los botones van DENTRO de la tarjeta del caso, el monto en verde y el espacio entre tarjetas', () => {
    render(
      <ListaCasos testId="lista">
        <TarjetaCaso
          testId="uno"
          quien="Ana"
          monto="$5.00"
          acciones={<button type="button">Aprobar a Ana</button>}
        />
        <TarjetaCaso
          testId="dos"
          quien="Beto"
          monto="$7.00"
          montoTono="problema"
          acciones={<button type="button">Aprobar a Beto</button>}
        />
      </ListaCasos>,
    );
    const uno = screen.getByTestId('uno');
    const dos = screen.getByTestId('dos');
    expect(within(uno).getByRole('button', { name: 'Aprobar a Ana' })).toBeTruthy();
    expect(within(uno).queryByRole('button', { name: 'Aprobar a Beto' })).toBeNull();
    expect(within(dos).getByRole('button', { name: 'Aprobar a Beto' })).toBeTruthy();
    expect(uno.querySelector('footer button')).toBeTruthy();
    // Ganancia en verde; solo la pérdida va en rojo.
    expect(within(uno).getByText('$5.00').className).toContain('pd-caso-monto-exito');
    expect(within(dos).getByText('$7.00').className).toContain('pd-caso-monto-problema');
    expect(uno.parentElement).toBe(dos.parentElement);
  });

  it('la hoja de estilos: borde fino y sombra suave, sin franjas de color, espacio entre tarjetas', () => {
    const css = readFileSync(join(__dirname, 'tarjetaCaso.css'), 'utf8');
    expect(css).toMatch(/\.pd-caso\s*\{[^}]*border:\s*1px solid #2a2a2a/);
    expect(css).toMatch(/\.pd-caso\s*\{[^}]*box-shadow/);
    expect(css).toMatch(/\.pd-casos\s*\{[^}]*gap:\s*18px/);
    expect(css).not.toMatch(/border-(left|top|right|bottom):\s*[3-9]px/);
    expect(css).not.toMatch(/gradient/);
  });
});

describe('C-TARJETA-POR-CASO: Saldo de clientes → viajes en revisión', () => {
  it('cada viaje es su tarjeta; sus dos botones llevan el nombre y están dentro', async () => {
    montarSaldo();
    const uno = await screen.findByTestId('saldo-revision-op1');
    const dos = screen.getByTestId('saldo-revision-op2');
    expect(uno).not.toBe(dos);
    expect(uno.contains(dos)).toBe(false);
    // Arriba: el conductor y el monto (en verde).
    expect(within(uno).getByRole('heading', { name: /^Edduin RODRIGUEZ/ })).toBeTruthy();
    expect(within(uno).getByText('$3.72').className).toContain('pd-caso-monto-exito');
    // Debajo: el cliente, la fecha, el motivo y la nota.
    expect(uno.textContent).toContain('Valentina');
    expect(uno.textContent).toContain('2026-12-09 17:31:48');
    expect(uno.textContent).toContain('Demasiado corto');
    expect(within(uno).getByLabelText('Nota de la revisión')).toBeTruthy();
    // Los botones: dentro de SU tarjeta y con el nombre de a quién afectan.
    const aprobar1 = within(uno).getByRole('button', {
      name: 'Aprobar y pagar a Edduin RODRIGUEZ',
    });
    const rechazar1 = within(uno).getByRole('button', { name: 'Rechazar y devolver a Valentina' });
    expect(aprobar1.closest('[data-caso]')).toBe(uno);
    expect(rechazar1.closest('[data-caso]')).toBe(uno);
    expect(
      within(dos)
        .getByRole('button', { name: 'Aprobar y pagar a Gabriel García' })
        .closest('[data-caso]'),
    ).toBe(dos);
    expect(within(dos).getByRole('button', { name: 'Rechazar y devolver a Rubén' })).toBeTruthy();
    // Ningún botón de decisión queda fuera de una tarjeta de caso.
    const todos = screen
      .getAllByRole('button')
      .filter((b) => /^(Aprobar y pagar|Rechazar y devolver)/.test(b.textContent ?? ''));
    expect(todos).toHaveLength(4);
    for (const b of todos) expect(b.closest('[data-caso]')).not.toBeNull();
  });

  it('la confirmación repite el nombre y el monto, y solo entonces manda la decisión', async () => {
    const llamadas = montarSaldo();
    const uno = await screen.findByTestId('saldo-revision-op1');
    await userEvent.click(
      within(uno).getByRole('button', { name: 'Aprobar y pagar a Edduin RODRIGUEZ' }),
    );
    const confirmar = within(uno).getByTestId('saldo-revision-confirmar');
    expect(confirmar.textContent).toContain('$3.72');
    expect(confirmar.textContent).toContain('Edduin RODRIGUEZ');
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    await userEvent.click(within(uno).getByRole('button', { name: 'Sí, confirmar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
        url: '/datos/admin/saldo-clientes/revisiones/op1',
        cuerpo: { aprobar: true, nota: '' },
      }),
    );
  });

  it('rechazar también confirma con el nombre del cliente y el monto', async () => {
    const llamadas = montarSaldo();
    const dos = await screen.findByTestId('saldo-revision-op2');
    await userEvent.click(within(dos).getByRole('button', { name: 'Rechazar y devolver a Rubén' }));
    const confirmar = within(dos).getByTestId('saldo-revision-confirmar');
    expect(confirmar.textContent).toContain('Rubén');
    expect(confirmar.textContent).toContain('$1.65');
    await userEvent.click(within(dos).getByRole('button', { name: 'No, volver' }));
    expect(llamadas.some((l) => l.metodo === 'POST')).toBe(false);
    expect(within(dos).getByRole('button', { name: 'Rechazar y devolver a Rubén' })).toBeTruthy();
  });

  it('cada tarjeta dice la CIUDAD arriba, junto al nombre, y de dónde salió el saldo', async () => {
    montarSaldo();
    const uno = await screen.findByTestId('saldo-revision-op1');
    const dos = screen.getByTestId('saldo-revision-op2');
    const encabezado = within(uno).getByRole('heading', { name: /Edduin RODRIGUEZ/ });
    expect(within(encabezado).getByTestId('caso-ciudad').textContent).toBe('Valencia');
    expect(
      within(within(dos).getByRole('heading', { name: /Gabriel García/ })).getByTestId(
        'caso-ciudad',
      ).textContent,
    ).toBe('Guayana');
    // De dónde salió el saldo: la promoción con su nombre; sin lotes, no se inventa.
    expect(within(uno).getByTestId('saldo-revision-origen').textContent).toContain(
      'Una promoción «Bienvenida Valencia»',
    );
    expect(within(dos).getByTestId('saldo-revision-origen').textContent).toContain(
      'No se puede saber',
    );
  });

  it('el filtro por ciudad deja solo los casos de esa ciudad', async () => {
    montarSaldo();
    await screen.findByTestId('saldo-revision-op1');
    const filtro = within(screen.getByTestId('filtro-ciudad')).getByRole('combobox');
    await userEvent.selectOptions(filtro, 'Valencia');
    expect(screen.queryByTestId('saldo-revision-op2')).toBeNull();
    expect(screen.getByTestId('saldo-revision-op1')).toBeTruthy();
    await userEvent.selectOptions(filtro, '');
    expect(screen.getByTestId('saldo-revision-op2')).toBeTruthy();
  });
});

/** Todo el código del panel y del Gerente, para el barrido. */
function fuentes(dir: string, acumulado: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) {
      if (nombre !== 'node_modules') fuentes(ruta, acumulado);
    } else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) acumulado.push(ruta);
  }
  return acumulado;
}

/**
 * Pantallas con botones de decisión que NO son una lista de casos (una sola ficha, una fila de
 * tabla, un menú de tres puntos o una acción de gestión). Cada una dice por qué. Una pantalla
 * nueva con una lista de decisiones usa `TarjetaCaso`; si no, no entra aquí sin motivo escrito.
 */
const EXENTAS: Record<string, string> = {
  'SuperCamilaFallos.tsx': 'preguntas de Camila: tarjeta propia por pregunta, sin persona',
  'SuperCamila.tsx': 'un solo formulario de revisión de una pregunta',
  'FichaNegocioKyc.tsx': 'la ficha de UN comercio (cada papel va en su fila dentro de la ficha)',
  'KycSimple.tsx': 'la ficha de UNA persona',
  'SuperKycFicha.tsx': 'la ficha de UNA persona',
  'VehiculoSinEnviar.tsx': 'un vehículo dentro de la ficha de UNA persona',
  'SuperMoto.tsx': 'los papeles de UNA persona dentro de su ficha',
  'SuperFichas.tsx': 'un solo formulario',
  'SuperBanners.tsx': 'gestión de piezas (editar, pausar, publicar), sin decisión sobre personas',
  'Pedidos.tsx': 'el panel del restaurante: aceptar un pedido con su tiempo (tarjeta propia)',
  'flex/PanelEmpresa.tsx': 'aceptar los términos: un solo botón',
};

/**
 * Listas de casos cuya ciudad NO se puede saber (el dato no existe en su tabla), cada una con su
 * motivo. Toda otra lista pasa `ciudad=` a su tarjeta; si no, esta prueba la frena.
 */
const SIN_CIUDAD: Record<string, string> = {
  'SuperAprobaciones.tsx':
    'decisiones del equipo sobre límites y montos generales: no son de una ciudad',
  'ExcepcionesConciliacion.tsx':
    'la conciliación es de toda la plataforma por día, no de una ciudad',
  'RecargasLocalesAdmin.tsx': 'las empresas de Flex se registran por país, no por ciudad',
};

describe('C-TARJETA-POR-CASO: barrido de todo el panel', () => {
  const RAIZ = join(__dirname, '..', '..');
  // C-DOMINIO-DIVISIONES: el panel de empresas de Divoox Flex vive aparte; sus pantallas se nombran
  // «panel/flex/…» como cuando vivían aquí, para que las exenciones sigan diciendo lo mismo.
  const FLEX = join(RAIZ, '..', '..', 'flex', 'src', 'pantallas');
  const archivos = [
    ...fuentes(join(RAIZ, 'panel')),
    ...fuentes(join(RAIZ, 'agente')),
    ...fuentes(FLEX),
  ];
  const relPanel = (f: string) =>
    f.startsWith(FLEX)
      ? `panel/flex/${f.slice(FLEX.length + 1)}`
      : (f.split('/panel/src/')[1] ?? f);
  const DECISION = /\{t\.(aprobar|rechazar|acreditar|aceptar|firmar)\b/;

  it('toda pantalla con botones de decisión usa TarjetaCaso, o está exenta con su motivo', () => {
    const sueltas: string[] = [];
    for (const f of archivos) {
      const rel = relPanel(f);
      const texto = readFileSync(f, 'utf8');
      if (!DECISION.test(texto)) continue;
      if (/TarjetaCaso/.test(texto)) continue;
      const corto = rel.replace(/^panel\//, '');
      if (EXENTAS[corto]) continue;
      sueltas.push(rel);
    }
    expect(sueltas).toEqual([]);
  });

  it('en las pantallas con tarjeta, el texto del botón lleva el nombre: se llama como función', () => {
    const sinNombre: string[] = [];
    for (const f of archivos) {
      const texto = readFileSync(f, 'utf8');
      if (!/<TarjetaCaso/.test(texto)) continue;
      if (/\{t\.(aprobar|rechazar|acreditar|aceptar|firmar)\}/.test(texto))
        sinNombre.push(relPanel(f));
    }
    expect(sinNombre).toEqual([]);
  });

  it('cada tarjeta de caso dice su ciudad (ciudad=), o la lista está en SIN_CIUDAD con su motivo', () => {
    const sinCiudad: string[] = [];
    for (const f of archivos) {
      const rel = relPanel(f).replace(/^panel\//, '');
      if (rel === 'panel/armazon/Piezas.tsx' || rel.startsWith('armazon/')) continue;
      const texto = readFileSync(f, 'utf8');
      if (!/<TarjetaCaso/.test(texto)) continue;
      if (SIN_CIUDAD[rel]) continue;
      if (!/<TarjetaCaso[^>]*\bciudad=/s.test(texto) && !/\bciudad=\{/.test(texto))
        sinCiudad.push(rel);
    }
    expect(sinCiudad).toEqual([]);
  });

  it('las exenciones siguen existiendo (si un archivo desaparece, se quita de la lista)', () => {
    const RAIZ_PANEL = join(RAIZ, 'panel');
    for (const rel of [...Object.keys(EXENTAS), ...Object.keys(SIN_CIUDAD)]) {
      const ruta = rel.startsWith('flex/') ? join(FLEX, rel.slice(5)) : join(RAIZ_PANEL, rel);
      expect(() => statSync(ruta)).not.toThrow();
    }
  });
});
