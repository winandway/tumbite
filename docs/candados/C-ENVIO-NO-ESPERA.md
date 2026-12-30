## C-ENVIO-NO-ESPERA · Driver no deja la ubicación guardada cuando ya puede enviarla (30 dic 2026, emergencia ordenada por Richard) — todos los países · Driver Android

- **Qué se rompió:** con el motor nativo para todos (C-MOTOR-UNICO) bajaron los cortes, pero siguieron. El servicio vive en primer plano y el GPS lee, y aun así pasan minutos sin que el servidor guarde una posición. Muchas vuelven a los pocos segundos de llegar un aviso del servidor.
- **Causa:** [MEDIDO] servicio vivo y lecturas seguidas durante el corte, y regreso tras el aviso. [INFERIDO, no probado] el teléfono le corta la red a la app detrás y el aviso se la devuelve un rato. Nuestro código empeoraba eso de tres formas: libre esperaba hasta dos minutos entre reintentos; al llegar un aviso con el servicio vivo no hacía nada; y las fallas de conexión y los 200 sin guardar no se contaban, así que el corte llegaba sin pistas.
- **Qué se hizo:**
  - El reintento llega como mucho a 30 segundos, con o sin viaje.
  - Al llegar un aviso DE DATOS (una oferta o el silencioso de C-DESPERTAR-NO-APAGA) con Driver detrás, el servicio vivo manda ya lo guardado, sin esperar la pausa ni al GPS, y además pide una posición fresca. La oferta suena siempre primero.
  - Cada envío espera hasta 10 segundos (eran 6; el motor de siempre daba 9).
  - El reloj de vida cuenta desde la edad de la posición: un GPS que repite una posición vieja ya no parece vivo.
  - El corte trae cuántos envíos fallaron por conexión (`sinRed`) y cuántos 200 no guardaron (`vieja`, `acuse`). La causa «internet» sigue saliendo solo si Android dice que no hay red.
- **Cómo comprobar (vistas en ROJO antes del arreglo):** `bash scripts/rastreo-nativo/casos-kotlin.sh --todo` y `npx vitest run --coverage=false apps/repartidor/src/servicioRevive.test.ts packages/compartido/src/rastreoNativo`.
- **Límite medido:** un aviso VISIBLE (con título) no ejecuta nada de Driver: lo pinta Android. El de «Abre Divoox Driver» no saca un envío por sí solo.
- **Al compilar para la tienda:** `DIVOOX_CUADRO_BATERIA=0`. Sin eso el paquete pide la exención directa de batería, que el auditor no deja pasar; la 0.1.239 salió sin ella.
- **Qué NO tocar:** no volver a subir el tope del reintento; no esperar al GPS para mandar lo guardado cuando llega un aviso; no meter nada antes de que suene la oferta; no quitar las cuentas de fallos.
- **Medido en el emulador (sitio de pruebas, red cortada 165 s solo a Driver):** la 0.1.239 tardó 201 s en volver después de recuperar la red, con el GPS leyendo todo el tiempo; con el arreglo, entre 7 y 25 s, y 6 s con un aviso de datos. Se repite con `cmd connectivity set-chain3-enabled true` y `set-package-networking-enabled false <paquete>`.
- **Sin medir al escribirlo:** teléfonos reales. Se mide comparando cortes por hora conectada contra la versión anterior.
- **Sigue en C-RESCATE-GPS (30 dic):** qué pasa cuando la posición es vieja de verdad, la suscripción que ya no se quita en cada fallo y la red sin salida o bloqueada. `RedLocal.kt` seguía pidiendo el corte de seis segundos y daba rojo; ahora comprueba los diez de aquí.
