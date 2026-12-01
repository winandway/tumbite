/**
 * C-CELULAR-VERIFICADO (1 dic 2026, orden de Richard) — todos los países. Las columnas que dicen si
 * una persona verificó su celular (por código) y su correo (por su enlace), para MOSTRARLO en el panel
 * (chulito verde o «Sin verificar»). Solo se muestra: no frena nada (C-CORREO-NO-FRENA). Vive aparte
 * para que las rutas de pedir, viajar y verificarse no lean el correo confirmado en su código.
 *
 * Se agrega a la MISMA consulta que trae el teléfono (nunca una lectura por fila).
 */
export function marcasVerificadoSql(alias: string, telefono = 'telefono_ok', correo = 'correo_ok') {
  if (!/^[a-z_]{1,20}$/.test(alias)) throw new Error('alias inválido');
  return `${alias}.telefono_verificado_en IS NOT NULL AS ${telefono}, ${alias}.correo_confirmado_en IS NOT NULL AS ${correo}`;
}

/** La fila sin las dos columnas crudas de verificación (van como booleanos aparte). */
export function sinMarcasCrudas(u: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(u).filter(([k]) => k !== 'telefono_ok' && k !== 'correo_ok'),
  );
}
