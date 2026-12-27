// Sin importar nada, a propósito: otras consultas se arman con esto al cargar el módulo, y en una
// importación circular llegaba vacío.

/**
 * C-EMERGENCIA-SIN-FRENO: quién va en el viaje (alias `e`, `u`, `v`, `o`). En un viaje para OTRA persona
 * quien puede estar en peligro es ella: su nombre y su teléfono (o ninguno), y quien lo pidió, aparte y dicho
 * así. Sin el teléfono del dueño en el nombre, que también sale por WhatsApp.
 */
export const PARA_OTRA = "e.rol = 'pasajero' AND v.pasajero_nombre IS NOT NULL";
export const SQL_QUIEN_VA = `CASE WHEN ${PARA_OTRA}
         THEN v.pasajero_nombre || ' (viaje para otra persona, pedido por ' || u.nombre || ')' ELSE u.nombre END AS nombre,
       CASE WHEN ${PARA_OTRA} THEN v.pasajero_telefono ELSE u.telefono END AS telefono,
       'Viaje ' || o.id || CASE WHEN ${PARA_OTRA}
         THEN '. Lo pidió ' || u.nombre || ', tel. ' || COALESCE(u.telefono, 'sin teléfono') ELSE '' END AS referencia`;
