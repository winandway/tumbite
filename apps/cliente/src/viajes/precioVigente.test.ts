import { describe, expect, it } from 'vitest';
import { claveDePrecio, precioVigente } from './precioVigente';

const base = { ruta: '1,2>3,4', paradas: '', categoria: 'estandar', carga: null };

describe('C-CARGA-PRECIO-VIGENTE · un precio viejo no se queda en pantalla', () => {
  it('cambiar los ayudantes o el vehículo mientras llega el precio lo invalida', () => {
    const con1 = claveDePrecio({ ...base, carga: { vehiculo: 'camion_350', ayudantes: 1 } });
    const con2 = claveDePrecio({ ...base, carga: { vehiculo: 'camion_350', ayudantes: 2 } });
    const van = claveDePrecio({ ...base, carga: { vehiculo: 'van', ayudantes: 1 } });
    expect(precioVigente(con1, con2)).toBe(false);
    expect(precioVigente(con1, van)).toBe(false);
    expect(precioVigente(con2, con2)).toBe(true);
  });
  it('también la ruta, las paradas y la categoría', () => {
    const k = claveDePrecio(base);
    expect(precioVigente(k, claveDePrecio({ ...base, ruta: '1,2>5,6' }))).toBe(false);
    expect(precioVigente(k, claveDePrecio({ ...base, paradas: 'x' }))).toBe(false);
    expect(precioVigente(k, claveDePrecio({ ...base, categoria: 'xl' }))).toBe(false);
  });
  it('la clave de un viaje sin Carga no cambia de forma', () => {
    expect(claveDePrecio(base)).toBe('1,2>3,4||estandar');
  });
});
