package com.divoox.rastreo

import android.content.Context

/**
 * C-RASTREO-NATIVO: el interruptor del motor nativo. SALE APAGADO: el motor de fábrica de Driver sigue
 * siendo el de siempre (expo-location). Mientras esto devuelva false, nada de este módulo arranca: ni el
 * puente, ni el receptor de arranque, ni el aviso del servidor.
 *
 * Paso 5 del plano: lo dirá el servidor (apagado, por ciudades o todos) y quedará guardado aquí. Nunca
 * corren los dos motores a la vez.
 */
object Motor {
  @Suppress("UNUSED_PARAMETER")
  fun encendido(ctx: Context): Boolean = false
}
