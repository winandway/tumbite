package com.divoox.rastreo

/**
 * C-RESCATE-GPS: lo que Android dice de la red de Driver más allá de «hay wifi». Una red puede estar
 * conectada y no tener salida (`validada` false), o tenerla y estar cerrada para esta app (`bloqueada`:
 * reposo o ahorro). Al salir de cualquiera de las dos no siempre llega un «hay red nueva»: aquí cuenta
 * como que volvió. `null` = Android todavía no lo dijo. Nada de Android aquí: se ejecuta en la Mac.
 */
class EstadoRed {
  @Volatile
  var validada: Boolean? = null
    private set

  @Volatile
  var bloqueada: Boolean? = null
    private set

  /** Cambió la red (o se perdió): lo de la anterior no vale. */
  fun otraRed() {
    validada = null
    bloqueada = null
  }

  /** true = acaba de recuperar la salida a internet. */
  fun alValidar(ahora: Boolean): Boolean = (validada == false && ahora).also { validada = ahora }

  /** true = Android acaba de volver a dejar pasar a Driver. */
  fun alBloquear(ahora: Boolean): Boolean = (bloqueada == true && !ahora).also { bloqueada = ahora }
}
