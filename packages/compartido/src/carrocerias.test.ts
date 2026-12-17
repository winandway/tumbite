import { describe, expect, it } from 'vitest';
import {
  CARROCERIAS,
  CARROCERIAS_CARGA,
  carroceriaRecibePasajeros,
  plazasMinimasPasajeros,
  carroceriaRecibeXl,
  carroceriaSugerida,
  esCarroceria,
  plazasDelModelo,
  etiquetaCarroceria,
  plazasPorDefecto,
} from './carrocerias';
import * as indice from './index';

/** C-CAMIONETA (6 dic 2026, todos los países): la carrocería de un vehículo de cuatro ruedas. */
describe('Carrocerías (C-CAMIONETA)', () => {
  it('la lista fija, en su orden, sale del índice de compartido', () => {
    expect(CARROCERIAS).toEqual([
      'auto',
      'camioneta',
      'van',
      'pickup',
      'pickup_doble',
      'camion_350',
      'camion_cerrado',
      'camion_refrigerado',
      'camion_mudanza',
      'ambulancia',
    ]);
    expect(indice.CARROCERIAS).toBe(CARROCERIAS);
    expect(indice.etiquetaCarroceria).toBe(etiquetaCarroceria);
  });

  it('cada carrocería tiene su nombre en español y en inglés', () => {
    expect(etiquetaCarroceria('camioneta', 'es')).toBe('Camioneta de pasajeros');
    expect(etiquetaCarroceria('camioneta', 'en')).toBe('SUV');
    expect(etiquetaCarroceria('camion_350', 'en')).toBe('Stake-bed truck (350)');
    expect(etiquetaCarroceria('camion_cerrado', 'en')).toBe('Box truck');
    expect(etiquetaCarroceria('camion_mudanza', 'en')).toBe('Moving truck');
    expect(etiquetaCarroceria('pickup', 'en')).toBe('Single-cab pickup');
    for (const c of CARROCERIAS) {
      expect(etiquetaCarroceria(c, 'es').length).toBeGreaterThan(2);
      expect(etiquetaCarroceria(c, 'en').length).toBeGreaterThan(2);
    }
    // Un valor desconocido (dato viejo) se nombra como auto, nunca vacío.
    expect(etiquetaCarroceria('otra cosa', 'es')).toBe('Auto');
  });

  it('auto, camioneta, van y pick-up doble cabina llevan pasajeros; la carga solo se registra', () => {
    expect(CARROCERIAS.filter(carroceriaRecibePasajeros)).toEqual([
      'auto',
      'camioneta',
      'van',
      'pickup_doble',
    ]);
    expect(CARROCERIAS_CARGA).toEqual([
      'pickup',
      'camion_350',
      'camion_cerrado',
      'camion_refrigerado',
      'camion_mudanza',
    ]);
    expect(carroceriaRecibePasajeros(null)).toBe(true); // vehículos de antes (sin carrocería) = auto
  });

  it('un viaje grande (XL) va a un vehículo de pasajeros con 6 plazas o más', () => {
    expect(carroceriaRecibeXl('camioneta', 6)).toBe(true);
    expect(carroceriaRecibeXl('van', 8)).toBe(true);
    expect(carroceriaRecibeXl('auto', 6)).toBe(true); // como hoy: el carro de 6 plazas sigue
    expect(carroceriaRecibeXl('camioneta', 5)).toBe(false);
    expect(carroceriaRecibeXl('pickup', 6)).toBe(false);
    expect(carroceriaRecibeXl('camion_mudanza', 8)).toBe(false);
  });

  it('las plazas son para pasajeros (sin el conductor): la camioneta nace con 6; la van, con 8', () => {
    expect(plazasPorDefecto('camioneta')).toBe(6);
    expect(plazasPorDefecto('van')).toBe(8);
    expect(plazasPorDefecto('auto')).toBe(4);
  });

  it('reconoce las camionetas, pick-ups y vans por marca y modelo', () => {
    expect(carroceriaSugerida('Ford', 'Explorer Límited')).toBe('camioneta');
    expect(carroceriaSugerida('Toyota', '4Runner')).toBe('camioneta');
    expect(carroceriaSugerida('toyota', 'fortuner sr')).toBe('camioneta');
    expect(carroceriaSugerida('Jeep', 'Grand Cherokee Laredo')).toBe('camioneta');
    expect(carroceriaSugerida('Chevrolet', 'Tahoe')).toBe('camioneta');
    expect(carroceriaSugerida('Mitsubishi', 'Montero Sport')).toBe('camioneta');
    expect(carroceriaSugerida('Daihatsu', 'Terios')).toBe('camioneta');
    expect(carroceriaSugerida('Kia', 'Sportage')).toBe('camioneta');
    expect(carroceriaSugerida('Hyundai', 'Tucson')).toBe('camioneta');
    expect(carroceriaSugerida('Toyota', 'RAV4')).toBe('camioneta');
    expect(carroceriaSugerida('Honda', 'CR-V')).toBe('camioneta');
    expect(carroceriaSugerida('Chevrolet', 'Captiva')).toBe('camioneta');
    expect(carroceriaSugerida('Chevrolet', 'TrailBlazer')).toBe('camioneta');
    expect(carroceriaSugerida('Toyota', 'Hilux')).toBe('pickup');
    expect(carroceriaSugerida('Ford', 'Ranger')).toBe('pickup');
    expect(carroceriaSugerida('Ford', 'F-150')).toBe('pickup');
    expect(carroceriaSugerida('Ford', 'F150')).toBe('pickup');
    expect(carroceriaSugerida('Toyota', 'Hiace')).toBe('van');
    expect(carroceriaSugerida('Chevrolet', 'Van Express')).toBe('van');
    // Lo que no se reconoce no se cambia.
    expect(carroceriaSugerida('Toyota', 'Corolla')).toBeNull();
    expect(carroceriaSugerida('Chevrolet', 'Aveo')).toBeNull();
    expect(carroceriaSugerida('', '')).toBeNull();
    // «Vantage» o «Caravan» no son una van por contener «van» dentro de otra palabra… salvo Caravan.
    expect(carroceriaSugerida('Aston Martin', 'Vantage')).toBeNull();
    expect(carroceriaSugerida('Dodge', 'Grand Caravan')).toBe('van');
  });

  it('esCarroceria solo acepta los valores de la lista', () => {
    expect(esCarroceria('van')).toBe(true);
    expect(esCarroceria('camion')).toBe(false);
    expect(esCarroceria(undefined)).toBe(false);
  });

  it('las plazas de fábrica solo de los modelos de tres filas', () => {
    // Una Explorer de 7 asientos: 6 plazas para pasajeros (recibe la Camioneta XL).
    expect(plazasDelModelo('Ford', 'Explorer Límited')).toBe(6);
    expect(plazasDelModelo('Chevrolet', 'Suburban')).toBe(7);
    expect(plazasDelModelo('Kia', 'Sportage')).toBeNull();
    expect(plazasDelModelo('Toyota', 'RAV4')).toBeNull();
  });

  // Decisión de Gerencia con Richard (6 dic 2026): la pick-up doble cabina (4 puertas, 4 asientos o
  // más contando al conductor) lleva pasajeros según sus plazas, además de carga; la de cabina
  // sencilla solo carga.
  it('la pick-up doble cabina lleva pasajeros con 3 plazas o más; la de cabina sencilla solo carga', () => {
    expect(etiquetaCarroceria('pickup_doble', 'es')).toBe('Pick-up doble cabina');
    expect(etiquetaCarroceria('pickup_doble', 'en')).toBe('Crew-cab pickup');
    expect(etiquetaCarroceria('pickup', 'es')).toBe('Pick-up cabina sencilla');
    expect(carroceriaRecibePasajeros('pickup_doble')).toBe(true);
    expect(carroceriaRecibePasajeros('pickup')).toBe(false);
    expect(plazasPorDefecto('pickup_doble')).toBe(4);
    expect(plazasMinimasPasajeros('pickup_doble')).toBe(3);
    expect(plazasMinimasPasajeros('auto')).toBe(1);
    expect(carroceriaRecibeXl('pickup_doble', 4)).toBe(false);
  });
});
