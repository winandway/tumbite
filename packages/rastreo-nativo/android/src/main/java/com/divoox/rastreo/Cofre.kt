package com.divoox.rastreo

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * C-RASTREO-NATIVO: cifra y descifra el token con una llave del almacén de claves de Android (AES-GCM).
 * La llave no sale del almacén ni se puede copiar a otro teléfono. Kotlin NO lee el llavero de Expo.
 */
internal object Cofre {
  private const val ALMACEN = "AndroidKeyStore"
  private const val ALIAS = "divoox.rastreo-nativo.sesion"
  private const val FORMA = "AES/GCM/NoPadding"
  private const val LARGO_IV = 12

  private fun llave(): SecretKey {
    val almacen = KeyStore.getInstance(ALMACEN).apply { load(null) }
    (almacen.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val generador = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ALMACEN)
    generador.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build(),
    )
    return generador.generateKey()
  }

  /** Devuelve el texto cifrado (vector y contenido juntos, en base 64). Lanza si el almacén falla. */
  fun cifrar(claro: String): String {
    val cifra = Cipher.getInstance(FORMA).apply { init(Cipher.ENCRYPT_MODE, llave()) }
    val contenido = cifra.doFinal(claro.toByteArray(Charsets.UTF_8))
    return Base64.encodeToString(cifra.iv + contenido, Base64.NO_WRAP)
  }

  /** Lanza si el texto no es nuestro o la llave ya no existe (copia restaurada en otro teléfono). */
  fun descifrar(cifrado: String): String {
    val todo = Base64.decode(cifrado, Base64.NO_WRAP)
    val cifra = Cipher.getInstance(FORMA).apply {
      init(Cipher.DECRYPT_MODE, llave(), GCMParameterSpec(128, todo, 0, LARGO_IV))
    }
    return String(cifra.doFinal(todo, LARGO_IV, todo.size - LARGO_IV), Charsets.UTF_8)
  }

  fun olvidarLlave() {
    try {
      KeyStore.getInstance(ALMACEN).apply { load(null) }.deleteEntry(ALIAS)
    } catch (e: Exception) {
      // sin llave que borrar
    }
  }
}
