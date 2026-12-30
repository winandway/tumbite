package com.divoox.rastreo

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** C-RASTREO-NATIVO: la lista de casos compartida, contra Kotlin. La ruta la da `build.gradle`. */
class ReglasCasosTest {
  @Test
  fun kotlinDaLoMismoQueTypeScript() {
    val ruta = System.getProperty("divoox.casos") ?: "../casos/reglas.json"
    val (fallos, corridos) = CasosReglas.correr(File(ruta).readText())
    assertTrue("no corrió ningún caso", corridos > 0)
    assertEquals(emptyList<String>(), fallos)
  }
}
