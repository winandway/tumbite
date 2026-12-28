// C-RASTREO-NATIVO (28 dic 2026) — todos los países · Driver Android.
//
// EL INTERRUPTOR DE COMPILACIÓN del motor nativo de rastreo (packages/rastreo-nativo). El manifiesto del
// módulo está vacío a propósito: el servicio, los dos receptores, la marca que lo enciende y el permiso
// del cuadro directo de batería los pone ESTE plugin en el manifiesto de la app, y solo si el
// interruptor dice que sí. Con el interruptor en «no», el paquete sale sin servicio, sin receptores, sin
// marca y sin ningún permiso nuevo: el motor no existe para Android y manda el de siempre.
//
// Dos interruptores, en apps/repartidor/motor-nativo.json (y, para una compilación suelta, las variables
// DIVOOX_MOTOR_NATIVO y DIVOOX_CUADRO_BATERIA con «1» o «0», que mandan sobre el archivo):
//   - motor:         el motor entra o no entra al paquete.
//   - cuadroBateria: con el motor dentro, si va el cuadro directo de exención de batería y su permiso
//                    (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS). En «no» queda el camino de hoy, por la
//                    lista de ajustes. Sin motor no hay cuadro.
//
// Con el motor dentro, quién lo usa lo dice la marca: en la copia de pruebas («pruebas») siempre; en
// cualquier otra («servidor») solo el conductor que el servidor eligió (`Motor.elegir`).
//
// NO va en la lista de plugins de app.json: lo aplica apps/repartidor/app.config.js.
const { withAndroidManifest } = require('expo/config-plugins');

const PAQUETE = 'com.divoox.rastreo';
const MARCA = `${PAQUETE}.MOTOR`;
const MARCA_CUADRO = `${PAQUETE}.CUADRO_BATERIA`;
const SOLO_PRUEBAS = 'pruebas';
const POR_SERVIDOR = 'servidor';
const SERVICIO = `${PAQUETE}.ServicioRastreo`;
const RECEPTOR_ARRANQUE = `${PAQUETE}.ArranqueReceiver`;
const RECEPTOR_REVIVIR = `${PAQUETE}.RevivirReceiver`;
const PERMISO_CUADRO = 'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS';
const ACCIONES_ARRANQUE = [
  'android.intent.action.BOOT_COMPLETED',
  'android.intent.action.MY_PACKAGE_REPLACED',
  'android.intent.action.QUICKBOOT_POWERON',
  'com.htc.intent.action.QUICKBOOT_POWERON',
];

const siONo = (texto, porDefecto) =>
  texto === '1' ? true : texto === '0' ? false : Boolean(porDefecto);

/** Lo que dice el interruptor para esta compilación. Sin motor no hay cuadro. */
function opcionesMotor(entorno, archivo, esPruebas) {
  const motor = siONo(entorno.DIVOOX_MOTOR_NATIVO, archivo?.motor);
  const cuadro = motor && siONo(entorno.DIVOOX_CUADRO_BATERIA, archivo?.cuadroBateria);
  return { motor, cuadro, valor: esPruebas ? SOLO_PRUEBAS : POR_SERVIDOR };
}

const sin = (lista, nombres) =>
  (lista ?? []).filter((x) => !nombres.includes(x?.$?.['android:name']));

/** Pone el motor en el manifiesto de la app (una sola vez). Devuelve el mismo manifiesto. */
function ponerMotor(manifiesto, { cuadro, valor }) {
  const raiz = manifiesto.manifest;
  const app = raiz.application?.[0];
  if (!app) return manifiesto;
  app.service = [
    ...sin(app.service, [SERVICIO]),
    {
      $: {
        'android:name': SERVICIO,
        'android:exported': 'false',
        'android:foregroundServiceType': 'location',
        // Quitar Driver de las recientes no detiene el servicio.
        'android:stopWithTask': 'false',
      },
    },
  ];
  app.receiver = [
    ...sin(app.receiver, [RECEPTOR_ARRANQUE, RECEPTOR_REVIVIR]),
    {
      // Encendido del teléfono y actualización de la app: si estaba en línea, sale el aviso para seguir.
      $: {
        'android:name': RECEPTOR_ARRANQUE,
        'android:enabled': 'true',
        'android:exported': 'true',
      },
      'intent-filter': [{ action: ACCIONES_ARRANQUE.map((a) => ({ $: { 'android:name': a } })) }],
    },
    {
      // La alarma del vigilante. Solo la propia app puede llamarlo.
      $: {
        'android:name': RECEPTOR_REVIVIR,
        'android:enabled': 'true',
        'android:exported': 'false',
      },
    },
  ];
  app['meta-data'] = [
    ...sin(app['meta-data'], [MARCA, MARCA_CUADRO]),
    { $: { 'android:name': MARCA, 'android:value': valor } },
    ...(cuadro ? [{ $: { 'android:name': MARCA_CUADRO, 'android:value': 'si' } }] : []),
  ];
  raiz['uses-permission'] = [
    ...sin(raiz['uses-permission'], [PERMISO_CUADRO]),
    ...(cuadro ? [{ $: { 'android:name': PERMISO_CUADRO } }] : []),
  ];
  return manifiesto;
}

const conMotorNativo = (config, opciones) =>
  withAndroidManifest(config, (c) => {
    c.modResults = ponerMotor(c.modResults, opciones);
    return c;
  });

module.exports = conMotorNativo;
module.exports.opcionesMotor = opcionesMotor;
module.exports.ponerMotor = ponerMotor;
module.exports.MARCA = MARCA;
module.exports.MARCA_CUADRO = MARCA_CUADRO;
module.exports.SOLO_PRUEBAS = SOLO_PRUEBAS;
module.exports.POR_SERVIDOR = POR_SERVIDOR;
module.exports.PERMISO_CUADRO = PERMISO_CUADRO;
