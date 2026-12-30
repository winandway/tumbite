## C-BATERIA-EN-VIAJE · Driver avisa si Android restringe la ubicación y vuelve a comprobar el seguimiento (29 dic 2026) — todos los países

En la prueba local con `22a1fd0aac4`, Android detuvo el servicio en modo Restringida después de apagar la pantalla. El proceso continuó vivo y durante el viaje la pantalla no mostraba la restricción. Driver no puede recuperar posiciones que el teléfono nunca entregó.

### Qué protege

En Android, `PedirBateria.tsx` separa la restricción confirmada por `bateriaRestringida()` de la optimización ordinaria. La regla de entrada de la 233 sigue vigente. Si es obligatoria, «Después» aplaza la conexión. Durante un viaje la hoja modal no se muestra. En `ViajeActivo.tsx` la advertencia va en el contenido desplazable del resumen o de los detalles. El conductor puede omitirla o abrir la ficha de Driver cuando esté detenido. Una lectura desconocida no atribuye un fallo a la batería ni borra la decisión de posponer. Solo un estado libre confirmado permite anunciar una restricción nueva.

`Inicio.tsx` comprueba el estado local al entrar y al volver. Con trabajo activo y la app en pantalla lo consulta cada 15 s. Al pasar a segundo plano o desmontar la pantalla elimina el intervalo. El control de batería no envía coordenadas ni consulta la red.

`observarRestriccionBateria` en `ubicacionFondo.ts` solo intenta recuperar tras pasar de restringida a libre. Verifica que sigan vigentes la conexión, cuenta, sesión, etapa y viaje, con la app delante y sin desconexión del servidor. Reutiliza un único arranque, sin nueva elección ni solicitud de permisos. Con A+B vivo solicita una lectura. Servicio vivo, solicitud aceptada y punto confirmado son tres cosas distintas. Solo el último actualiza la constancia de envío.

### Cómo comprobar

- Ejecutar los grupos `C-BATERIA-EN-VIAJE` de `apps/repartidor/src/servicioRevive.test.ts` y `piezas/bateriaLogica.test.ts`. Antes faltaban observador y aviso. Con respuestas diferidas también fallaban un cambio de viaje de ida y vuelta y una excepción de Android tras desconectarse. Comprobar que los dos quedan sin nueva lectura ni reintento tardío.
- Mantener `rastreoFirme.test.ts` y `servicioSeRearma.test.ts`. Se exige la protección del contexto en el mismo arranque y la salida al consumir el cambio de batería antes de la ruta normal. Con servicio vivo no crear otro emisor. Una lectura desconocida o sin acuse no debe inventar un éxito.
- En la comprobación posterior en Android usar un recorrido ficticio. Verificar Optimizada y Restringida por separado, gesto de conexión, regreso, pausa de pantalla y cambio durante viaje, espera, emergencia, pasos, «Después», cuenta cambiada y desconexión. Validar con una captura posterior y el acuse de esa lectura. Las pruebas de lógica no confirman entregas en equipos físicos.

No cambiar permisos, exenciones, ahorro del teléfono, selector ni límites de la 233. Identificar el cambio con `fix(driver): avisar de la restricción de batería y recuperar solo el viaje vigente` sobre `22a1fd0aac4`. Para retirarlo, revertir ese ajuste. No hay cambios de esquema, servidor ni datos persistentes.

### Al pasar detrás mientras Android comprueba el permiso

La revisión local `1f4a26708b7` todavía podía armar Expo para otra conexión. La tarea estaba registrada sin servicio vivo y había una negativa anterior por otra causa. La aplicación pasó detrás mientras esperaba la lectura del permiso de fondo. Al cambiar la respuesta del permiso se instalaba una espera general de primer plano, sin comprobar la cuenta ni el viaje al regresar.

Se comprueba la vigencia después del permiso y se confirma la sesión antes de detener Expo. La recuperación de batería nunca crea una espera general de primer plano. Si se interrumpe conserva su intento solo dentro de la pantalla original. Su vuelta realiza las mismas comprobaciones de viaje, sesión, cuenta y conexión. La ruta normal de arranque conserva su reintento.

Ejecutar los cinco casos «Expo pasa detrás» de `servicioRevive.test.ts`. Al cambiar de viaje, cuenta, sesión o desconectarse no debe quedar ningún observador pendiente, parada, arranque ni envío. Sin cambio de contexto, el retorno normal de Inicio debe detener la tarea inactiva y armarla una sola vez. En la reproducción inicial se observaron cuatro arranques indebidos. No se demostró envío de coordenadas después de desconectar. El ajuste se identifica por `fix(driver): conservar el contexto al volver de comprobar el permiso de fondo`, sobre la revisión anterior. No modificar permisos ni delegar la recuperación a un reintento sin contexto.
