## C-SESION-REINTENTA-SOLA: la app reintenta sola cuando no puede confirmar la sesión (23 oct 2026)

- Qué pasaba: con un corte de conexión al abrir la app, la persona quedaba en «No pudimos confirmar tu sesión» hasta tocar «Reintentar» (se vio en el sitio de pruebas, corrida 40005515113).
- Arreglo: `packages/movil/src/ConSesion.tsx` (`SesionSinConfirmar`) reintenta en silencio con esperas de 3, 6, 12, 24 y luego cada 30 segundos (`ESPERAS_REINTENTO_MS`); `reintentarSesion(true)` en `sesion.tsx` no pasa por la pantalla de carga para que no parpadee. El botón «Reintentar» sigue. Línea nueva `reintentandoSolo` en los textos.
- Prueba: `e2e/recorrido/sesion.spec.ts` corta la ruta de la sesión, ve la pantalla, devuelve la conexión y exige que la app entre sola sin tocar nada. Comprobada en rojo quitando el reintento.
- No tocar: la sesión guardada no se borra al fallar la confirmación.
