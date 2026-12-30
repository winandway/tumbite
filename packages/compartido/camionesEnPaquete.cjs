/* global module, process */
// C-CAMIONES-FUERA-DE-TIENDA (28 dic 2026): el interruptor de compilación de la sección Camiones de Driver.
// Con DIVOOX_CAMIONES=0 el paquete lleva `extra.camiones` en falso y la app no la muestra (lo lee
// apps/repartidor/src/camiones/enEstaCompilacion.ts). Sin la variable no cambia nada.

/** ¿La compilación pide dejar Camiones fuera? Un valor que no se entiende para la compilación. */
function sinCamiones(env = process.env) {
  const v = String(env.DIVOOX_CAMIONES ?? '').trim();
  if (v === '' || v === '1') return false;
  if (v === '0') return true;
  throw new Error(`NO SE COMPILA: DIVOOX_CAMIONES vale «${v}». Pon 0 (sin Camiones) o 1.`);
}

function conCamionesSegunElInterruptor(config, env = process.env) {
  return sinCamiones(env) ? { ...config, extra: { ...config.extra, camiones: false } } : config;
}

module.exports = { sinCamiones, conCamionesSegunElInterruptor };
