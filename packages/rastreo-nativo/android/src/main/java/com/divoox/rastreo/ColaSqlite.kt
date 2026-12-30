package com.divoox.rastreo

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import android.database.sqlite.SQLiteOpenHelper

/**
 * C-RASTREO-NATIVO: la cola en disco, SQLite propia, un punto por fila. Sobrevive a la muerte del proceso
 * y al reinicio del teléfono. El archivo es privado de la app y la copia de seguridad de Android está
 * apagada en Driver.
 *
 * Si el disco falla (lleno, archivo dañado), NO se pierde el rastreo: lo dice una vez en el registro y
 * sigue en memoria hasta que el servicio vuelva a nacer.
 */
internal class ColaSqlite(ctx: Context) : Cola {
  // Cada instancia pertenece a una sola sesión. Una respuesta tardía de la anterior no
  // puede leer ni quitar puntos de quien acaba de entrar. Sin sesión solo se permite limpiar.
  private val dueno = Sesion.leer(ctx)?.let { IdentidadCola.huella(it.servidor, it.token) }
  private val base = object : SQLiteOpenHelper(ctx.applicationContext, ARCHIVO, null, VERSION) {
    override fun onCreate(db: SQLiteDatabase) {
      db.execSQL(
        "CREATE TABLE IF NOT EXISTS puntos (" +
          "id INTEGER PRIMARY KEY AUTOINCREMENT, lat REAL NOT NULL, lng REAL NOT NULL, precision REAL, " +
          "simulada INTEGER NOT NULL, leida_en INTEGER NOT NULL, recibida_en INTEGER NOT NULL, " +
          "edad_al_recibir INTEGER NOT NULL, viaje TEXT, dueno TEXT)",
      )
    }

    override fun onUpgrade(db: SQLiteDatabase, vieja: Int, nueva: Int) {
      // Las filas de antes del piloto carecen de dueño verificable. No se atribuyen al
      // conductor que abra después la app. Se retiran con la limpieza de la cola al salir.
      if (vieja < 2) db.execSQL("ALTER TABLE puntos ADD COLUMN dueno TEXT")
    }
  }
  private val memoria = ColaEnMemoria()

  @Volatile
  private var rota = false

  /** Corre contra el disco; al primer fallo lo dice y, desde ahí, todo va a la memoria. */
  private fun <T> enDisco(siFalla: () -> T, hacer: (SQLiteDatabase) -> T): T {
    if (rota) return siFalla()
    return try {
      hacer(base.writableDatabase)
    } catch (e: SQLiteException) {
      rota = true
      Bitacora.anotar(Bitacora.COLA_FALLO, "${e.javaClass.simpleName}: ${e.message}; sigue en memoria")
      siFalla()
    }
  }

  @Synchronized
  override fun agregar(lectura: Lectura, viajeId: String?): Boolean = enDisco({ memoria.agregar(lectura, viajeId) }) { db ->
    val fila = ContentValues().apply {
      put("dueno", dueno ?: return@enDisco false)
      put("lat", lectura.lat)
      put("lng", lectura.lng)
      if (lectura.precisionM == null) putNull("precision") else put("precision", lectura.precisionM)
      put("simulada", if (lectura.simulada) 1 else 0)
      put("leida_en", lectura.leidaEn)
      put("recibida_en", lectura.recibidaEn)
      put("edad_al_recibir", lectura.edadAlRecibirMs)
      if (viajeId == null) putNull("viaje") else put("viaje", viajeId)
    }
    // Al recrear el servicio, Android puede volver a entregar la misma lectura con otra edad.
    // El bloqueo de escritura cubre consulta e inserción incluso con dos instancias del servicio.
    db.beginTransaction()
    try {
      val filtroViaje = if (viajeId == null) "viaje IS NULL" else "viaje = ?"
      val argumentos = listOfNotNull(dueno, lectura.leidaEn.toString(), viajeId).toTypedArray()
      val repetido = db.rawQuery(
        "SELECT 1 FROM puntos WHERE dueno = ? AND leida_en = ? AND $filtroViaje LIMIT 1", argumentos,
      ).use { it.moveToFirst() }
      val insertado = !repetido && db.insertOrThrow("puntos", null, fila) >= 0
      db.setTransactionSuccessful()
      insertado
    } finally {
      db.endTransaction()
    }
  }

