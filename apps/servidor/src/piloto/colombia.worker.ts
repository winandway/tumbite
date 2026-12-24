import { santaMarta } from '../../../../packages/compartido/src/pilotoSantaMarta';
import { colombiaEnsayo } from './servidores';

type Entorno = Parameters<typeof colombiaEnsayo>[1];

// Solo lectura. La salud no crea visitas ni activa la cobertura del piloto.
async function coberturaDisponible({ CATALOGO, MAGDALENA }: Entorno) {
  if (!CATALOGO || !MAGDALENA || CATALOGO === MAGDALENA) return false;
  const ciudad = await CATALOGO.prepare(
    `SELECT c.zona FROM piloto_ciudades c JOIN piloto_regiones r ON r.codigo=c.region
 WHERE c.divipola='47001' AND c.nombre='Santa Marta' AND c.estado='borrador'
 AND r.codigo='47' AND r.tipo='departamento' AND r.nombre='Magdalena'
 AND r.base_pruebas='divoox-co-magdalena-pruebas'
 AND (SELECT count(*) FROM piloto_regiones)=33
 AND NOT EXISTS (SELECT id,vence FROM piloto_consultas WHERE 0)`,
  ).first<{ zona: string }>();
  if (ciudad?.zona !== santaMarta.id) return false;
  const area = await MAGDALENA.prepare(
    "SELECT poligono FROM piloto_cobertura WHERE zona=? AND ciudad='Santa Marta' AND moneda='COP' AND horario='America/Bogota' AND estado='borrador'",
  )
    .bind(ciudad.zona)
    .first<{ poligono: string }>();
  return (
    !!area && JSON.stringify(JSON.parse(area.poligono)) === JSON.stringify(santaMarta.poligono)
  );
}

export default {
  async fetch(r: Request, e: Entorno) {
    const resultado = await colombiaEnsayo(r, e);
    if (r.method !== 'GET' || resultado.status !== 204) return resultado;
    try {
      if (await coberturaDisponible(e)) return resultado;
    } catch {
      console.error('Colombia de ensayo: no se pudo comprobar el catálogo o la cobertura');
    }
    return new Response(null, { status: 503, headers: resultado.headers });
  },
};
