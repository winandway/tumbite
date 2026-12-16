## C-INICIO-CUENTA-CARGADA · el recorrido de Comida ya no se cae en la selfie (2 dic 2026, Gerencia) — todos los países · Driver y pruebas

- **Qué pasaba:** en las vistas previas, «Recorrido completo de Comida» fallaba a veces en «Tomarme la foto ahora». No era un fallo de producción: ese día doce conductores se conectaron y se tomó una selfie de control en vivo.
- **Causa real (rastro de la vista previa de fase-gerente-equipo):** la prueba deslizaba «Conectarme» antes de que llegaran el estado de la cuenta, lo que le falta y sus papeles. La barra de activación aparecía tarde y empujaba la hoja, así que el arrastre caía en el vacío: no hubo ninguna llamada a `/datos/repartidor/conectar`. Además, el `id` y el celular de cada corrida salían solo de la hora, así que dos corridas del mismo milisegundo podían compartirlos.
- **Qué se hizo (sin subir tiempos de espera):**
  - Driver pinta una marca sin tamaño, `inicio-cuenta-cargada`, cuando ya llegaron el estado, las faltas y los papeles.
  - El recorrido la espera antes de deslizar.
  - `deslizar` no arrastra hasta que el pulgar está quieto (`esperarQuieto`), y eso vale para todos los deslizadores.
  - El `id` y el celular de cada corrida llevan una parte al azar.
  - La vista previa puede repetir el recorrido N veces con «[repetir-recorrido: N]» en el commit, una detrás de otra (en paralelo se roban las ofertas porque comparten la ciudad: así lo probé y nunca falló en la selfie, falló después). Cada repetición lleva su propia vuelta de pruebas, en la base de esa vista previa.
- **Primera tanda de 20 seguidas: 19 de 20 en verde, y la selfie pasó las 20.** La vuelta 10 cayó en el corazón de favoritos, y era un fallo REAL de la app (C-TOQUE-MIENTRAS-CARGA): el toque llegó un segundo después de abrir la pantalla, con la sesión guardada todavía confirmándose. Con `usuario` vacío, la app mandaba a «Entrar» a quien sí tenía la sesión abierta, así que no hubo ningún PUT. Le pasa a cualquier cliente con la red lenta. Pasaba en cuatro lugares: el corazón de la lista, el de la portada (`useFavoritos`) y «Pedido en grupo» del restaurante y de la tienda.
- **Arreglo en la app:** `apps/cliente/src/toqueConCuenta.ts` (`useConCuenta`). Con cuenta, la acción se hace ya; mientras la sesión carga, el toque espera y se hace al llegar la cuenta; sin cuenta de verdad, va a «Entrar». La prueba roja es `toqueConCuenta.test.ts`. El recorrido vuelve a un solo toque, como una persona.
- **Prueba en rojo:** `apps/repartidor/src/inicioCuentaCargada.test.ts`, que falla sin la marca, sin la espera o sin el pulgar quieto.
- **Qué NO tocar:** no quitar la marca ni la espera, ni volver a deslizar sin `esperarQuieto`. Si el recorrido vuelve a fallar en un deslizador, se busca qué llega tarde; nunca se sube el tiempo.
