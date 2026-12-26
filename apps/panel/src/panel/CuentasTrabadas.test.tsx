import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TEXTOS_PANEL } from './textos';
import { gruposAdmin } from './armazon/menus';
import { CuentasTrabadas } from './CuentasTrabadas';

/**
 * C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Fabián en Guayana) — todos los países. Cada cuenta
 * trabada dice el motivo en palabras, lo que lo arregla y desde cuándo, con el botón que corresponde:
 * «Cerrar el viaje trabado» solo con un viaje a medias, «Desconectarlo» solo al conectado que no ve las
 * ofertas. Y está en el menú del día, junto a la flota de la ciudad.
 */
type Llamada = { url: string; metodo: string };
let llamadas: Llamada[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  llamadas = [];
});

const cuenta = (id: string, motivo: string, conectado = false, caso?: unknown) => ({
  caso,
  conductorId: id,
  nombre: `Conductor ${id}`,
  codigo: `XX-AAA-00000${id}`,
  zonaId: 'XX-ZONA',
  zona: 'Ciudad Ejemplo',
  conectado,
  motivos: [{ motivo, desde: '2026-12-08 13:00:00', referencia: null }],
  desde: '2026-12-08 13:00:00',
});

const AJUSTES = { avisos: true, desconectar: true, ofertasSeguidas: 3 };
function servidor(cuentas: unknown[], destrabadas: unknown[] = []) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({ url, metodo: init?.method ?? 'GET' });
    const cuerpo =
      init?.method === 'POST'
        ? { ok: true, motivos: [] }
        : init?.method === 'PUT'
          ? { ok: true }
          : String(url).endsWith('/comprobacion')
            ? { total: 62, porWhatsapp: 40, porApp: 12, aPersona: 10 }
            : { cuentas, destrabadas, ajustes: AJUSTES };
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  });
}

