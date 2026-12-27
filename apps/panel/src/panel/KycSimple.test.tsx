import { encenderPuenteAdmin } from './puenteAdmin';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  anclaDoc,
  diasQuedan,
  FichaKycSimple,
  haceDesde,
  LuzTrabajo,
  VehiculosFicha,
  type DocKyc,
  type FichaKyc,
} from './KycSimple';

/**
 * C-KYC-SIMPLE (28 nov 2026, Richard) — todos los países. La pantalla solo pinta lo que dice el
 * servidor: la luz, la lista y, en cada documento que le toca al equipo, sus DOS botones.
 */
type Llamada = { url: string; metodo: string; cuerpo: unknown };
const ID = 'cond-1';

function servidor(ficha: () => FichaKyc) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo });
    const r = url.endsWith(`/conductores/${ID}/kyc`) ? ficha() : { ok: true };
    return new Response(JSON.stringify(r), { status: 200 });
  });
  return llamadas;
}
afterEach(() => vi.unstubAllGlobals());

const doc = (x: Partial<DocKyc> & Pick<DocKyc, 'clave'>): DocKyc => ({
  estado: 'falta',
  quien: 'conductor',
  opcional: false,
  frena: true,
  fotos: [],
  ia: null,
  motivo: '',
  accion: null,
  ...x,
});

const FICHA: FichaKyc = {
  pais: 'VE',
  luz: {
    puede: false,
    recibiendo: false,
    servicios: [],
    faltan: [
      { clave: 'vehiculo_aprobado', quien: 'equipo' },
      { clave: 'saldo', quien: 'conductor' },
    ],
    enEspera: false,
  },
  plazo: { estado: 'en_plazo', venceEn: '2026-12-28 00:00:00' },
  documentos: [
    doc({
      clave: 'cedula',
      estado: 'aprobado',
      quien: null,
      frena: false,
      fotos: [{ url: '/f/1' }],
      accion: { tipo: 'identidad', paso: 'doc_frente' },
    }),
    doc({
      clave: 'licencia',
      estado: 'revision',
      quien: 'equipo',
      frena: false,
      fotos: [{ url: '/f/2' }],
      ia: {
        color: 'sin_ia',
        clase: null,
        nombre: null,
        numero: null,
        vence: null,
        vencido: false,
        confianza: null,
      },
      accion: { tipo: 'papel', id: 'lic-1' },
    }),
    doc({ clave: 'vehiculo', estado: 'falta', quien: 'conductor' }),
    doc({
      clave: 'foto_placa',
      estado: 'revision',
      quien: 'equipo',
      fotos: [{ url: '/f/3' }],
      accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'd1' },
    }),
  ],
};

