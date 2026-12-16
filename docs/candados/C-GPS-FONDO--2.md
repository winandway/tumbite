## C-GPS-FONDO, nota del 27 oct 2026: Android sin ACCESS_BACKGROUND_LOCATION

- Google Play solo aprueba el permiso «ubicación todo el tiempo» con un video de demostración. En
  la versión 1 el Driver de Android no lo pide: `isAndroidBackgroundLocationEnabled: false`, el
  permiso va en `blockedPermissions`, y `ubicacionFondo.ts` solo pide el permiso de fondo en iPhone.
  El servicio en primer plano con notificación (`foregroundService`) iniciado con la app abierta
  sigue mandando la posición con la pantalla apagada: expo-location no exige el permiso de fondo
  cuando hay servicio en primer plano (LocationModule.kt, `startLocationUpdatesAsync`).
- Prueba: `repartidorFondo.test.ts` (comprobada en rojo volviendo a encender el permiso).
- **REEMPLAZADA el 15 dic 2026 por C-RASTREO-NO-SE-APAGA.** En la práctica Android sí apagaba el
  servicio con la pantalla apagada o tras un reinicio, y los conductores se desconectaban. Ahora
  Android lleva `ACCESS_BACKGROUND_LOCATION` (fuera de `blockedPermissions`,
  `isAndroidBackgroundLocationEnabled: true`) y lo pide solo después de la divulgación destacada
  (`DivulgacionFondo.tsx`, hoja `pageSheet` por C-HOJAS-AREA-SEGURA), con la declaración y el video de
  Google Play. `repartidorFondo.test.ts` vigila lo nuevo: el permiso presente y la petición de Android
  solo con `accion === 'pedir'`. Qué NO tocar: no volver a bloquear el permiso sin orden de Richard.