describe('C-CUENTAS-TRABADAS: la pantalla del superadmin', () => {
  it('motivo en palabras, cómo se arregla y solo el botón que corresponde', async () => {
    servidor([
      cuenta('1', 'ofertas_sin_respuesta', true),
      cuenta('2', 'viaje_trabado'),
      cuenta('3', 'sin_avisos'),
    ]);
    render(<CuentasTrabadas base="/panel/super" idioma="es" />);
    expect(await screen.findByTestId('trabada-motivos-1')).toHaveTextContent(
      /Varias ofertas vencieron seguidas sin respuesta/,
    );
    expect(screen.getByTestId('trabada-motivos-3')).toHaveTextContent(
      /Su celular no está registrado para recibir avisos.*toque «Permitir»/,
    );
    expect(screen.getAllByRole('button', { name: 'Desconectarlo' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Cerrar el viaje trabado' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Abrir Camila/ })).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Conductor 1' })).toHaveAttribute(
      'href',
      '/panel/super/drivers/1',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Desconectarlo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Listo. La lista ya se actualizó.');
    expect(llamadas).toContainEqual({
      url: '/datos/admin/repartidores/1/trabada/desconectar',
      metodo: 'POST',
    });
  });

  it('sin nadie trabado lo dice; en inglés también', async () => {
    servidor([]);
    render(<CuentasTrabadas base="/panel/super" idioma="en" />);
    expect(
      await screen.findByText('No stuck accounts. Everyone who can work is getting trips.'),
    ).toBeInTheDocument();
  });

  it('C-TRABADAS-AUTO: separa lo que necesita a una persona de lo que el sistema sigue solo, con el estado de cada caso', async () => {
    const caso = (estado: string, avisos: number, porque: string | null = null) => ({
      estado,
      avisos,
      via: avisos ? 'whatsapp' : null,
      porque,
      ultimoAvisoEn: avisos ? '2026-12-10 13:00:00' : null,
    });
    servidor(
      [
        cuenta('1', 'sin_conectarse', false, caso('necesita_persona', 2, 'sin_cambio')),
        cuenta('2', 'sin_avisos', false, caso('avisado', 1)),
        cuenta('3', 'nunca_conectado', false, caso('en_espera', 0)),
      ],
      [
        {
          conductorId: '9',
          nombre: 'Conductor 9',
          zona: 'Ciudad Ejemplo',
          cerradoEn: '2026-12-11 09:00:00',
          avisos: 1,
          via: 'whatsapp',
        },
      ],
    );
    render(<CuentasTrabadas base="/panel/super" idioma="es" />);
    const persona = await screen.findByTestId('trabadas-persona');
    expect(persona).toHaveTextContent('Conductor 1');
    expect(persona).not.toHaveTextContent('Conductor 2');
    expect(screen.getByTestId('trabada-caso-1')).toHaveTextContent(
      'Necesita a una personaSe le avisó 2 veces y sigue igual.',
    );
    expect(screen.getByTestId('trabada-caso-2')).toHaveTextContent(
      /Avisado.*Primer aviso enviado por WhatsApp/,
    );
    expect(screen.getByText('Inactividad en observación, sin avisos')).toBeInTheDocument();
    expect(screen.getByTestId('trabadas-destrabadas')).toHaveTextContent(
      /Conductor 9.*con un aviso.*Destrabado/,
    );
    expect(document.querySelector('a[href*="wa.me"]')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Abrir Camila/ })).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Camila para Conductor 1' }));
    expect(
      await screen.findByText('Sin conversación disponible. No se envió nada.'),
    ).toBeInTheDocument();
    expect(llamadas.at(-1)).toEqual({
      metodo: 'GET',
      url: '/datos/admin/camila/hilos?conductor=1',
    });
    // Los ajustes del automático: el umbral se guarda y la comprobación dice a cuántos les llega solo.
    fireEvent.click(screen.getByText('Ajustes del automático'));
    fireEvent.change(screen.getByLabelText('Ofertas seguidas sin respuesta que desconectan'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar ajustes' }));
    expect(await screen.findByText('Ajustes guardados.')).toBeInTheDocument();
    expect(llamadas).toContainEqual({
      url: '/datos/admin/viajes/trabadas-ajustes',
      metodo: 'PUT',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Comprobar ahora' }));
    expect(await screen.findByTestId('trabadas-comprobacion')).toHaveTextContent(
      '40 con permiso de WhatsApp, 12 con app y 10 sin canal',
    );
  });

  it('sin nadie que necesite a una persona, lo dice en verde', async () => {
    servidor([cuenta('2', 'sin_avisos')]);
    render(<CuentasTrabadas base="/panel/super" idioma="es" />);
    expect(await screen.findByTestId('trabadas-persona-vacio')).toHaveTextContent(
      'Nadie necesita a una persona ahora.',
    );
  });

  it('está en Operación, justo debajo de «Operación de ciudad»', () => {
    const [operacion] = gruposAdmin(TEXTOS_PANEL.es, 'es', '/panel/x', '/panel/x', true);
    const claves = operacion?.items.map((i) => i.clave) ?? [];
    expect(claves[claves.indexOf('city-operations') + 1]).toBe('stuck-accounts');
    expect(operacion?.items.find((i) => i.clave === 'stuck-accounts')?.texto).toBe(
      'Cuentas trabadas',
    );
  });

  it.each([
    ['es', 'Por completar papeles', 'Necesitan a una persona'],
    ['en', 'Paperwork to finish', 'Need a person'],
  ] as const)(
    'C-TRABADAS-FOTO-Y-OTRO: a quien solo le falta la foto se cuenta aparte del número rojo (%s)',
    async (idioma, papeles, persona) => {
      const aPersona = {
        estado: 'necesita_persona',
        avisos: 0,
        via: null,
        porque: null,
        ultimoAvisoEn: null,
      };
      const conDos = cuenta('3', 'vehiculo_sin_fotos', false, aPersona);
      conDos.motivos.push({ motivo: 'sin_avisos', desde: conDos.desde, referencia: null });
      servidor([
        cuenta('1', 'vehiculo_sin_fotos', false, aPersona),
        cuenta('2', 'vehiculo_sin_fotos', false, aPersona),
        conDos,
      ]);
      render(<CuentasTrabadas base="/panel/super" idioma={idioma} />);
      const valor = async (etiqueta: string) =>
        (
          await screen.findByText(etiqueta, { selector: '.pd-metrica-etiqueta' })
        ).parentElement?.querySelector('.pd-metrica-valor')?.textContent;
      expect(await valor(papeles)).toBe('2');
      expect(await valor(persona)).toBe('1');
    },
  );
});