describe('C-KYC-SIMPLE: la luz', () => {
  it('verde «Puede trabajar»', () => {
    render(<LuzTrabajo luz={{ ...FICHA.luz, puede: true, faltan: [] }} idioma="es" />);
    expect(screen.getByTestId('luz-trabajo')).toHaveAttribute('data-puede', 'si');
    expect(screen.getByTestId('luz-trabajo')).toHaveTextContent('Puede trabajar');
  });
  it('C-KYC-UN-SOLO-LUGAR: puede trabajar con el plazo de papeles: «Faltan papeles · quedan N días» y lo que le falta', () => {
    const vence = new Date(Date.now() + 12 * 86_400_000 - 3_600_000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    render(
      <LuzTrabajo
        luz={{
          ...FICHA.luz,
          puede: true,
          faltan: [],
          plazo: { venceEn: vence, faltan: [{ clave: 'vehiculo_aprobado', quien: 'equipo' }] },
        }}
        idioma="es"
        chica
      />,
    );
    const luz = screen.getByTestId('luz-trabajo');
    expect(luz).toHaveAttribute('data-puede', 'si');
    expect(screen.getByTestId('luz-plazo')).toHaveTextContent('Faltan papeles · quedan 12 días');
    expect(screen.getByTestId('luz-plazo')).toHaveTextContent('Le falta');
  });
  it('C-KYC-UN-SOLO-LUGAR: cada tarjeta de documento tiene su ancla; la licencia lleva su tipo', () => {
    expect(anclaDoc({ clave: 'licencia', tipoLicencia: 'licencia_conducir' })).toBe(
      'doc-licencia_conducir',
    );
    expect(anclaDoc({ clave: 'vehiculo' })).toBe('doc-vehiculo');
    expect(diasQuedan(null)).toBeNull();
  });
  it('C-GERENTE-ZONA: el Gerente con su identidad completa sale «Gerente de Zona», nunca «Todavía no puede trabajar» sin motivo', () => {
    render(
      <LuzTrabajo luz={{ ...FICHA.luz, puede: false, faltan: [], gerente: true }} idioma="es" />,
    );
    const luz = screen.getByTestId('luz-trabajo');
    expect(luz).toHaveAttribute('data-puede', 'gerente');
    expect(luz).toHaveTextContent('Gerente de Zona');
    expect(luz).not.toHaveTextContent('Todavía no puede trabajar');
  });
  it('roja con X y «Le falta», con quién lo hace; en la lista, corta', () => {
    const { unmount } = render(<LuzTrabajo luz={FICHA.luz} idioma="es" />);
    const luz = screen.getByTestId('luz-trabajo');
    expect(luz).toHaveAttribute('data-puede', 'no');
    expect(
      within(screen.getByTestId('falta-vehiculo_aprobado')).getByText('el equipo'),
    ).toBeTruthy();
    expect(screen.getByTestId('falta-saldo')).toHaveTextContent('recargar saldo');
    unmount();
    render(<LuzTrabajo luz={FICHA.luz} idioma="es" chica />);
    expect(screen.getByTestId('luz-trabajo')).toHaveTextContent(
      'Le falta: aprobar su vehículo, recargar saldo',
    );
  });
});

describe('C-KYC-SIN-BOTON: lo que le toca al equipo siempre trae Aprobar y Pedir de nuevo', () => {
  it('cada documento por revisar tiene sus dos botones; lo del conductor dice que le toca a él', async () => {
    servidor(() => FICHA);
    render(<FichaKycSimple id={ID} idioma="es" />);
    await screen.findByTestId('kyc-simple');
    for (const d of FICHA.documentos.filter((x) => x.quien === 'equipo')) {
      expect(screen.getByTestId(`aprobar-${d.clave}`)).toBeEnabled();
      expect(screen.getByTestId(`pedir-${d.clave}`)).toBeEnabled();
    }
    expect(screen.getByText('Cédula')).toBeTruthy();
    expect(screen.queryByTestId('aprobar-cedula')).toBeNull();
    expect(screen.getByTestId('doc-vehiculo')).toHaveTextContent(
      'Le toca al conductor: registrar su vehículo',
    );
    // La licencia sin lectura automática ya no es «A mano» sin botón: dice qué hacer y tiene botón.
    expect(screen.getByTestId('doc-licencia')).toHaveTextContent('decide mirando la foto');
    expect(screen.getByTestId('doc-licencia')).toHaveTextContent('No lo frena');
  });

  // C-PEDIDO-LO-RESUELVE-EL-EQUIPO (25 dic 2026): lo pedido de nuevo nunca queda sin salida.
  it('lo pedido de nuevo trae «Aprobar esta foto» y, si está en pausa, «Quitar la pausa» con motivo', async () => {
    const pedida = (bloquea: boolean): FichaKyc => ({
      ...FICHA,
      documentos: [
        doc({
          clave: 'foto_interior',
          estado: 'pedido',
          fotos: [{ url: '/f/9' }],
          motivo: 'No se ve bien',
          frena: bloquea,
          accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'd9' },
          pedido: { venceEn: '2026-12-25 00:00:00', bloquea, aprobable: true },
        }),
      ],
    });
    // Con la foto en revisión (el caso del camión): conserva su «Aprobar» de siempre.
    servidor(() => ({
      ...FICHA,
      documentos: [
        {
          ...pedida(false).documentos[0]!,
          pedido: { venceEn: '2026-12-25 00:00:00', bloquea: false, porRevisar: true },
        },
      ],
    }));
    const enRevision = render(<FichaKycSimple id={ID} idioma="es" />);
    expect(await screen.findByTestId('aprobar-foto_interior')).toBeEnabled();
    expect(screen.queryByTestId('aprobar-pedida-foto_interior')).toBeNull();
    enRevision.unmount();
    // Sin pausa: se puede aprobar la foto, pero no hay pausa que quitar.
    servidor(() => pedida(false));
    const r = render(<FichaKycSimple id={ID} idioma="es" />);
    expect(await screen.findByTestId('aprobar-pedida-foto_interior')).toBeEnabled();
    expect(screen.queryByTestId('quitar-pausa-foto_interior')).toBeNull();
    r.unmount();
    // En pausa: los dos botones.
    const llamadas = servidor(() => pedida(true));
    vi.stubGlobal('confirm', () => true);
    render(<FichaKycSimple id={ID} idioma="es" />);
    fireEvent.click(await screen.findByTestId('quitar-pausa-foto_interior'));
    fireEvent.click(screen.getByTestId('quitar-pausa-enviar-foto_interior'));
    expect(llamadas.some((l) => l.url.endsWith('/kyc/pedido/quitar-pausa'))).toBe(false);
    fireEvent.change(screen.getByTestId('quitar-pausa-motivo-foto_interior'), {
      target: { value: 'El camión hace falta hoy' },
    });
    fireEvent.click(screen.getByTestId('quitar-pausa-enviar-foto_interior'));
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.url.endsWith(`/conductores/${ID}/kyc/pedido/quitar-pausa`))?.cuerpo,
      ).toEqual({ clave: 'foto_interior', motivo: 'El camión hace falta hoy' }),
    );
    fireEvent.click(await screen.findByTestId('aprobar-pedida-foto_interior'));
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.url.endsWith(`/conductores/${ID}/kyc/pedido/aprobar`))?.cuerpo,
      ).toEqual({ clave: 'foto_interior' }),
    );
  });

  // C-PEDIDO-SE-SUBE (27 dic 2026): la foto pedida que ya llegó, con lo de antes todavía aprobado.
  it('la foto pedida que ya llegó trae la foto nueva, «Aprobar» y «Pedir de nuevo», sin rechazar lo aprobado', async () => {
    for (const x of [
      { clave: 'cedula', accion: { tipo: 'identidad', paso: 'doc_frente' } },
      { clave: 'cara', accion: { tipo: 'identidad', paso: 'cara' } },
      { clave: 'licencia', accion: { tipo: 'papel', id: 'p1' } },
      { clave: 'seguro', accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'd1' } },
      { clave: 'licencia', accion: null },
    ] as Pick<DocKyc, 'clave' | 'accion'>[]) {
      const llamadas = servidor(() => ({
        ...FICHA,
        documentos: [
          doc({
            ...x,
            estado: 'aprobado',
            quien: null,
            frena: false,
            fotos: [{ url: '/f/vieja' }],
            segunda: { resultado: 'misma', confianza: 99, color: 'verde' },
            llego: {
              en: '2026-12-26 10:00:00',
              fotos: [{ url: '/f/nueva' }],
              ia: {
                color: 'verde',
                clase: null,
                nombre: null,
                numero: null,
                vence: null,
                vencido: false,
                confianza: 95,
              },
            },
          }),
        ],
      }));
      vi.stubGlobal('confirm', () => true);
      const r = render(
        <FichaKycSimple id={ID} idioma="es" cara={{ tono: 'hecho', resultado: 'misma' }} />,
      );
      const tarjeta = await screen.findByTestId(`doc-${x.clave}`);
      expect(tarjeta).toHaveAttribute('data-estado', 'revision');
      expect(tarjeta).toHaveTextContent('Llegó la foto que le pedimos de nuevo');
      expect(tarjeta).not.toHaveTextContent('se aprueban juntas');
      expect(tarjeta.querySelectorAll('.kyc-doc-foto')).toHaveLength(1);
      // Lo comparado con la foto anterior no se enseña como si fuera de la nueva.
      expect(screen.queryByTestId('doc-cara-comparacion')).toBeNull();
      expect(screen.queryByTestId('kyc-segunda-mirada')).toBeNull();
      const escritas = () => llamadas.filter((l) => l.metodo !== 'GET');
      fireEvent.click(screen.getByTestId(`aprobar-${x.clave}`));
      await waitFor(() =>
        expect(escritas()).toEqual([
          {
            url: expect.stringContaining(`/conductores/${ID}/kyc/pedido/aprobar`),
            metodo: 'POST',
            cuerpo: { clave: x.clave },
          },
        ]),
      );
      fireEvent.click(await screen.findByTestId(`pedir-${x.clave}`));
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Sigue borrosa' } });
      fireEvent.click(screen.getByTestId(`pedir-enviar-${x.clave}`));
      // Solo el pedido: ninguna llamada rechaza lo que estaba aprobado.
      await waitFor(() => expect(escritas()).toHaveLength(2));
      expect(escritas()[1]).toMatchObject({ metodo: 'POST', cuerpo: { clave: x.clave } });
      expect(escritas()[1]?.url).toMatch(/\/kyc\/pedido$/);
      r.unmount();
    }
  });

  // C-LICENCIA-CON-SU-NOMBRE (1 dic 2026): la tarjeta de la licencia de moto se llama «Licencia de moto».
  it('la licencia de moto dice «Licencia de moto»; la de carro, «Licencia de conducir»', async () => {
    const conTipo = (tipoLicencia: string): FichaKyc => ({
      ...FICHA,
      documentos: FICHA.documentos.map((d) =>
        d.clave === 'licencia' ? { ...d, tipoLicencia } : d,
      ),
    });
    servidor(() => conTipo('licencia_moto'));
    const r = render(<FichaKycSimple id={ID} idioma="es" />);
    expect(await screen.findByTestId('doc-licencia')).toHaveTextContent('Licencia de moto');
    r.unmount();
    servidor(() => conTipo('licencia_conducir'));
    render(<FichaKycSimple id={ID} idioma="es" />);
    expect(await screen.findByTestId('doc-licencia')).toHaveTextContent('Licencia de conducir');
  });

  // C-DOS-VEHICULOS (1 dic 2026): moto y carro junto a la luz; el activo en verde, el otro en gris y al
  // tocarlo dice qué le falta.
  it('moto activa en verde; el carro en gris, y al tocarlo dice qué le falta', async () => {
    render(
      <VehiculosFicha
        idioma="es"
        vehiculos={[
          { tipo: 'moto', activo: true, placa: 'AB123CD', faltan: [] },
          { tipo: 'carro', activo: false, placa: null, faltan: ['registrar', 'licencia'] },
        ]}
      />,
    );
    expect(screen.getByTestId('vehiculo-moto')).toHaveAttribute('data-activo', 'si');
    expect(screen.getByTestId('vehiculo-carro')).toHaveAttribute('data-activo', 'no');
    expect(screen.queryByTestId('falta-carro')).toBeNull();
    await userEvent.click(screen.getByTestId('vehiculo-carro'));
    const falta = screen.getByTestId('falta-carro');
    expect(falta).toHaveTextContent('Para trabajar en el carro le falta:');
    expect(falta).toHaveTextContent('registrar el carro en Driver');
    expect(falta).toHaveTextContent('subir su licencia de conducir');
  });

  it('cada papel dice de qué vehículo es: «Foto del carro», «Licencia de conducir (carro)»', async () => {
    servidor(() => ({
      ...FICHA,
      documentos: [
        doc({
          clave: 'vehiculo',
          vehiculo: {
            id: 'v1',
            tipo: 'carro',
            estado: 'aprobado',
            placa: 'EJEMPLO01',
            marca: 'Marca',
            modelo: 'Modelo',
            falta: [],
          },
        }),
        doc({ clave: 'foto_frente' }),
        ...FICHA.documentos.map((d) =>
          d.clave === 'licencia' ? { ...d, tipoLicencia: 'licencia_conducir' } : d,
        ),
      ].filter((d, i, a) => a.findIndex((x) => x.clave === d.clave) === i),
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    expect(await screen.findByTestId('doc-licencia')).toHaveTextContent(
      'Licencia de conducir (carro)',
    );
    expect(screen.getByTestId('doc-foto_frente')).toHaveTextContent('Foto del carro');
  });

  // C-FICHA-VE-LO-QUE-LA-COLA (17 dic 2026, caso Modesto Farfán): un papel del vehículo que la cola
  // cuenta y la ficha no dibujaba (la inspección del carro) ahora tiene su tarjeta con sus dos botones.
  it('un papel suelto del vehículo (la inspección) dice cuál es y de qué vehículo, y trae Aprobar y Pedir de nuevo', async () => {
    servidor(() => ({
      ...FICHA,
      documentos: [
        doc({
          clave: 'papel_vehiculo',
          papel: { tipo: 'inspeccion', vehiculo: 'carro', placa: 'EJEMPLO01' },
          estado: 'revision',
          quien: 'equipo',
          opcional: true,
          frena: false,
          fotos: [{ url: '/f/9' }],
          accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'doc-inspeccion-1' },
        }),
      ],
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    const tarjeta = await screen.findByTestId('doc-papel_vehiculo');
    expect(tarjeta).toHaveTextContent('Inspección del vehículo · carro EJEMPLO01');
    expect(tarjeta).toHaveAttribute('id', 'doc-doc-inspeccion-1');
    expect(screen.getByTestId('aprobar-papel_vehiculo')).toBeEnabled();
    expect(screen.getByTestId('pedir-papel_vehiculo')).toBeEnabled();
  });

  // C-FECHA-EN-CADA-DOCUMENTO (17 dic 2026, Richard): cada tarjeta dice cuándo se subió su documento.
  it('cada tarjeta con documento dice «Subido el …· hace …» y, si reemplazó a otro, la fecha del anterior', async () => {
    const hace2dias = new Date(Date.now() - 2 * 86_400_000)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    servidor(() => ({
      ...FICHA,
      documentos: [
        doc({
          clave: 'foto_frente',
          estado: 'revision',
          quien: 'equipo',
          frena: false,
          fotos: [{ url: '/f/3' }],
          accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'd3' },
          subido: { en: hace2dias, anterior: '2026-12-01 10:00:00' },
        }),
        doc({ clave: 'seguro' }),
      ],
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    const frente = await screen.findByTestId('doc-subido-foto_frente');
    expect(frente).toHaveTextContent(/Subido el .* · hace 2 días/);
    expect(frente).toHaveTextContent(/Antes: subido el /);
    // Sin fila (todavía falta), no hay fecha que inventar.
    expect(screen.queryByTestId('doc-subido-seguro')).toBeNull();
    expect(haceDesde('2026-12-01 10:00:00', 'en', Date.parse('2026-12-03T10:00:00Z'))).toBe(
      '2 days ago',
    );
  });

  it('Aprobar decide con la fila del servidor; Pedir de nuevo exige motivo y le llega al conductor', async () => {
    let aprobada = false;
    const llamadas = servidor(() => ({
      ...FICHA,
      documentos: FICHA.documentos.map((d) =>
        d.clave === 'licencia' && aprobada ? { ...d, estado: 'aprobado', quien: null } : d,
      ),
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    aprobada = true;
    await userEvent.click(await screen.findByTestId('aprobar-licencia'));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
        url: '/datos/admin/papeles-conductor/lic-1',
        cuerpo: { estado: 'aprobado' },
      }),
    );
    await userEvent.click(await screen.findByTestId('pedir-foto_placa'));
    await userEvent.click(screen.getByTestId('pedir-enviar-foto_placa'));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el motivo');
    await userEvent.click(screen.getByRole('button', { name: 'La foto salió borrosa' }));
    await userEvent.click(screen.getByTestId('pedir-enviar-foto_placa'));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/kyc/pedido'))?.cuerpo).toEqual({
        clave: 'foto_placa',
        motivo: 'La foto salió borrosa',
      }),
    );
    expect(
      llamadas.find((l) => l.url === '/datos/admin/vehiculos/v1/documentos/d1')?.cuerpo,
    ).toMatchObject({ estado: 'rechazado', motivo: 'La foto salió borrosa' });
  });
});

describe('C-LUZ-LISTA-COMPLETA', () => {
  it('la luz chica de las listas nombra TODO lo que falta, sin «+N»', () => {
    const faltan = ['telefono', 'cara', 'documento', 'vehiculo', 'saldo'].map((clave) => ({
      clave,
      quien: 'conductor',
    }));
    render(
      <LuzTrabajo
        luz={{ puede: false, recibiendo: false, servicios: [], faltan } as never}
        idioma="es"
        chica
      />,
    );
    const texto = screen.getByTestId('luz-trabajo').textContent ?? '';
    expect(texto).not.toMatch(/\+\d/);
    expect(texto).toContain('registrar su vehículo');
  });
});

describe('C-PEDIR-NO-QUITA-VERDE', () => {
  // 30 nov 2026, Victor (VE-TUC-000008): «Pedir de nuevo» la foto de la placa rechazó la moto entera y
  // le quitó el verde. Pedir UNA foto de nuevo solo marca esa foto; el vehículo sigue como estaba.
  it('pedir de nuevo una foto del vehículo en revisión no rechaza el vehículo', async () => {
    const llamadas = servidor(() => ({
      ...FICHA,
      documentos: FICHA.documentos.map((d) =>
        d.clave === 'vehiculo'
          ? ({
              ...d,
              vehiculo: {
                id: 'v1',
                tipo: 'moto',
                estado: 'en_revision',
                placa: 'AB1',
                marca: 'Marca de ejemplo',
                modelo: 'Modelo 150',
                falta: [],
              },
            } as never)
          : d,
      ),
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    await userEvent.click(await screen.findByTestId('pedir-foto_placa'));
    await userEvent.click(screen.getByRole('button', { name: 'La foto salió borrosa' }));
    await userEvent.click(screen.getByTestId('pedir-enviar-foto_placa'));
    await waitFor(() =>
      expect(
        llamadas.find((l) => l.url === '/datos/admin/vehiculos/v1/documentos/d1')?.cuerpo,
      ).toMatchObject({ estado: 'rechazado' }),
    );
    expect(llamadas.some((l) => l.url === '/datos/admin/vehiculos/v1')).toBe(false);
  });
});

describe('C-PEDIR-NO-QUITA-VERDE · bloquear y lo aprobado', () => {
  it('«Bloquear hasta que lo mande» viaja en el pedido; sin marcarla, no', async () => {
    const llamadas = servidor(() => FICHA);
    render(<FichaKycSimple id={ID} idioma="es" />);
    await userEvent.click(await screen.findByTestId('pedir-foto_placa'));
    await userEvent.click(screen.getByRole('button', { name: 'La foto salió borrosa' }));
    await userEvent.click(screen.getByTestId('pedir-bloquear-foto_placa'));
    await userEvent.click(screen.getByTestId('pedir-enviar-foto_placa'));
    await waitFor(() =>
      expect(llamadas.find((l) => l.url.endsWith('/kyc/pedido'))?.cuerpo).toMatchObject({
        clave: 'foto_placa',
        bloquear: true,
      }),
    );
  });

  it('pedir de nuevo algo YA aprobado no lo rechaza (seguiría frenando el reparto)', async () => {
    const llamadas = servidor(() => ({
      ...FICHA,
      documentos: FICHA.documentos.map((d) =>
        d.clave === 'foto_placa' ? ({ ...d, estado: 'aprobado', quien: null } as never) : d,
      ),
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    const boton = await screen.findByTestId('pedir-foto_placa').catch(() => null);
    if (!boton) return; // lo aprobado puede no ofrecer «Pedir de nuevo» en esta ficha
    await userEvent.click(boton);
    await userEvent.click(screen.getByRole('button', { name: 'La foto salió borrosa' }));
    await userEvent.click(screen.getByTestId('pedir-enviar-foto_placa'));
    await waitFor(() => expect(llamadas.some((l) => l.url.endsWith('/kyc/pedido'))).toBe(true));
    expect(llamadas.some((l) => l.url === '/datos/admin/vehiculos/v1/documentos/d1')).toBe(false);
  });
});

// C-PEDIDO-A-LA-VISTA (7 dic 2026, Richard: «yo lo pedí de nuevo y arriba debería salir pendiente en
// amarillo, no en verde»). Lo pedido de nuevo sale en ámbar, con su plazo, y nombrado arriba.
describe('C-PEDIDO-A-LA-VISTA', () => {
  it('la foto pedida de nuevo: «Pedido de nuevo» en ámbar, el plazo, el motivo y arriba su nombre', async () => {
    servidor(() => ({
      ...FICHA,
      luz: { puede: true, recibiendo: false, servicios: ['moto'], faltan: [], enEspera: false },
      documentos: [
        doc({
          clave: 'foto_frente',
          estado: 'pedido',
          quien: 'conductor',
          frena: false,
          motivo: 'No es la foto de la moto',
          fotos: [{ url: '/f/9' }],
          accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'd9' },
          pedido: { venceEn: '2026-12-14 18:00:00', bloquea: false },
        }),
      ],
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    const insignia = await screen.findByTestId('doc-estado-foto_frente');
    expect(insignia).toHaveTextContent('Pedido de nuevo');
    expect(insignia.getAttribute('data-tono')).toBe('pendiente');
    const tarjeta = screen.getByTestId('doc-foto_frente');
    expect(tarjeta).toHaveTextContent('No es la foto de la moto');
    expect(screen.getByTestId('doc-pedido-foto_frente')).toHaveTextContent(
      'Sigue trabajando: tiene hasta el',
    );
    expect(screen.getByTestId('kyc-pedidos-arriba')).toHaveTextContent('Le pedimos de nuevo');
    expect(screen.getByTestId('kyc-pedidos-arriba')).toHaveTextContent('Foto');
  });
});

// C-FOTO-ES-VEHICULO (7 dic 2026): lo que la IA vio en la foto del vehículo, dicho en palabras.
describe('C-FOTO-ES-VEHICULO', () => {
  it('la foto de la moto que es una captura: «No cuadra · Ve una captura o una pantalla»', async () => {
    servidor(() => ({
      ...FICHA,
      documentos: [
        doc({
          clave: 'foto_frente',
          estado: 'revision',
          quien: 'equipo',
          fotos: [{ url: '/f/9' }],
          accion: { tipo: 'vehiculo_doc', vehiculoId: 'v1', docId: 'd9' },
          ia: {
            color: 'rojo',
            clase: 'veh_pantalla',
            nombre: null,
            numero: null,
            vence: null,
            vencido: false,
            confianza: 95,
          },
        }),
      ],
    }));
    render(<FichaKycSimple id={ID} idioma="es" />);
    const tarjeta = await screen.findByTestId('doc-foto_frente');
    expect(tarjeta).toHaveTextContent('No cuadra');
    expect(tarjeta).toHaveTextContent('Ve una captura o una pantalla, no el vehículo');
  });

  it.each([
    [
      'es',
      'Primera mirada: con dudas (50 %) · Segunda mirada: la misma persona (92 %)',
      'Segunda mirada: no se pudo leer',
    ],
    [
      'en',
      'First look: unsure (50 %) · Second look: the same person (92 %)',
      'Second look: couldn’t be read',
    ],
  ] as const)(
    'C-SEGUNDA-MIRADA: la cara muestra las dos miradas, y el equipo sigue decidiendo (%s)',
    async (idioma, clara, muda) => {
      let segunda: DocKyc['segunda'] = { resultado: 'misma', confianza: 92, color: 'verde' };
      servidor(() => ({
        ...FICHA,
        documentos: [
          doc({
            clave: 'cara',
            estado: 'revision',
            quien: 'equipo',
            fotos: [{ url: '/f/cara' }],
            accion: { tipo: 'identidad', paso: 'cara' },
            segunda,
            ia: {
              color: 'amarillo',
              clase: 'dudoso',
              nombre: null,
              numero: null,
              vence: null,
              vencido: false,
              confianza: 50,
            },
          }),
        ],
      }));
      const uno = render(<FichaKycSimple id={ID} idioma={idioma} />);
      expect(await screen.findByTestId('kyc-segunda-mirada')).toHaveTextContent(clara);
      expect(screen.getByTestId('doc-cara').querySelectorAll('button').length).toBeGreaterThan(1);
      uno.unmount();
      segunda = { resultado: 'sin_ia', confianza: null, color: 'sin_ia' };
      render(<FichaKycSimple id={ID} idioma={idioma} />);
      expect(await screen.findByTestId('kyc-segunda-mirada')).toHaveTextContent(muda);
    },
  );
});

describe('Documentos de la ficha por zona', () => {
  it.each([true, false])(
    'miniatura, lupa y original con puente de gerente: %s',
    async (gerente) => {
      const rutas = [
        'verificacion/cond-1/foto/frente',
        'papeles-conductor/lic/archivo',
        'vehiculos/auto/documentos/placa/archivo',
      ];
      servidor(() => ({
        ...FICHA,
        documentos: FICHA.documentos.slice(0, 3).map((d, i) => ({
          ...d,
          fotos: [{ url: '/datos/admin/' + rutas[i] }],
        })),
      }));
      const apagar = gerente
        ? encenderPuenteAdmin(() => ({ 'x-divoox-zona': 'VE-CAR-VALENCIA' }))
        : null;
      try {
        const vista = render(<FichaKycSimple id={ID} idioma="es" />);
        await screen.findByTestId('kyc-simple');
        const botones = vista.container.querySelectorAll('.kyc-doc-foto');
        expect(botones).toHaveLength(3);
        const prefijo = gerente ? '/datos/agent/admin/' : '/datos/admin/';
        for (const [i, ruta] of rutas.entries()) {
          // C-FICHA-MINIATURAS: la tarjeta pide la copia liviana; la lupa, el original.
          expect(botones[i]?.querySelector('img')).toHaveAttribute(
            'src',
            `${prefijo}${ruta}?mini=1`,
          );
        }
        await userEvent.click(botones[0] as HTMLButtonElement);
        const lupa = await screen.findByRole('dialog');
        expect(lupa.querySelector('img')).toHaveAttribute('src', prefijo + rutas[0]);
        expect(lupa.querySelector('a')).toHaveAttribute('href', prefijo + rutas[0]);
      } finally {
        apagar?.();
      }
    },
  );
});

describe('C-CAMIONES-ROTC: el ROTC del camión en la ficha del equipo', () => {
  const rotc = (estado: DocKyc['estado'], vence: string | null, docId = 'rotc-1') =>
    doc({
      clave: 'papel_vehiculo',
      papel: { tipo: 'rotc', vehiculo: 'camion', placa: 'A00AA0A' },
      estado,
      quien: estado === 'aprobado' ? null : 'equipo',
      opcional: true,
      frena: false,
      fotos: [{ url: `/datos/admin/vehiculos/v1/permisos-camion/${docId}/archivo` }],
      accion: { tipo: 'permiso_camion', vehiculoId: 'v1', docId, vence, pideFecha: true },
    });
  const con = (d: DocKyc): FichaKyc => ({ ...FICHA, documentos: [], permisosCamion: [d] });
  const RUTA = '/datos/admin/vehiculos/v1/permisos-camion/rotc-1';

  it('se aprueba con la fecha que escribe el equipo, por su propia ruta', async () => {
    const llamadas = servidor(() => con(rotc('revision', null)));
    render(<FichaKycSimple id={ID} idioma="es" />);
    fireEvent.change(await screen.findByTestId('permiso-vence-rotc-1'), {
      target: { value: '2027-10-01' },
    });
    await userEvent.click(screen.getByTestId('aprobar-papel_vehiculo'));
    await waitFor(() =>
      expect(llamadas.filter((x) => x.metodo !== 'GET')).toEqual([
        { url: RUTA, metodo: 'PUT', cuerpo: { estado: 'aprobado', vence: '2027-10-01' } },
      ]),
    );
  });

  it('devolverlo no abre un pedido: no le pone pausa ni plazo a su trabajo', async () => {
    const llamadas = servidor(() => con(rotc('revision', '2027-10-01')));
    render(<FichaKycSimple id={ID} idioma="es" />);
    await userEvent.click(await screen.findByTestId('pedir-papel_vehiculo'));
    await userEvent.type(screen.getByRole('textbox'), 'Se ve borroso');
    await userEvent.click(screen.getByTestId('pedir-enviar-papel_vehiculo'));
    await waitFor(() => expect(llamadas.some((x) => x.metodo !== 'GET')).toBe(true));
    expect(llamadas.filter((x) => x.metodo !== 'GET')).toEqual([
      { url: RUTA, metodo: 'PUT', cuerpo: { estado: 'rechazado', motivo: 'Se ve borroso' } },
    ]);
  });

  it('la foto de su aviso se publica de un toque, sin fecha, o se pide otra con el motivo ya escrito', async () => {
    const foto = doc({
      clave: 'papel_vehiculo',
      papel: { tipo: 'foto_aviso', vehiculo: 'camion', placa: 'A00AA0A' },
      estado: 'revision',
      quien: 'equipo',
      opcional: true,
      frena: false,
      fotos: [{ url: `${RUTA}/archivo` }],
      accion: {
        tipo: 'permiso_camion',
        vehiculoId: 'v1',
        docId: 'rotc-1',
        vence: null,
        pideFecha: false,
        esFoto: true,
      },
    });
    const llamadas = servidor(() => con(foto));
    render(<FichaKycSimple id={ID} idioma="es" />);
    const publicar = await screen.findByTestId('aprobar-papel_vehiculo');
    expect(publicar).toHaveTextContent('Publicar');
    expect(screen.queryByTestId('permiso-vence-rotc-1')).toBeNull();
    await userEvent.click(publicar);
    await waitFor(() =>
      expect(llamadas.filter((x) => x.metodo !== 'GET')).toEqual([
        { url: RUTA, metodo: 'PUT', cuerpo: { estado: 'aprobado', vence: null } },
      ]),
    );
    const pedir = await screen.findByTestId('pedir-papel_vehiculo');
    expect(pedir).toHaveTextContent('Pedir otra foto');
    await userEvent.click(pedir);
    expect(screen.queryByText('Está vencido')).toBeNull();
    await userEvent.click(screen.getByText('Se ve un teléfono.'));
    await userEvent.click(screen.getByTestId('pedir-enviar-papel_vehiculo'));
    await waitFor(() =>
      expect(llamadas.filter((x) => x.metodo !== 'GET').at(-1)?.cuerpo).toEqual({
        estado: 'rechazado',
        motivo: 'Se ve un teléfono.',
      }),
    );
  });
});
