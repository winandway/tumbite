import { expect, it } from 'vitest';
import {
  estadoOficialDeZona,
  territorioDeRegion,
  planEstadosOficiales,
} from '../../../packages/compartido/src/pais/territoriosVE';
// Corte histórico agregado del 19 de diciembre, 06:19 Detroit. Sin usuarios.
const zonas = [
  { id: 'VE-BOL-GUAYANA', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-CAR-VALENCIA', region: 'CAR', activa: true, estado: 'Carabobo' },
  { id: 'VE-MER-ELVIGIA', region: 'MER', activa: true, estado: 'Mérida' },
  { id: 'VE-MER-TUCANI', region: 'MER', activa: true, estado: 'Mérida' },
  { id: 'VE-GUACARA', region: 'G', activa: true, estado: 'Carabobo' },
  { id: 'VE-CAJASECA', region: 'V', activa: true, estado: 'Zulia' },
  { id: 'VE-BOL-CIUDADBOLIVAR', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-UPATA', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-ARA-MARACAY', region: 'ARA', activa: true, estado: 'Aragua' },
  { id: 'VE-MARIARA', region: 'G', activa: true, estado: 'Carabobo' },
  { id: 'VE-NUEVABOLIVIA', region: 'L', activa: true, estado: 'Mérida' },
  { id: 'VE-MERIDA', region: 'L', activa: true, estado: 'Mérida' },
  { id: 'VE-CARACAS', region: 'A', activa: true, estado: 'Distrito Capital' },
  { id: 'VE-BEJUMA', region: 'G', activa: true, estado: 'Carabobo' },
  { id: 'VE-AGUABLANCA', region: 'L', activa: true, estado: 'Mérida' },
  { id: 'VE-BARQUISIMETO', region: 'K', activa: true, estado: 'Lara' },
  { id: 'VE-BOL-GUASIPATI', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-CAICARA', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-CIUDADPIAR', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-ELCALLAO', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-ELPALMAR', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-SANTAELENA', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-TUMEREMO', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-BOL-MARIPA', region: null, activa: true, estado: 'Bolívar' },
  { id: 'VE-SANCARLOSDELZULIA', region: 'V', activa: true, estado: 'Zulia' },
  { id: 'VE-MIRANDA', region: 'G', activa: true, estado: 'Carabobo' },
  { id: 'VE-ACARIGUA', region: 'P', activa: true, estado: 'Portuguesa' },
  { id: 'VE-GUACHIZON', region: 'L', activa: true, estado: 'Mérida' },
  { id: 'VE-CORO', region: 'I', activa: true, estado: 'Falcón' },
  { id: 'VE-TACARIGUA', region: 'G', activa: true, estado: 'Carabobo' },
  { id: 'VE-OCUMAREDELTUY', region: 'M', activa: true, estado: 'Miranda' },
  { id: 'VE-SANFELIPE', region: 'U', activa: true, estado: 'Yaracuy' },
  { id: 'VE-UMUQUENA', region: 'S', activa: true, estado: 'Táchira' },
  { id: 'VE-YARITAGUA', region: 'U', activa: true, estado: 'Yaracuy' },
  { id: 'VE-SANCARLOS', region: 'H', activa: true, estado: 'Cojedes' },
];
it.each(zonas)('el catálogo del servidor resuelve $id', (z) => {
  const oficial = estadoOficialDeZona(z);
  expect(territorioDeRegion(oficial?.iso)?.nombre).toBe(z.estado);
});
it('35 activas, once sin región, todas asignables', () => {
  expect(zonas.length).toBe(35);
  expect(zonas.filter((z) => !z.region)).toHaveLength(11);
  expect(planEstadosOficiales(zonas).sinResolver).toHaveLength(0);
});
