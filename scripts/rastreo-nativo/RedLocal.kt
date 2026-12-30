package com.divoox.rastreo

import com.sun.net.httpserver.HttpServer
import java.io.IOException
import java.net.InetSocketAddress
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import kotlin.system.measureTimeMillis

/** Solo la JVM local. Una conexión aceptada que no devuelve cabeceras, seguida de una sana. */
object RedLocal {
  @JvmStatic fun main(args: Array<String>) {
    val servidor = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    val hilos = Executors.newCachedThreadPool()
    servidor.executor = hilos
    val intentos = AtomicInteger()
    val puerto = AtomicInteger()
    servidor.createContext("/") { peticion ->
      peticion.use {
        puerto.set(it.remoteAddress.port)
        intentos.incrementAndGet()
        it.requestBody.readBytes()
        try {
          when (it.requestURI.path) {
            "/congelada" -> Thread.sleep(25000)
            "/lenta" -> Thread.sleep(450)
          }
          it.sendResponseHeaders(200, 2)
          it.responseBody.write("{}".toByteArray())
        } catch (_: InterruptedException) {
          Thread.currentThread().interrupt()
        } catch (_: IOException) {
          // El cliente ya cortó la espera. El conteo de solicitudes se comprueba abajo.
        }
      }
    }
    servidor.start()
    try {
      val url = "http://127.0.0.1:" + servidor.address.port
      val red = TransporteOkHttp()
      repeat(args.firstOrNull()?.toIntOrNull() ?: 1) { i ->
        val fallo = measureTimeMillis {
          try {
            red.post("$url/congelada", "local", "{}")
            error("El envío sin respuesta no debe contarse como entregado")
          } catch (_: IOException) {
            check(intentos.get() == i * 3 + 1)
          }
        }
        check(fallo in 9000..12000) { "Petición congelada bloqueó el envío durante $fallo ms" }
        val recuperada = measureTimeMillis {
          check(red.post("$url/recuperada", "local", "{}").estado == 200)
        }
        check(recuperada < 2000)
        check(red.post("$url/lenta", "local", "{}").cuerpo == "{}")
        check(intentos.get() == (i + 1) * 3) { "Se repitió una petición" }
        println("Red local ${i+1}: corte $fallo ms, recuperación $recuperada ms, lenta recibida una vez")
      }
      val anterior = puerto.get()
      red.renovarRed()
      check(red.get("$url/nueva", "local").estado == 200)
      check(puerto.get() != anterior) { "Se reutilizó la conexión de la red anterior" }

      // El mismo transporte debe dejar de transmitir al desconectar, incluso al cambiar de red.
      var sesionActiva = true
      val protegida = TransporteOkHttp { sesionActiva }
      val antes = intentos.get()
      check(protegida.post("$url/control", "local", "{}").estado == 200)
      check(intentos.get() == antes + 1)
      sesionActiva = false
      check(runCatching { protegida.post("$url/puntos", "local", "{}") }.exceptionOrNull() is IOException) {
        "Se transmitió el lote después de desconectar"
      }
      protegida.renovarRed()
      check(runCatching { protegida.get("$url/actual", "local") }.exceptionOrNull() is IOException) {
        "Se consultó el viaje tras cerrar sesión y renovar la red"
      }
      check(intentos.get() == antes + 1) { "El servidor recibió tráfico de la sesión cerrada" }
      println("Sesión cerrada. Control recibido, 0 de 2 peticiones posteriores llegaron al servidor local")
    } finally {
      servidor.stop(0)
      hilos.shutdownNow()
    }
  }
}
