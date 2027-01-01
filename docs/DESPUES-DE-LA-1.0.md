# Después de la 1.0

Lo que puede esperar se anota aquí. No se pierde. No se programa hasta declarar «Divoox estable 1.0».
Se retoma **en orden**, de arriba hacia abajo. Carta: [Dueños de módulo](DUENOS-DE-MODULO.md).

## Cómo se anota

- Se agrega **al final**. No se reordena ni se borra.
- Cada punto lleva: fecha, módulo, qué es, quién lo pidió y dónde está el detalle.
- Cuando se retoma, se marca `[x]`.
- Solo sube antes si Richard escribe «autorizo romper el congelamiento de `<módulo>`».

## La lista

Los primeros puntos salen de la fila de trabajo del 16 de diciembre. Son cosas nuevas, no arreglos. El dueño
de cada módulo puede sacar de aquí lo que resulte ser una emergencia.

1. [ ] 16 dic · `estado` · Página de estado en su propia dirección, fuera de Divoox. Falta la decisión de
       Richard. Detalle: `docs/CENTRO-TRANSPARENCIA-MATRIZ.md`, punto ocho.
2. [ ] 16 dic · `app-divoox`, `app-driver`, `app-merchant` · Láminas de bienvenida al abrir cada app. Pedido de
       Richard del 14 nov. Detalle: `FILA.md`, «BIENVENIDA-1» a «BIENVENIDA-3».
3. [ ] 16 dic · `viajes` · Camioneta de pasajeros, van y camiones: fusionar, publicar y compilar. Orden de
       Richard del 6 dic. Detalle: `FILA.md`, «Camioneta de pasajeros».
4. [ ] 16 dic · `viajes` · Pedir otra carrera para otra persona mientras hay una activa. Detalle: `FILA.md`,
       «Un viaje, un conductor».
5. [ ] 16 dic · `viajes` · Llamar con número oculto fuera de Estados Unidos. Detalle: `FILA.md`, «Radio de
       despacho por tiempo».
6. [ ] 16 dic · `despacho` · Radio por minutos de manejo y pago de la recogida larga. Detalle: `FILA.md`,
       «Radio de despacho por tiempo».
7. [ ] 16 dic · `app-driver` · Partes del rediseño de Driver que la app todavía no tiene. Detalle: `FILA.md`,
       «Rediseño de Divoox Driver».
8. [ ] 16 dic · `app-divoox` · El «Viaje fijo» armado por pasos. Detalle: `FILA.md`, «Formularios por pasos».
9. [ ] 16 dic · `avisos` · Sumar un segundo proveedor de SMS para Venezuela. Detalle: `FILA.md`, «SMS-VE-1».
10. [ ] 16 dic · `flex` · Servicio de logística completo: pagos a conductores de la red, WhatsApp automático y
        conexión con tiendas en línea. Detalle: `FILA.md`, «Divoox Flex, Fase 7».
11. [ ] 16 dic · `publicacion` · Simulador con las pantallas de las apps. Detalle: `FILA.md`, «SIM-5» y «SIM-6».
12. [ ] 17 dic · `despacho` · Viaje directo por código: interruptor por ciudad y por horario, y avisar al
        conductor que tenía el turno de la fila. Detalle: `docs/investigaciones-rea/2026-12-17-viaje-directo-por-codigo.md`, sección 5.1.
13. [x] 24 dic · `camila` · (Richard autorizó construirlo el mismo 24 dic; ver el papel) Camila descubre los problemas repetidos y aprende las soluciones que el equipo ya
        dio por WhatsApp, correo y tickets. Pedido de Richard del 24 dic. El dueño contestó que puede esperar.
        Detalle: `docs/investigaciones-rea/2026-12-24-camila-problemas-repetidos.md`, última sección, y
        `docs/autorizaciones/2026-12-24-camila-problemas.md`.
14. [x] 24 dic · `verificaciones`, `avisos` · (Richard autorizó construirlo el mismo 24 dic: «Autorizo los dos»; candado C-DOCUMENTOS-ESPERANDO) · Aviso por documento de vehículo con más de 48 horas sin decidir
        (al equipo, repetido, y «seguimos revisando» al conductor) y cola con lo más viejo a la vista. Salió
        de la bandeja de problemas repetidos: en producción, diez pólizas de seguro esperaban desde el 14 dic.
        Pedido de Richard del 24 dic («búscale automatización»). Detalle: `docs/candados/C-CAMILA-ATAJOS-REPETIDOS.md`.
15. [ ] 24 dic · `registro` · Decir «usa el último código que te llegó» en la pantalla de confirmar el celular y
        «demasiados intentos» en vez de «ya venció». Mismo origen.
16. [ ] 24 dic · `app-divoox` · Enlace a Divoox Driver dentro de la app de clientes para quien quiere conducir.
        Mismo origen.
17. [ ] 24 dic · `viajes` · Botón de cancelar más visible mientras se busca conductor y aviso de que la búsqueda
        se cierra sola a los diez minutos. Mismo origen.
