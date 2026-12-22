// C-RED-NO-SE-CUELGA (22 dic 2026) — todos los países · Driver, Divoox y Merchant en Android.
// Ficha: docs/investigaciones-rea/2026-12-22-terminar-tarde-red-colgada.md.
//
// React Native arma en Android su cliente de red (OkHttp) con los tres tiempos en cero, es decir, sin
// límite, y sin latido. Cuando el teléfono deja el wifi de la casa y pasa a los datos, la conexión
// HTTP/2 que quedó amarrada al wifi muerto sigue en la reserva como si estuviera sana y TODA petición
// nueva (ubicación, «terminar», la fila sin señal) se cuelga en ella hasta que el wifi vuelve. Así le
// pasó a Richard en Novi el 21 dic: «terminar» llegó 41 minutos tarde y ninguna ubicación del viaje.
//
// Lo que hacen las apps grandes con OkHttp (su documentación pública): latido cada pocos segundos
// (una conexión que no responde al latido se cierra y sus peticiones fallan enseguida), tiempos
// límite de conectar, leer y escribir, y soltar las conexiones viejas al cambiar de red.
const path = require('node:path');
const fs = require('node:fs');
const { withMainApplication, withDangerousMod } = require('expo/config-plugins');

/** Segundos. El latido detecta una conexión HTTP/2 muerta en dos latidos como mucho. */
const PING_S = 10;
const CONECTAR_S = 15;
/** Una respuesta que no manda nada en este tiempo se corta (la app ya corta a los 30 s delante). */
const LEER_S = 40;
/** Por cada escritura (una foto con mala señal manda en trozos; cada trozo tiene este tope). */
const ESCRIBIR_S = 60;

function fuenteKotlin(paquete) {
  return `package ${paquete}.red

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.util.Log
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import java.lang.ref.WeakReference
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient

/**
 * C-RED-NO-SE-CUELGA: el cliente de red de la app con latido y tiempos límite, y que suelta las
 * conexiones viejas cuando el teléfono cambia de red. Lo genera plugins/red-no-se-cuelga-android.js.
 */
object RedNoSeCuelga {
  private const val TAG = "RedNoSeCuelga"
  private const val PING_S = ${PING_S}L
  private const val CONECTAR_S = ${CONECTAR_S}L
  private const val LEER_S = ${LEER_S}L
  private const val ESCRIBIR_S = ${ESCRIBIR_S}L
  private val clientes = CopyOnWriteArrayList<WeakReference<OkHttpClient>>()
  @Volatile private var instalado = false

  @JvmStatic
  fun instalar(context: Context) {
    if (instalado) return
    instalado = true
    val app = context.applicationContext
    OkHttpClientProvider.setOkHttpClientFactory(
        OkHttpClientFactory {
          val cliente =
              OkHttpClientProvider.createClientBuilder(app)
                  .pingInterval(PING_S, TimeUnit.SECONDS)
                  .connectTimeout(CONECTAR_S, TimeUnit.SECONDS)
                  .readTimeout(LEER_S, TimeUnit.SECONDS)
                  .writeTimeout(ESCRIBIR_S, TimeUnit.SECONDS)
                  .retryOnConnectionFailure(true)
                  .build()
          clientes.add(WeakReference(cliente))
          cliente
        })
    try {
      val red = app.getSystemService(ConnectivityManager::class.java) ?: return
      red.registerDefaultNetworkCallback(
          object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) = soltar("nueva red")

            override fun onLost(network: Network) = soltar("red perdida")
          })
    } catch (e: Exception) {
      // Sin permiso de ver la red (no debería pasar): quedan el latido y los tiempos límite.
      Log.w(TAG, "no se pudo escuchar el cambio de red", e)
    }
  }

  /** Las conexiones que quedaron amarradas a la red anterior se cierran; las nuevas van por la de ahora. */
  private fun soltar(motivo: String) {
    for (ref in clientes) {
      val cliente = ref.get()
      if (cliente == null) {
        clientes.remove(ref)
        continue
      }
      try {
        cliente.connectionPool.evictAll()
      } catch (e: Exception) {
        Log.w(TAG, "no se pudieron soltar las conexiones", e)
      }
    }
    Log.i(TAG, "$motivo: conexiones viejas soltadas")
  }
}
`;
}

/** MainApplication: se instala justo después de super.onCreate(), antes de cargar React Native. */
function conInstalarAlArrancar(fuente, paquete) {
  const linea = `${paquete}.red.RedNoSeCuelga.instalar(this)`;
  if (fuente.includes(linea)) return fuente;
  const ancla = /super\.onCreate\(\)\s*\n/;
  if (!ancla.test(fuente))
    throw new Error('red-no-se-cuelga-android: no se encontró super.onCreate() en MainApplication');
  return fuente.replace(ancla, (m) => `${m}    // C-RED-NO-SE-CUELGA\n    ${linea}\n`);
}

module.exports = function redNoSeCuelgaAndroid(config) {
  const paquete = config.android?.package;
  if (!paquete) throw new Error('red-no-se-cuelga-android: falta android.package');
  config = withMainApplication(config, (c) => {
    c.modResults.contents = conInstalarAlArrancar(c.modResults.contents, paquete);
    return c;
  });
  return withDangerousMod(config, [
    'android',
    (c) => {
      const carpeta = path.join(
        c.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...paquete.split('.'),
        'red',
      );
      fs.mkdirSync(carpeta, { recursive: true });
      fs.writeFileSync(path.join(carpeta, 'RedNoSeCuelga.kt'), fuenteKotlin(paquete));
      return c;
    },
  ]);
};
module.exports.fuenteKotlin = fuenteKotlin;
module.exports.conInstalarAlArrancar = conInstalarAlArrancar;
module.exports.PING_S = PING_S;
module.exports.CONECTAR_S = CONECTAR_S;
module.exports.LEER_S = LEER_S;
module.exports.ESCRIBIR_S = ESCRIBIR_S;
