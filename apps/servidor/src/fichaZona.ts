import { estadoDelConductor } from './rutas/servicios';
import { zonaRealSql } from './cuentaPais';
import { fichaKyc } from './kycSimple';
import { pedidosAbiertos } from './pedidosReemplazo';
import { estadoRetiroPagoMovil } from './retirosPagoMovil';
import type { Env } from './env';
import { ErrorDatos } from './validar';

// C-FICHA-ZONA. El filtro de ciudad precede a la paginación. No se devuelven los identificadores privados.
const desde = `FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id=u.id
WHERE u.rol='repartidor' AND NOT (u.activo=0 AND u.nombre='Cuenta borrada') AND ${zonaRealSql()}=?1`;
type Persona = { id: string; nombre: string; codigo: string | null; placa: string | null };
const campos = `SELECT u.id,u.nombre,r.codigo,(SELECT placa FROM vehiculos WHERE conductor_id=u.id AND id=r.vehiculo_activo_id) placa `;
function normalizar(campo: string) {
  return [...'áéíóúüñÁÉÍÓÚÜÑ'].reduce(
    (s, c, i) => `replace(${s},'${c}','${'aeiouunaeiouun'.charAt(i)}')`,
    `lower(${campo})`,
  );
}
export async function buscarZona(db: D1Database, zona: string, texto: string, desdeFila: number) {
  const limpio = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const numero = limpio.replace(/[. +()-]/g, '');
  const telefono = /^\d{7,15}$/.test(numero) ? numero.replace(/^0/, '') : '';
  const doc = /^[vejgp]?\d{6,12}$/.test(numero) ? numero.replace(/^[vejgp]/, '') : '';
  if (!numero) return { personas: [], mas: false };
  const { results } = await db
    .prepare(
      campos +
        desde +
        ` AND (
instr(${normalizar('u.nombre')},?2)>0 OR lower(r.codigo)=?2 OR lower(u.team_code)=?2 OR
EXISTS(SELECT 1 FROM vehiculos v WHERE v.conductor_id=u.id AND v.estado NOT IN ('retirado','suspendido') AND instr(replace(replace(lower(v.placa),'-',''),' ',''),?3)>0)
OR (?4<>'' AND substr(COALESCE(u.telefono_canonico,replace(replace(replace(replace(replace(u.telefono,'-',''),' ',''),'(',''),')',''),'+','')),-length(?4))=?4)
OR (?5<>'' AND EXISTS(SELECT 1 FROM datos_documento d WHERE d.usuario_id=u.id AND
ltrim(replace(replace(replace(upper(d.numero),'-',''),'.',''),' ',''),'VEJGP')=?5))
) ORDER BY u.nombre,u.id LIMIT 21 OFFSET ?6`,
    )
    .bind(zona, limpio, numero, telefono, doc, desdeFila)
    .all<Persona>();
  return { personas: results.slice(0, 20), mas: results.length > 20 };
}
export async function personaZona(db: D1Database, zona: string, id: string) {
  const persona = await db
    .prepare(campos + desde + ' AND u.id=?2')
    .bind(zona, id)
    .first<Persona>();
  if (!persona) throw new ErrorDatos('No encontramos al conductor en tu zona.', undefined, 404);
  return persona;
}
async function pagoZona(db: D1Database, id: string) {
  const r = await estadoRetiroPagoMovil(db, id);
  return {
    estado: !r.conGerente
      ? 'banco'
      : r.pendiente
        ? 'pendiente'
        : !r.disponible
          ? 'sinGerente'
          : r.ganancias < r.minimo
            ? 'minimo'
            : 'solicitar',
    metodo: Boolean(r.guardado),
    minimo: r.minimo,
    moneda: r.moneda,
  };
}
export async function casoZona(
  db: D1Database,
  env: Env,
  persona: Persona,
  p: Record<string, boolean>,
  ingles = false,
) {
  const id = persona.id;
  const [f, pedidos, pago] = await Promise.all([
    fichaKyc(db, id, env),
    pedidosAbiertos(db, id),
    p['ficha.pago'] ? pagoZona(db, id) : undefined,
  ]);
  const servicios = f.luz.faltan.some((falta) => falta.clave === 'requisitos' && !falta.reemplazo)
    ? (await estadoDelConductor(db, id, ingles, Number.MAX_SAFE_INTEGER)).servicios
        .filter(
          (s) =>
            s.estadoServicio === 'disponible' &&
            !s.puedeActivar &&
            (s.habilitacion === 'aprobada' ||
              s.habilitacion === 'pendiente' ||
              s.vehiculoCompatible),
        )
        .map((s) => ({ nombre: s.nombre, motivo: s.motivo, requisitos: s.requisitosFaltantes }))
    : [];
  return {
    servicios,
    persona,
    pago,
    pedidos,
    luz: f.luz,
    corregir: p['ficha.corregir'],
    documentos: f.documentos.map((d) => ({
      clave: d.clave,
      estado: d.estado,
      opcional: d.opcional,
      quien: d.quien,
      frena: d.frena,
      tipo: d.papel?.tipo ?? d.tipoLicencia,
      fotos:
        p['ficha.originales'] || p['kyc.revisar']
          ? d.fotos
              .map((foto) => foto.url.replace(/^\/datos\/admin\//, '/datos/agent/admin/'))
              .filter((url) => url.startsWith('/datos/agent/admin/'))
          : [],
    })),
  };
}
