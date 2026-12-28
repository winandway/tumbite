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
  private val base = object : SQLiteOpenHelper(ctx.applicationContext, ARCHIVO, null, VERSION) {
    override fun onCreate(db: SQLiteDatabase) {
      db.execSQL(
        "CREATE TABLE IF NOT EXISTS puntos (" +
          "id INTEGER PRIMARY KEY AUTOINCREMENT, lat REAL NOT NULL, lng REAL NOT NULL, precision REAL, " +
          "simulada INTEGER NOT NULL, leida_en INTEGER NOT NULL, recibida_en INTEGER NOT NULL, " +
          "edad_al_recibir INTEGER NOT NULL, viaje TEXT)",
      )
    }

    override fun onUpgrade(db: SQLiteDatabase, vieja: Int, nueva: Int) {
      db.execSQL("DROP TABLE IF EXISTS puntos")
      onCreate(db)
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
      put("lat", lectura.lat)
      put("lng", lectura.lng)
      if (lectura.precisionM == null) putNull("precision") else put("precision", lectura.precisionM)
      put("simulada", if (lectura.simulada) 1 else 0)
      put("leida_en", lectura.leidaEn)
      put("recibida_en", lectura.recibidaEn)
      put("edad_al_recibir", lectura.edadAlRecibirMs)
      if (viajeId == null) putNull("viaje") else put("viaje", viajeId)
    }
    db.insertOrThrow("puntos", null, fila) >= 0
  }

  @Synchronized
  override fun tamano(): Int = enDisco({ memoria.tamano() }) { db ->
    db.rawQuery("SELECT COUNT(*) FROM puntos", null).use { c -> if (c.moveToFirst()) c.getInt(0) else 0 }
  }

  @Synchronized
  override fun lote(max: Int): List<Cola.Punto> = enDisco({ memoria.lote(max) }) { db ->
    db.rawQuery(
      "SELECT id, lat, lng, precision, simulada, leida_en, recibida_en, edad_al_recibir, viaje " +
        "FROM puntos ORDER BY id LIMIT ?",
      arrayOf(max.toString()),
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
    db.rawQuery("SELECT id, recibida_en, viaje FROM puntos ORDER BY id", null).use { c ->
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
      db.execSQL("DELETE FROM puntos WHERE id IN (${trozo.joinToString(",")})")
    }
  }

  @Synchronized
  override fun vaciar() {
    memoria.vaciar()
    enDisco({}) { db -> db.execSQL("DELETE FROM puntos") }
  }

  private companion object {
    const val ARCHIVO = "divoox-rastreo-cola.db"
    const val VERSION = 1
    const val TROZO = 400
  }
}
