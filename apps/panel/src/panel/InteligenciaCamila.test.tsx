import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { InteligenciaCamila, type MotorCamila } from './InteligenciaCamila';
it('distingue los avances de las confirmaciones en los dos idiomas', () => {
  const m: MotorCamila = {
    modo: 'activo',
    fecha: '',
    vueltas: 1,
    procesando: 0,
    datos: {
      mensajes: 6,
      humanas: 0,
      usos: 0,
      activas: 1,
      confirmadas: 0,
      fallidas: 0,
      canales: [],
      incidentes: [],
      temas: [
        {
          tema: 'inicio_conductor',
          ruta: 'drivers/get-started',
          personas: 3,
          avances: 3,
          exitos: 0,
          fallos: 0,
          apta: true,
        },
        {
          tema: 'avisos',
          ruta: 'drivers/driver-notifications',
          personas: 4,
          avances: 4,
          exitos: 0,
          fallos: 0,
          apta: true,
        },
        {
          tema: 'conectar',
          ruta: 'drivers/online-for-several-services',
          personas: 5,
          avances: 5,
          exitos: 0,
          fallos: 0,
          apta: true,
        },
      ],
    },
    conteos: {
      tickets: { abiertos: 0, vencidos: 0, libres: 0 },
      casos: { abiertos: 0, vencidos: 0 },
      grupos: {},
    },
  };
  const vista = (en: boolean) => <InteligenciaCamila m={m} en={en} recargar={() => undefined} />;
  const { container, rerender } = render(vista(false));
  expect(container.textContent).toContain('3 primeras cargas de licencia');
  expect(container.textContent).toContain('0 confirmaciones');
  expect(container.textContent).toContain('4 primeros registros de dispositivo');
  expect(container.textContent).toContain('5 primeras ofertas generadas');
  rerender(vista(true));
  expect(container.textContent).toContain('3 first license uploads');
  expect(container.textContent).toContain('0 confirmations');
});