18. [x] 25 dic · `billetera` · Recibo de cada carga de saldo, motivos «Abono» y «Fiado», deuda del fiado con
        pago y captura, y buscar por celular o placa en «Saldo de conductores». Pedido de Richard del 25 dic,
        caso C-6 de Gerencia. El tesorero contestó que podía esperar; Richard lo autorizó el 26 dic en el chat
        de control y se construyó (C-FIADO-RECIBO). Detalle:
        `docs/autorizaciones/2026-12-25-billetera-recibo-fiado.md`.
19. [ ] 26 dic · `app-driver` · Tarjeta fija «Lo que debes de fiado» y la lista de recibos dentro de Driver. Hoy
        el conductor ve su deuda en el aviso que le llega con cada fiado, pago o anulación (queda en su
        campana) y en el recibo que el equipo le manda. Sale de C-FIADO-RECIBO; pide versión de tienda.
20. [ ] 26 dic · `panel-gerentes` · Que el Gerente de Zona vea, solo de su zona, quién debe fiado y cuánto (sin
        registrar pagos ni fiar). Hoy solo lo ve el equipo con permiso de dinero. Sale de C-FIADO-RECIBO.
21. [ ] 27 dic · `camila` · Juntar en un solo caso los intentos repetidos de la queja de emergencia
        (`idempotency-key`). Módulo congelado: Gerencia no autorizó el papel; tres quejas repetidas molestan,
        pero no ponen a nadie en peligro. Está construido, sin medir, solo en local: rama
        `fase-emergencia-queja-un-toque-27dic`, commit 6b4c6166051. La emergencia del repartidor ya va aparte.
22. [ ] 27 dic · `verificaciones`, `zonas-precios`, `promociones` · Que una zona de ensayo de Venezuela no salga
        en las listas de ciudades ni reciba sola los regalos de una ciudad de verdad. Pedido de Gerencia. Los
        tres dueños contestaron que puede esperar. Hay un borrador con sus pruebas, solo en local: rama
        `fase-zona-prueba-listas-limpia-27dic`, commit c3a9c59d740. Falta que el código de invitación tampoco
        copie esa zona. Mientras tanto, esas zonas se cuidan a mano.
23. [ ] 27 dic · `viajes` y `avisos` · Que el aviso «te está llamando» diga el servicio del viaje. Hoy, en un
        viaje de Carro, la app Divoox instalada abre el viaje correcto con la cabecera de Moto. Son tres toques
        en `apps/servidor/src/rutas/llamadaApp.ts` (`servicio_id` en la consulta, en el tipo y en `datos`).
        Lo pidió Gerencia; los dos dueños (jefe-operaciones y guardia-produccion) contestaron que puede esperar.
        Leído en el código, sin probar en un teléfono. Se reabre con un caso real de un pasajero afectado.
24. [ ] 27 dic · `viajes` · Que «Contestar» sobre una llamada ya colgada entre a la nueva, si la hizo la misma
        cuenta y sigue sonando. Hoy el servidor responde 409; con la red muy lenta la app se rinde antes de
        que llegue la nueva (0 de 2; con red normal, 3 de 3). El dueño (jefe-operaciones) dijo «No, por ahora»
        y Gerencia lo aceptó. Conteo en producción desde el 18 dic: nadie volvió a llamar tras colgar antes
        de 15 segundos. Se reabre con casos reales.
        Borrador probado y SIN empujar: servidor en `fase-llamada-contesta-la-nueva-27dic` (93f4ec6fb0f) y app
        en `fase-llamada-app-cuelga-la-nueva-27dic` (9d0f496dcad). Van juntos: sin la parte de la app, si falla
        el audio la llamada nueva queda «en curso» y quien llama espera sin fin. Antes de subirlo: saltar solo
        si la tocada quedó «colgada» (el borrador solo excluye la rechazada). Flex y Camiones tienen su propia
        ruta con el mismo 409.
25. [ ] 31 dic · `camila` · Que Camila lea el estado real del conductor antes de contestar por su activación.
        Reportado por Gerencia: a un conductor con todo aprobado le dijo que el equipo aún debía revisar sus
        papeles y abrió dos casos (F-A3AB3 y S-5E0B9A). Módulo congelado: solo anotado, sin investigar la causa
        ni medir a cuántos les pasó. Al tomarlo: reproducirlo en rojo con una cuenta aprobada, contestar desde
        la ficha y no abrir caso si no falta nada. Falta que el dueño diga si puede esperar a la 1.0.
26. [ ] 1 ene · `camila` · Que el correo de soporte se atienda en la base del estado de quien escribe, y que las
        soluciones aprobadas antes de una mudanza se sigan leyendo en la central. **Requisito antes de encender
        cualquier estado.** El dueño (revisor-calidad) contestó que puede esperar, porque hoy no hay ninguno
        encendido. Borrador en `borrador-camila-en-su-estado` (807875d6acc). Antes de pedir la firma: el tope diario
        de correos y los errores de correo van a la central; probar por la ruta real el correo de una persona
        de un estado encendido; probar las soluciones (leer, contar uso y fallo) con un estado encendido.
