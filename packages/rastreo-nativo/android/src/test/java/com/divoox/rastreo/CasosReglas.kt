package com.divoox.rastreo

import org.json.JSONArray
import org.json.JSONObject

/**
 * C-RASTREO-NATIVO: corre `casos/reglas.json` contra `Reglas.kt`. La misma lista corre contra TypeScript
 * en `packages/compartido/src/rastreoNativoCasos.test.ts`. No depende de Android ni de JUnit: la usan la
 * prueba de Gradle (`ReglasCasosTest`) y el guion `scripts/rastreo-nativo/casos-kotlin.sh`.
 */
object CasosReglas {
  /** Los grupos de la lista. Uno nuevo en el JSON que no esté aquí es un fallo. */
  val GRUPOS = listOf("tocaMandar", "seAdmite", "corte", "recorteCola", "reintento", "respuesta", "vida", "edad", "esperaFuente", "cadaCuanto", "guardadoSupuesto", "proximoQuieto", "puedeArrancar", "latidoSirve", "desconectoElServidor", "paraAlElegir", "publicaAviso", "tocaRescate", "tocaReponerFuente", "tocaContacto", "tocaAvisarRed")

  private fun JSONObject.largoONulo(k: String): Long? = if (isNull(k)) null else getLong(k)
  private fun JSONObject.textoONulo(k: String): String? = if (isNull(k)) null else getString(k)
  private fun JSONArray.objetos() = (0 until length()).map { getJSONObject(it) }

