/**
 * C-CONTADOR-EXACTO (17 dic 2026, orden de Richard): el contador de «Sin enviar» de Verificaciones va
 * exacto. Este es solo su COTA DE SEGURIDAD: la consulta corta al juntar tantas cuentas para no recorrer
 * nunca una tabla entera si algún día hay millones; al llegar a ella el panel dice «20.000+». Medido en
 * producción el 17 dic: 1.375 cuentas de conductores y comercios, 804 sin enviar, unas 3.000 filas leídas
 * por carga (el índice de rol y la llave de la verificación). Si el conteo se acerca a la cota, el paso
 * que sigue es guardarlo en caché unos minutos o mantenerlo con una cola propia.
 */
export const TOPE_CONTADOR_SIN_ENVIAR = 20_000;
