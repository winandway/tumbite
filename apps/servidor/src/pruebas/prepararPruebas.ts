import { beforeEach } from 'vitest';
import { usarConsultaDns } from '../dominioCorreo';

/**
 * C-CORREO-ERRATA: en las pruebas del servidor el DNS se simula. Todo dominio «recibe correo»,
 * salvo que una prueba ponga su propia consulta (`usarConsultaDns`). Así ninguna prueba sale a
 * internet ni depende de que un dominio de ejemplo tenga buzón.
 */
beforeEach(() => {
  usarConsultaDns(async () => ({ estado: 0, datos: ['10 mx.prueba.invalid.'] }));
});
