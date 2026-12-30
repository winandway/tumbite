package com.divoox.rastreo

import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

/**
 * C-RASTREO-NATIVO: los dos relojes del servicio. Driver deja de depender de que Android entregue una
 * lectura para mandar.
 *
 *  1. Reloj de envío (`Reglas.RELOJ_ENVIO_MS`): mira la cola y manda lo pendiente.
 *  2. Reloj de vida (`Reglas.RELOJ_VIDA_MS`): si la última lectura es reciente, nada. Si no, pide una
 *     fresca con tope (`Reglas.TOPE_LECTURA_FRESCA_MS`). Si no llega, manda un latido «sigo vivo» con la
 *     última posición y SU EDAD VERDADERA: nunca disfraza una posición vieja de nueva.
 *
 * Aquí solo vive el reloj: qué se hace en cada toque lo decide `Envio`. Hilo propio, sin nada de Android.
 * Sin alarmas exactas. El candado de energía no vive aquí: lo toma el servicio alrededor de cada toque
 * (`Candado`). Con la pantalla apagada y el procesador dormido este reloj puede atrasarse entre toques:
 * cada lectura que entrega Android despierta el ciclo, y eso se mide en el registro.
 */
class Latido(
  private val alTocarEnvio: () -> Unit,
  private val alTocarVida: () -> Unit,
  private val cadaEnvioMs: Long = Reglas.RELOJ_ENVIO_MS,
  private val cadaVidaMs: Long = Reglas.RELOJ_VIDA_MS,
) {
  private var reloj: ScheduledExecutorService? = null

  @Synchronized
  fun arrancar() {
    if (reloj != null) return
    val nuevo = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "divoox-rastreo-reloj") }
    nuevo.scheduleWithFixedDelay(sinCaerse(alTocarEnvio), cadaEnvioMs, cadaEnvioMs, TimeUnit.MILLISECONDS)
    nuevo.scheduleWithFixedDelay(sinCaerse(alTocarVida), cadaVidaMs, cadaVidaMs, TimeUnit.MILLISECONDS)
    reloj = nuevo
  }

  @Synchronized
  fun parar() {
    reloj?.shutdownNow()
    reloj = null
  }

  @Synchronized
  fun andando(): Boolean = reloj != null

  /** Un toque que lanza una excepción cancelaría el reloj para siempre: aquí no pasa. */
  private fun sinCaerse(toque: () -> Unit) = Runnable {
    try {
      toque()
    } catch (e: RejectedExecutionException) {
      // el servicio se está apagando
    } catch (e: RuntimeException) {
      // el toque siguiente lo intenta otra vez
    }
  }
}
