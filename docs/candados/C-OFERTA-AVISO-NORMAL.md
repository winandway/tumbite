## C-OFERTA-AVISO-NORMAL · Vuelta atrás de emergencia: la oferta de Driver como aviso normal (27 dic 2026) — todos los países · solo servidor

- **Qué se rompió:** con Driver quitada de recientes y el celular bloqueado, la oferta que pinta Driver (C-OFERTA-SOBRE-BLOQUEO) sale muda: tres de tres en el emulador. Driver quita su propio aviso al abrirse y vuelve el bloqueo antes de que cargue la oferta. El arreglo va en la app.
- **Qué hace esto:** encendido, la oferta va a todo Driver como aviso normal, el de antes del 21 dic 2026. Android no abre Driver, así que nadie quita el aviso.
- **Nace apagado.** Sin la fila, con otro valor o si no se puede leer, nada cambia.
- **Cómo se enciende, sin publicar:** `PUT /datos/admin/oferta-aviso-normal` con `{"encendido": true}`; se apaga con `false`; se mira con `GET`. No tiene pantalla. Pide sesión del equipo con permiso de editar la configuración y queda en `auditoria_admin`.
- **Cuánto tarda (leído en el código, sin medir en producción):** se guarda en la central y se copia a las bases de los estados antes de contestar (`replicarAlInstante`). Desde la respuesta, cada servidor puede usar lo que recordaba hasta 60 segundos. Si esa copia al instante falla en un estado, la repite el reloj en su vuelta de cada minuto: ahí son algo más de dos minutos. La respuesta no dice si la copia falló; repetir el mismo `PUT` la vuelve a intentar.
- **Tiene que estar en `CONFIG_GLOBAL`** (`mudanza.ts`): sin esa línea el panel diría «encendido» y los estados seguirían mudos (lo vio el revisor, 27 dic). El valor lleva la hora del cambio para que encender, apagar y volver a encender seguido no le parezca «sin cambios» a la réplica.
- **Es para todos o para nadie:** el servidor no sabe si quitaron Driver de recientes, y el fallo no depende de la versión de Android.
- **Qué se pierde encendido:** la oferta no se abre encima del bloqueo (hay que poner el PIN) y su aviso no se borra solo al vencer. En la primera edición de Android 16, el aviso normal llega mudo si ya hay otro nuestro en la bandeja (C-AVISO-CON-GRUPO).
- **Alcance:** viajes, envíos, cargas, comida, cliente fijo y viaje directo pasan por el mismo punto (`notificarExpo`). El despertar silencioso no se toca.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/servidor/src/ofertaCanal.test.ts apps/servidor/src/configLlegaAlEstado.test.ts`. Vista en ROJO sin la línea de `CONFIG_GLOBAL`, sin la hora en el valor, con el interruptor sin efecto, sin la memoria de un minuto y sin atrapar el fallo de lectura.
- **SIN MEDIR en teléfono:** que el aviso normal suene entero con Driver quitada de recientes.
- **Qué NO tocar:** no encenderlo de fábrica; si no se puede leer, manda lo de siempre.
