import { interpretarBusqueda, enmascararCorreo, enmascararTelefono } from '@tumbite/compartido';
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
export async function buscarZona(
  db: D1Database,
  zona: string,
  texto: string,
  desdeFila: number,
  cuentas = false,
) {
  const pista = interpretarBusqueda(texto);
  const limpio = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const numero = limpio.replace(/[. +()-]/g, '');
  const telefono = (pista.telefono ?? '').replace(/^0(?=\d{7,})/, '');
  const doc = /^[vejgp]?\d{6,12}$/.test(numero) ? numero.replace(/^[vejgp]/, '') : '';
  if (!numero) return { personas: [], mas: false };
  const alcance = cuentas
    ? `FROM usuarios u LEFT JOIN repartidores r ON u.rol='repartidor' AND r.usuario_id=u.id
 LEFT JOIN restaurantes t ON u.rol='restaurante' AND t.dueno_id=u.id
 WHERE NOT (u.activo=0 AND u.nombre='Cuenta borrada') AND
 CASE u.rol WHEN 'cliente' THEN u.zona_id WHEN 'restaurante' THEN t.zona_id WHEN 'repartidor' THEN ${zonaRealSql()} END=?1`
    : desde;
  const nombre = cuentas ? 'coalesce(t.nombre,u.nombre)' : 'u.nombre';
  const { results } = await db
    .prepare(
      `SELECT u.id,${nombre} nombre,u.rol,u.telefono,u.correo,r.codigo,
 (SELECT placa FROM vehiculos WHERE conductor_id=u.id AND id=r.vehiculo_activo_id) placa
 ${alcance} AND (
 instr(${normalizar(nombre)},?2)>0 OR lower(u.team_code)=?2 OR
 (u.rol='repartidor' AND (instr(lower(r.codigo),?3)=1 OR
 EXISTS(SELECT 1 FROM vehiculos v WHERE v.conductor_id=u.id AND v.estado NOT IN ('retirado','suspendido') AND instr(replace(replace(lower(v.placa),'-',''),' ',''),?3)>0)
 OR (?5<>'' AND EXISTS(SELECT 1 FROM datos_documento d WHERE d.usuario_id=u.id AND
 ltrim(replace(replace(replace(upper(d.numero),'-',''),'.',''),' ',''),'VEJGP')=?5))))
 OR (?4<>'' AND substr(replace(replace(replace(replace(replace(replace(coalesce(nullif(u.telefono_canonico,''),u.telefono),'-',''),' ',''),'(',''),')',''),'+',''),'.',''),-length(?4))=?4)
 OR (?6<>'' AND instr(lower(u.correo),?6)=1) OR u.id=?7
 ) ORDER BY (u.id=?7 OR lower(u.correo)=?6 OR lower(r.codigo)=?3) DESC,nombre,u.id LIMIT 21 OFFSET ?8`,
    )
    .bind(
      zona,
      limpio,
      pista.placa?.toLowerCase() || numero,
      telefono,
      doc,
      pista.correo ?? pista.inicioCorreo ?? '',
      pista.id ?? texto,
      desdeFila,
    )
    .all<Persona & { rol: string; telefono: string | null; correo: string }>();
  return {
    personas: results.slice(0, 20).map(({ telefono, correo, rol, ...persona }) =>
      cuentas
        ? {
            ...persona,
            rol,
            contacto: [enmascararTelefono(telefono), enmascararCorreo(correo)]
              .filter(Boolean)
              .join(' · '),
          }
        : persona,
    ),
    mas: results.length > 20,
  };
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
