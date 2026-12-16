## C-BATERIA-AL-CONECTAR: Driver pide dejar la app sin ahorro de batería al conectarse (6 dic 2026, Gerencia) — todos los países, Android

- **Por qué:** con el ahorro de batería encendido, Xiaomi, Tecno, Infinix y Samsung cortan la ubicación de Driver con la pantalla apagada y el conductor queda «conectado fantasma» (ver C-CONECTADO-REAL). Uber Driver y DoorDash Dasher lo piden igual.
- **Qué se hizo:** `apps/repartidor/src/piezas/PedirBateria.tsx` y `bateriaLogica.ts`. Al conectarse (general y por servicio; NUNCA en el alta, que sigue congelada) se mira `expo-battery` `isBatteryOptimizationEnabledAsync`; si está encendido, una hoja explica y abre los ajustes de optimización de batería con `expo-intent-launcher` (`IGNORE_BATTERY_OPTIMIZATION_SETTINGS`, sin el permiso restringido de Google Play). «Ahora no» calla un día.
- **Pruebas:** `apps/repartidor/src/piezas/bateriaLogica.test.ts`, comprobada en ROJO. Llega a los celulares con la próxima compilación de Driver.
- **Qué NO tocar:** no pedir el permiso REQUEST_IGNORE_BATTERY_OPTIMIZATIONS (Google Play lo restringe); no ponerlo en el alta.
