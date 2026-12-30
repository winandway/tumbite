package com.divoox.rastreo

import java.security.MessageDigest

/** La llave que separa pendientes locales no viaja en las solicitudes ni identifica al usuario. */
internal object IdentidadCola {
  fun huella(servidor: String, token: String): String {
    val bytes = (servidor.trimEnd('/') + "\u0000" + token).toByteArray(Charsets.UTF_8)
    val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
    return digest.joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }
  }

  fun conservar(motivo: String) = motivo == "cambio_de_motor" || motivo == "no_arranco"
}
