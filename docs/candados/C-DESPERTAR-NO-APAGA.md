# C-DESPERTAR-NO-APAGA — el aviso de despertar no puede apagar el rastreo

> **ESTADO: APAGADO DESDE EL 24 DE DICIEMBRE DE 2026. FALTA UNA SOLA CONDICIÓN: LA PRUEBA EN TELÉFONO REAL.**
> La otra condición, que la versión mínima de Driver fuera una con el arreglo, ya se cumplió: la 0.1.200 no detiene el servicio y ya es la mínima. Gerencia dio el visto bueno para prepararlo, no para encenderlo. Mientras siga apagado, quien pierde el rastreo con la app cerrada depende del pulso de 15 minutos del teléfono y del aviso visible «¿Sigues conectado?».

- **Alcance:** todos los países · servidor y Driver Android.
- **Qué se rompió:** desde el 15 dic 2026 el servidor mandaba un aviso silencioso a los 5, 20, 35… minutos sin ubicación de un conductor en línea, para que Driver levantara el rastreo. En el teléfono, `rearmarDesdeFondo` primero DETENÍA la tarea de ubicación y después intentaba arrancarla con la app detrás. La librería de ubicación lo prohíbe (`LocationModule.kt`: lanza el error de «servicio en primer plano no permitido» cuando la app no está delante). Resultado: la tarea quedaba borrada, el pulso nativo creía al conductor desconectado y el rastreo solo volvía al abrir la app.
- **Evidencia:** ficha `docs/investigaciones-rea/2026-12-24-ubicacion-que-no-se-pierde.md` (REA sobre el instalador 0.1.192 y lectura del código). No se reprodujo en teléfono; no se midió cuántos casos de producción vienen de aquí.
- **Qué se hizo (24 dic 2026):**
  - Servidor: el aviso quedó apagado para todas las versiones, con un valor fijo en el código.
  - Driver: `rearmarDesdeFondo` ya nunca detiene la tarea; solo la arranca si no está registrada, y manda la posición.
- **Qué se hizo (28 dic 2026, solo servidor; construido, sin medir en teléfono):**
  - Sale SOLO a Driver de Android con la versión 0.1.200 o más nueva (`VERSION_DESPERTAR`), comparada por números. Un teléfono sin versión conocida o sin app anotada no lo recibe.
  - Interruptor de tres estados en `config` (`despertar_rastreo`): apagado, solo las ciudades de una lista (la `zona_id` del conductor) o todas. De fábrica, apagado, también en pruebas. Un valor que no se entiende, o que no se puede leer, cuenta como apagado. Se copia a las bases de los estados.
  - Como mucho 30 teléfonos por vuelta (`TOPE_DESPERTAR_POR_MINUTO`, C-BASE-CARGA); antes leía y mandaba hasta 300. Van primero los que llevan menos tiempo callados; el resto cae en su próxima ventana.
  - Igual que antes: solo a quien está conectado, a los 5 minutos y cada 15, y cero escrituras por vuelta.
- **Cómo encender:** con una cuenta de administración, `PUT /datos/admin/despertar-rastreo` con `{"modo":"zonas","zonas":["<zona_id>"]}` para empezar por una ciudad, o `{"modo":"todos"}`. Vale sin publicar: en la vuelta siguiente en la central y cuando se copia la configuración en los estados. `GET` a la misma dirección dice cómo está. Cada cambio queda en `auditoria_admin`. Ojo: un conductor sin ciudad elegida lleva la zona de fábrica del esquema.
- **Cómo apagar:** el mismo `PUT` con `{"modo":"apagado"}`.
- **Qué puede hacer de verdad el aviso (leído en el código de la 0.1.200, sin medir):**
  - Android había cerrado la app: el aviso crea el proceso, la librería restaura la tarea y ESA restauración vuelve a pedir la ubicación y a levantar el servicio, si el conductor dio «Permitir todo el tiempo». Android puede negarse (sin la excepción de batería, o si Google baja la prioridad del aviso).
  - La app sigue viva detrás pero el servicio murió: el aviso NO lo levanta. `rearmarDesdeFondo` ve la tarea registrada y no hace nada más; como mucho manda una posición, si el teléfono tiene una de menos de un minuto. Lo levanta el pulso de 15 minutos. Arreglarlo necesita Driver nueva.
  - Forzar la detención desde los ajustes de Android: el aviso no llega.
- **Qué falta para encenderlo:** teléfono real con la 0.1.200, en línea y con la app cerrada por el sistema: 1) llega el aviso y vuelven la notificación fija y las posiciones seguidas, no una sola; 2) con la app viva detrás y el servicio andando, el aviso no lo corta. Después, una ciudad, medir, y todas.
- **Cómo comprobar:** desde la raíz, `npx vitest run --coverage=false apps/servidor/src/despertarNoApaga.test.ts apps/servidor/src/despertarSinSenal.test.ts apps/servidor/src/configLlegaAlEstado.test.ts`. Vistas en ROJO: sin el filtro de versión, comparando como texto, aceptando la app vacía, encendido de fábrica, sin mirar la ciudad, mandando a desconectados, con ventanas repetidas o antes de los 5 minutos, sin tope y sin copiarse a los estados.
- **Qué NO tocar:** no encenderlo sin la prueba en teléfono real; no bajar `VERSION_DESPERTAR` de la 0.1.200; no comparar versiones como texto; no aceptar teléfonos sin versión; no subir el tope; que `rearmarDesdeFondo` nunca detenga la tarea.
