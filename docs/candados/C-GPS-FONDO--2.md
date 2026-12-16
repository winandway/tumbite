## C-GPS-FONDO, nota del 27 oct 2026: Android sin ACCESS_BACKGROUND_LOCATION

- Google Play solo aprueba el permiso «ubicación todo el tiempo» con un video de demostración. En
  la versión 1 el Driver de Android no lo pide: `isAndroidBackgroundLocationEnabled: false`, el
  permiso va en `blockedPermissions`, y `ubicacionFondo.ts` solo pide el permiso de fondo en iPhone.
  El servicio en primer plano con notificación (`foregroundService`) iniciado con la app abierta
  sigue mandando la posición con la pantalla apagada: expo-location no exige el permiso de fondo
  cuando hay servicio en primer plano (LocationModule.kt, `startLocationUpdatesAsync`).
- Prueba: `repartidorFondo.test.ts` (comprobada en rojo volviendo a encender el permiso).
