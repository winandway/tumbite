import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CabeceraFicha, PildoraLuz, iniciales } from './CabeceraFicha';

// C-FICHA-CABECERA: correo y teléfono completos con copiar; si llegan tapados, nunca se copia lo tapado.
describe('C-FICHA-CABECERA · la cabecera fija', () => {
  const base = {
    id: 'u1',
    tipo: 'repartidor' as const,
    nombre: 'Valeria Ríos',
    detalle: 'US-MIA-000001 · Miami · Conductor',
    foto: null,
    luz: null,
    idioma: 'es' as const,
  };

  it('sin foto salen las iniciales', () => {
    render(<CabeceraFicha {...base} correo="valeria@ejemplo.com" telefono="+13055550111" />);
    expect(screen.getByText('VR')).toBeInTheDocument();
    expect(iniciales('  ana  ')).toBe('A');
  });

  it('el dato tapado no trae «Copiar»: va con «Ver dato»', () => {
    render(<CabeceraFicha {...base} correo="v···@ejemplo.com" telefono="" />);
    const correo = screen.getByTestId('cabecera-correo');
    expect(within(correo).queryByRole('button', { name: /Copiar/ })).toBeNull();
    expect(correo).toHaveTextContent('v···@ejemplo.com');
    expect(screen.getByTestId('cabecera-telefono')).toHaveTextContent('Sin teléfono');
  });

  afterEach(() => vi.unstubAllGlobals());

  // El aviso «Copiado» se apaga solo; si la ficha se cierra antes, no queda ningún reloj suelto (en la
  // nube tumbaba una tanda entera con «window is not defined»).
  it('cerrar la ficha después de copiar no deja el reloj corriendo', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } });
    const apagados = vi.spyOn(window, 'clearTimeout');
    const puestos = vi.spyOn(window, 'setTimeout');
    const r = render(<CabeceraFicha {...base} correo="valeria@ejemplo.com" telefono="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar el correo' }));
    await screen.findByRole('button', { name: 'Copiado' });
    // C-PRUEBAS-SIN-CARRERA (12 dic 2026): el reloj de «Copiado» lo pone un efecto DESPUÉS de pintar.
    // En una máquina cargada de la nube la prueba miraba antes de que el efecto corriera, no encontraba
    // el reloj y fallaba en falso (4 corridas en 3 días, verde al repetir). Se espera al efecto.
    await waitFor(() => expect(puestos.mock.calls.some((l) => l[1] === 1600)).toBe(true));
    const i = puestos.mock.calls.findIndex((l) => l[1] === 1600);
    const reloj = puestos.mock.results[i]?.value as number;
    r.unmount();
    expect(apagados).toHaveBeenCalledWith(reloj);
    vi.restoreAllMocks();
  });

  it('el dato completo trae «Copiar»', () => {
    render(<CabeceraFicha {...base} correo="valeria@ejemplo.com" telefono="+13055550111" />);
    expect(screen.getByRole('button', { name: 'Copiar el correo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copiar el teléfono' })).toBeInTheDocument();
  });
});

// C-WHATSAPP-FALTA-COHERENTE (4 dic 2026, caso Nefer Dario): la píldora de la cabecera nunca dice
// «Le faltan 0 pasos»; si su ciudad no abre y no le falta nada, dice que espera a su ciudad.
describe('C-WHATSAPP-FALTA-COHERENTE · la píldora de la cabecera', () => {
  const luz = (extra: Record<string, unknown>) =>
    ({
      puede: false,
      recibiendo: false,
      servicios: [],
      enEspera: false,
      faltan: [],
      ...extra,
    }) as never;

  it('en espera de su ciudad y sin nada pendiente: «En espera de su ciudad», nunca «0 pasos»', () => {
    render(<PildoraLuz idioma="es" luz={luz({ enEspera: true })} />);
    const p = screen.getByTestId('cabecera-luz');
    expect(p).toHaveTextContent('En espera de su ciudad');
    expect(p).not.toHaveTextContent('0 pasos');
  });

  it('en espera con un paso suyo: lo cuenta igual («Le falta 1 paso»)', () => {
    render(
      <PildoraLuz
        idioma="es"
        luz={luz({ enEspera: true, faltan: [{ clave: 'vehiculo', quien: 'conductor' }] })}
      />,
    );
    expect(screen.getByTestId('cabecera-luz')).toHaveTextContent('Le falta 1 paso');
  });
});

// C-BONO-VISIBLE (1 dic 2026, Richard): en la cabecera, junto al correo y el teléfono, el saldo, el
// botón «Cargar saldo» y la línea del bono («pendiente: falta …» o «entregado el …»).
describe('C-BONO-VISIBLE · saldo y bono en la cabecera', () => {
  it('dice el saldo, abre la carga y nombra lo que falta para el bono', async () => {
    const { SaldoCabecera } = await import('./SaldoCabecera');
    let abierta = false;
    render(
      <CabeceraFicha
        id="u1"
        tipo="repartidor"
        nombre="Valeria Ríos"
        detalle="Conductor"
        foto={null}
        luz={null}
        idioma="es"
        correo="valeria@ejemplo.com"
        telefono="+13055550111"
        debajo={
          <SaldoCabecera
            saldo={{ monto: 1250, moneda: 'USD', cargaMaxima: 5000 }}
            bono={{ estado: 'pendiente', motivo: 'falta_listo', monto: 500, moneda: 'USD' }}
            luz={{
              puede: false,
              recibiendo: false,
              servicios: [],
              enEspera: false,
              faltan: [{ clave: 'vehiculo_aprobado', quien: 'equipo' }],
            }}
            idioma="es"
            cargando={false}
            abrirCarga={() => {
              abierta = true;
            }}
          />
        }
      />,
    );
    const cab = screen.getByTestId('cabecera-ficha');
    expect(within(cab).getByTestId('cabecera-saldo').textContent).toMatch(/Saldo: \$12\.50/);
    const bono = within(cab).getByTestId('bono-bienvenida');
    expect(bono.textContent).toMatch(/^Bono de bienvenida: 5 USD pendiente Falta: .+\./);
    within(cab).getByTestId('cabecera-cargar-saldo').click();
    expect(abierta).toBe(true);
  });
});
