package com.divoox.rastreo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** C-RASTREO-NATIVO: el envío con un transporte de mentira. */
class EnvioCasosTest {
  @Test
  fun elEnvioHaceLoQueDebeConCadaRespuesta() {
    val (fallos, corridos) = EnvioCasos.correr()
    assertTrue("no corrió ningún caso", corridos > 0)
    assertEquals(emptyList<String>(), fallos)
  }
}