  /** Devuelve los casos que no dieron lo esperado (vacío = todo igual) y cuántos corrió. */
  fun correr(texto: String): Pair<List<String>, Int> {
    val doc = JSONObject(texto)
    val fallos = mutableListOf<String>()
    var corridos = 0
    fun comparar(grupo: String, caso: JSONObject, dio: Any?, espera: Any?) {
      corridos += 1
      if (dio != espera) fallos.add("$grupo · ${caso.getString("nombre")}: dio $dio, se esperaba $espera")
    }
    for (grupo in doc.keys()) {
      if (grupo != "_" && grupo != "version" && grupo !in GRUPOS) fallos.add("grupo sin correr: $grupo")
    }
    for (c in doc.getJSONArray("tocaMandar").objetos()) {
      val u = c.optJSONObject("ultimo")
      val l = c.getJSONObject("lectura")
      val dio = Reglas.tocaMandar(
        Modo.de(c.getString("modo")),
        u?.getDouble("lat") ?: 0.0,
        u?.getDouble("lng") ?: 0.0,
        u?.getLong("en"),
        l.getDouble("lat"),
        l.getDouble("lng"),
        c.getLong("ahora"),
      )
      comparar("tocaMandar", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("seAdmite").objetos()) {
      val precision = if (c.isNull("precision")) null else c.getDouble("precision")
      val dio = Reglas.seAdmite(c.getDouble("lat"), c.getDouble("lng"), precision)
      comparar("seAdmite", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("corte").objetos()) {
      val h = c.getJSONObject("hechos")
      val dio = Reglas.corte(
        h.largoONulo("ultimoEnvioEn"),
        h.getLong("ahora"),
        h.getBoolean("sesionTerminada"),
        h.getBoolean("permiso"),
        h.getBoolean("gpsEncendido"),
        h.getBoolean("procesoMurio"),
        h.getBoolean("servicioDetenido"),
        h.getLong("lecturas"),
      )
      val e = c.optJSONObject("espera")
      comparar("corte", c, dio, e?.let { Corte(it.getLong("s"), it.getString("causa")) })
    }
    for (c in doc.getJSONArray("recorteCola").objetos()) {
      val puntos = c.getJSONArray("puntos").objetos()
      val t = c.getJSONObject("topes")
      val dio = Reglas.recorteDeCola(
        puntos.map { it.getLong("leidaEn") },
        puntos.map { it.textoONulo("viajeId") },
        c.getLong("ahora"),
        c.textoONulo("viajeEnCurso"),
        Reglas.Topes(
          t.getLong("maxPuntos"),
          t.getLong("maxEdadMs"),
          t.getLong("maxViaje"),
          t.getLong("adelgazaCadaMs"),
          t.getLong("intactoMs"),
        ),
      )
      val e = c.getJSONArray("espera")
      comparar("recorteCola", c, dio, (0 until e.length()).map { e.getInt(it) })
    }
    for (c in doc.getJSONArray("reintento").objetos()) {
      val dio = Reglas.esperaReintento(c.getInt("fallos"), Modo.de(c.getString("modo")))
      comparar("reintento", c, dio, c.getLong("espera"))
    }
    for (c in doc.getJSONArray("respuesta").objetos()) {
      val dio = Reglas.respuesta(c.getInt("estado"), c.textoONulo("marcaSesion"), c.textoONulo("codigo"))
      comparar("respuesta", c, dio, c.getString("espera"))
    }
    for (c in doc.getJSONArray("vida").objetos()) {
      val dio = Reglas.tocaPedirFresca(c.largoONulo("ultimaLecturaEn"), c.getLong("ahora"))
      comparar("vida", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("edad").objetos()) {
      val dio = Reglas.edadVerdadera(c.getLong("edadAlRecibirMs"), c.getLong("recibidaEn"), c.getLong("ahora"))
      comparar("edad", c, dio, c.getLong("espera"))
    }
    for (c in doc.getJSONArray("esperaFuente").objetos()) {
      comparar("esperaFuente", c, Reglas.esperaFuente(c.getInt("intentos")), c.getLong("espera"))
    }
    for (c in doc.getJSONArray("cadaCuanto").objetos()) {
      val dio = Reglas.cadaCuanto(Modo.de(c.getString("modo")), c.getBoolean("confirmado"))
      comparar("cadaCuanto", c, dio, c.getLong("espera"))
    }
    for (c in doc.getJSONArray("guardadoSupuesto").objetos()) {
      val dio = Reglas.guardadoSupuesto(
        Modo.de(c.getString("modo")),
        c.getLong("enviadoEn"),
        c.largoONulo("primeraRespuestaEn"),
      )
      comparar("guardadoSupuesto", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("proximoQuieto").objetos()) {
      val dio = Reglas.proximoQuieto(
        Modo.de(c.getString("modo")),
        if (c.isNull("guardado")) null else c.getBoolean("guardado"),
        c.largoONulo("faltaS"),
        c.getLong("enviadoEn"),
        c.getLong("respondidoEn"),
        c.largoONulo("primeraRespuestaEn"),
      )
      comparar("proximoQuieto", c, dio, c.getLong("espera"))
    }
    for (c in doc.getJSONArray("puedeArrancar").objetos()) {
      val dio = Reglas.puedeArrancar(
        c.getBoolean("desdeLaApp"),
        c.getBoolean("enLinea"),
        c.getBoolean("ubicacion"),
        c.getBoolean("todoElTiempo"),
      )
      comparar("puedeArrancar", c, dio, c.getString("espera"))
    }
    for (c in doc.getJSONArray("latidoSirve").objetos()) {
      comparar("latidoSirve", c, Reglas.latidoSirve(c.getLong("edadMs")), c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("desconectoElServidor").objetos()) {
      val conectado = if (c.isNull("conectado")) null else c.getBoolean("conectado")
      val dio = Reglas.desconectoElServidor(Modo.de(c.getString("modo")), conectado)
      comparar("desconectoElServidor", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("paraAlElegir").objetos()) {
      val dio = Reglas.paraAlElegir(c.getBoolean("antes"), c.getBoolean("despues"))
      comparar("paraAlElegir", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("publicaAviso").objetos()) {
      val dio = Reglas.publicaAviso(c.textoONulo("puesto"), c.getString("texto"))
      comparar("publicaAviso", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("tocaRescate").objetos()) {
      val dio = Reglas.tocaRescate(c.getInt("fallos"), c.largoONulo("desdeUltimoMs"))
      comparar("tocaRescate", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("tocaReponerFuente").objetos()) {
      val dio = Reglas.tocaReponerFuente(c.largoONulo("desdePedidaMs"), c.largoONulo("desdeBuenaMs"), c.getInt("intentos"), Modo.de(c.getString("modo")))
      comparar("tocaReponerFuente", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("tocaContacto").objetos()) {
      val dio = Reglas.tocaContacto(c.getLong("edadMs"), c.largoONulo("desdeUltimoMs"))
      comparar("tocaContacto", c, dio, c.getBoolean("espera"))
    }
    for (c in doc.getJSONArray("tocaAvisarRed").objetos()) {
      val dio = Reglas.tocaAvisarRed(c.getInt("seguidos"), c.largoONulo("desdeUltimoMs"))
      comparar("tocaAvisarRed", c, dio, c.getBoolean("espera"))
    }
    return fallos to corridos
  }

  /** Para correrlo sin Gradle: `java … com.divoox.rastreo.CasosReglas ruta/al/reglas.json`. */
  @JvmStatic
  fun main(args: Array<String>) {
    val (fallos, corridos) = correr(java.io.File(args[0]).readText())
    fallos.forEach { println("ROJO  $it") }
    println("Kotlin: $corridos casos, ${fallos.size} en rojo")
    if (fallos.isNotEmpty() || corridos == 0) kotlin.system.exitProcess(1)
  }
}