  /** Desde una instancia de consulta del puente. Un fallo del disco nunca equivale a cola vacía. */
  @Synchronized
  fun vaciaConfirmada(): Boolean = try {
    enDisco({ false }) { db ->
      // Sin sesión tras el cierre, solo se permite el relevo con la tabla entera vacía.
      val consulta = if (dueno == null) db.rawQuery("SELECT 1 FROM puntos LIMIT 1", null)
        else db.rawQuery("SELECT 1 FROM puntos WHERE dueno = ? LIMIT 1", arrayOf(dueno))
      consulta.use { !it.moveToFirst() }
    }
  } finally {
    base.close()
  }

  @Synchronized
  override fun sinPendientes(): Boolean = dueno != null && !rota && tamano() == 0 && !rota

  @Synchronized
  override fun tamano(): Int = enDisco({ memoria.tamano() }) { db ->
    db.rawQuery("SELECT COUNT(*) FROM puntos WHERE dueno = ?", arrayOf(dueno ?: "")).use { c -> if (c.moveToFirst()) c.getInt(0) else 0 }
  }

  @Synchronized
  override fun lote(max: Int): List<Cola.Punto> = enDisco({ memoria.lote(max) }) { db ->
    db.rawQuery(
      "SELECT id, lat, lng, precision, simulada, leida_en, recibida_en, edad_al_recibir, viaje " +
        "FROM puntos WHERE dueno = ? ORDER BY id LIMIT ?",
      arrayOf(dueno ?: "", max.toString()),
    ).use { c ->
      val salida = ArrayList<Cola.Punto>(c.count)
      while (c.moveToNext()) {
        val lectura = Lectura(
          lat = c.getDouble(1),
          lng = c.getDouble(2),
          precisionM = if (c.isNull(3)) null else c.getDouble(3),
          simulada = c.getInt(4) == 1,
          leidaEn = c.getLong(5),
          recibidaEn = c.getLong(6),
          edadAlRecibirMs = c.getLong(7),
        )
        salida.add(Cola.Punto(c.getLong(0), lectura, if (c.isNull(8)) null else c.getString(8)))
      }
      salida
    }
  }

  @Synchronized
  override fun marcas(): List<Cola.Marca> = enDisco({ memoria.marcas() }) { db ->
    db.rawQuery("SELECT id, recibida_en, viaje FROM puntos WHERE dueno = ? ORDER BY id", arrayOf(dueno ?: "")).use { c ->
      val salida = ArrayList<Cola.Marca>(c.count)
      while (c.moveToNext()) {
        salida.add(Cola.Marca(c.getLong(0), c.getLong(1), if (c.isNull(2)) null else c.getString(2)))
      }
      salida
    }
  }

  @Synchronized
  override fun soltar(ids: List<Long>) = enDisco({ memoria.soltar(ids) }) { db ->
    // De a trozos: SQLite no admite una lista sin fin en un solo «IN».
    for (trozo in ids.chunked(TROZO)) {
      db.execSQL("DELETE FROM puntos WHERE dueno = ? AND id IN (${trozo.joinToString(",")})", arrayOf(dueno ?: ""))
    }
  }

  @Synchronized
  override fun vaciar() {
    memoria.vaciar()
    enDisco({}) { db ->
      if (dueno == null) db.execSQL("DELETE FROM puntos")
      else db.execSQL("DELETE FROM puntos WHERE dueno = ? OR dueno IS NULL", arrayOf(dueno))
    }
  }

  private companion object {
    const val ARCHIVO = "divoox-rastreo-cola.db"
    const val VERSION = 2
    const val TROZO = 400
  }
}
