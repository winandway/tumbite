import {
  contextoSantaMarta,
  santaMarta,
} from '../../../../packages/compartido/src/pilotoSantaMarta';
import type { visitasPiloto } from './pasaporte';

// El servidor fija las dos bases de ensayo. Ningún identificador del cliente selecciona una conexión.
export function pilotoColombia(
  nacional: D1Database,
  magdalena: D1Database | undefined,
  visitas: ReturnType<typeof visitasPiloto>,
) {
  return async (token: string, divipola: string, lat: number, lng: number) => {
    const visita = await visitas.consultar(token);
    if (
      visita.paisServicio !== 'CO' ||
      !magdalena ||
      nacional === magdalena ||
      divipola !== santaMarta.divipola
    )
      throw new Error('Destino sin configurar');
    const sitio = await nacional
      .prepare(
        `SELECT c.nombre ciudad, c.zona, r.codigo, r.nombre FROM piloto_ciudades c
 JOIN piloto_regiones r ON c.region=r.codigo WHERE c.divipola=? AND c.estado='borrador'
 AND r.codigo='47' AND r.tipo='departamento' AND r.base_pruebas='divoox-co-magdalena-pruebas'`,
      )
      .bind(divipola)
      .first<{ ciudad: string; zona: string; codigo: string; nombre: string }>();
    if (
      !sitio ||
      sitio.ciudad !== santaMarta.nombre ||
      sitio.zona !== santaMarta.id ||
      sitio.nombre !== santaMarta.departamento
    )
      throw new Error('Catálogo incompatible');
    const area = await magdalena
      .prepare(
        "SELECT poligono FROM piloto_cobertura WHERE zona=? AND ciudad=? AND estado='borrador' AND moneda='COP' AND horario='America/Bogota'",
      )
      .bind(sitio.zona, santaMarta.nombre)
      .first<{ poligono: string }>();
    if (!area || JSON.stringify(JSON.parse(area.poligono)) !== JSON.stringify(santaMarta.poligono))
      throw new Error('Área sin validar');
    const vigente = await visitas.consultar(token);
    if (vigente.globalId !== visita.globalId || vigente.paisServicio !== 'CO')
      throw new Error('Visita inválida');
    return { ...contextoSantaMarta(lat, lng), departamento: sitio.nombre, divipola };
  };
}

// El país de servicio se elige antes de consultar cobertura y no modifica la
// residencia. La configuración es del servidor de ensayo. No hay ruta pública.
export function selectorColombia(consultar: ReturnType<typeof pilotoColombia>, habilitado = false) {
  return async (
    token: string,
    seleccion: { pais: string; departamento: string; ciudad: string; lat: number; lng: number },
  ) => {
    if (
      !habilitado ||
      seleccion.pais !== 'CO' ||
      seleccion.departamento !== '47' ||
      seleccion.ciudad !== santaMarta.divipola
    )
      throw new Error('Destino sin configurar');
    return consultar(token, seleccion.ciudad, seleccion.lat, seleccion.lng);
  };
}
