import { it, expect } from 'vitest';
import { leerPasoSinSenal } from './viajeSinSenal';

it.each([-61, -60, -59, 59, 60, 61])(
  'una lectura a %i segundos del gesto respeta la ventana de pasajeros aunque se reenvíe después',
  (segundos) => {
    const hechoEn = Date.now() - 360000;
    const cuerpo = {
      sinSenal: {
        hechoEn,
        enviadoEn: hechoEn + 360000,
        lectura: { lat: 0, lng: 1, tomadaEn: hechoEn + segundos * 1000, precisionM: 10 },
      },
    };
    expect(leerPasoSinSenal(cuerpo, 60, 60)?.calidad).toBe(
      Math.abs(segundos) > 60 ? 'lectura_vieja' : 'ok',
    );
    expect(leerPasoSinSenal(cuerpo)?.calidad).toBe('ok');
  },
);
