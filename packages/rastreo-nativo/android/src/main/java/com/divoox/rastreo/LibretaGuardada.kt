package com.divoox.rastreo

import org.json.JSONObject

/**
 * C-BITACORA-CORTES: lo que la bitácora deja en el disco y de quién es. En un teléfono que usan dos
 * conductores, lo de uno nunca se lee ni sale con la sesión del siguiente. Sin nada de Android.
 */
internal data class LibretaGuardada(val dueno: String?, val datos: String?) {
  /** Solo su dueño la lee. Sin dueño escrito, nadie. */
  fun para(quien: String): String? = datos?.takeIf { dueno != null && dueno == quien }

  /**
   * Lo que queda al parar. Un cambio de motor de la misma sesión conserva los cortes por mandar. Al
   * desconectarse o cerrar sesión se van, y queda solo la suma de batería en espera (C-MODO-DESPIERTO):
   * sin ella, el grupo que menos se corta no dejaría rastro. Sigue con SU dueño. null = no queda nada.
   */
  fun alCerrar(motivo: String): LibretaGuardada? {
    if (dueno == null || datos == null) return null
    val antes = JSONObject(datos)
    val queda = JSONObject()
    if (IdentidadCola.conservar(motivo)) queda.put("cortes", antes.optJSONArray("cortes"))
    queda.put("espera", antes.optJSONObject("espera"))
    return if (queda.length() > 0) LibretaGuardada(dueno, queda.toString()) else null
  }
}
