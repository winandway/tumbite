# Prueba: carga nueva de Camiones con Divoox Driver cerrada del todo

> Estado: **corrida el 26 de diciembre de 2026** en un emulador de Android 16, salvo el bloque E.
> No medido: iPhone, teléfono real, otros Android, y el tramo del servidor al servicio de avisos (la vista
> previa va sin esa llave; el mismo aviso se reenvió desde la Mac, solo al emulador).

## Resultado

Segundos contados desde el envío al servicio de avisos.

| Caso                                                    | Llegó       | Segundos  | Sonó    | Al tocarla |
| ------------------------------------------------------- | ----------- | --------- | ------- | ---------- |
| Deslizada fuera, sin proceso                            | Sí          | 0,4       | Una vez | Esa carga  |
| Segundo plano                                           | Sí          | 0,2       | Una vez | Esa carga  |
| Segundo plano, segunda carga con la primera sin atender | Sí          | 0,3       | **No**  | No se tocó |
| Bloqueada, sin proceso, sin avisos pendientes           | Sí          | 0,6       | Una vez | Esa carga  |
| Bloqueada, conectado, sin avisos pendientes             | Sí          | 0,5       | Una vez | No se tocó |
| Bloqueada, con avisos de Driver sin atender (dos veces) | Sí          | 0,4 y 0,5 | **No**  | Esa carga  |
| Avisos apagados en el teléfono                          | No (normal) | –         | –       | –          |

- La hoja sale al abrir sin tocar el aviso, al conectarse (después de la hoja de la batería) y con los
  avisos apagados. Al cerrar y reabrir no repite. El precio enviado llegó al servidor.
- Perdidas: la que tomó otro camión salió bien. La vencida no se vio en pantalla: solo tiene pruebas.
- Bloque E (en medio de un viaje): sin correr. Solo tiene pruebas automáticas.

**Lo que salió mal**

1. Con un aviso normal de Driver sin atender, el siguiente llega mudo, también en el canal de ofertas de
   viaje. Causa sin confirmar. La pieza es de la sesión de Driver y se le pasó por Gerencia.
2. El teclado tapaba «Enviar mi precio» con una sola carga. Arreglado con pruebas
   (`apps/repartidor/src/camiones/FondoHoja.tsx`), **sin volver a verlo en el emulador**.
3. Una perdida que quedaba abajo se daba por vista. Arreglado con pruebas, también sin volver a verlo.

Venezuela. Rama `fase-camiones-clasificados`. Se corre contra la vista previa de la rama, nunca contra
producción.

## Qué tiene que quedar demostrado

1. Con Driver cerrada del todo (deslizada fuera de recientes), la notificación de carga nueva **llega**.
2. **Suena una vez** (canal «pedidos», prioridad alta), no en bucle, y se ve arriba y en la pantalla
   bloqueada.
3. Al tocarla, Driver arranca en frío y **abre esa carga**, no el inicio ni otra carga.
4. Al abrir Driver sin tocar la notificación, **salta la hoja «Cargas para tu camión»** con esa carga.
5. Si la carga ya la tomó otro camión o venció, sale en «Mientras estabas desconectado», sin botones.
6. Con los avisos del teléfono apagados no llega notificación, pero la hoja salta igual al abrir.

## Preparación

1. Vista previa de la rama en verde: `node scripts/vista-previa/vista-previa.mjs abrir fase-camiones-clasificados`
   (o el flujo `vista-previa-rama` en GitHub). Anotar su dirección.
2. En la vista previa, encender Camiones en la ciudad de pruebas de Venezuela (panel → Países y
   servicios → Camiones).
3. Compilar Driver para Android con el perfil de pruebas, apuntando a esa vista previa:
   `node scripts/tiendas/compilar.mjs repartidor android pruebas` (ver `docs/VISTAS-PREVIAS-POR-RAMA.md`
   para la variable de la dirección). La notificación necesita la compilación con la firma oficial y los
   servicios de Google; con la de depuración no llega.
4. Emulador propio, con servicios de Google Play: AVD `telefono_pruebas`, `-port 5556`, y
   `ANDROID_SERIAL=emulator-5556` en cada comando. No usar el `emulator-5554`, que es de otras sesiones.
5. Cuentas: un conductor de prueba de Venezuela con un camión de carga **aprobado** y visible en
   Camiones, con saldo prepago, y un cliente de prueba. Salen de la puerta de diagnóstico del sitio de
   pruebas (`docs/GUIA-CUENTAS-DE-PRUEBA.md`).
6. Entrar a Driver con el conductor, aceptar el permiso de notificaciones y comprobar en la ficha del
   conductor (panel) que su teléfono quedó registrado para avisos.

## Pasos

### A. Driver cerrada, avisos encendidos

1. En el emulador: abrir recientes y deslizar Driver fuera. Comprobar que no queda proceso:
   `adb shell pidof <paquete de Driver>` no devuelve nada.
2. Empezar a grabar: `adb shell screenrecord /sdcard/camiones-cerrada.mp4` (y, para el sonido, grabar la
   pantalla de la Mac con audio, porque `screenrecord` no lo guarda).
3. Como el cliente, publicar una carga en la ciudad de pruebas (desde la app web de la vista previa o por
   la ruta `POST /datos/camiones/cargas`). Anotar la hora exacta y el id de la carga.
4. Mirar el emulador sin tocarlo. Anotar: ¿llegó?, ¿a los cuántos segundos?, ¿sonó?, ¿cuántas veces?,
   ¿apareció arriba?
5. Bloquear la pantalla (`adb shell input keyevent 26`) y publicar una segunda carga. Anotar si se ve en
   la pantalla bloqueada y si suena.
6. Desbloquear y tocar la **primera** notificación. Anotar qué pantalla abre y qué carga muestra.
7. Leer el registro del sistema de esos minutos: `adb logcat -d | grep -i -E "fcm|firebase|notification|expo"`
   y guardarlo.

### B. Abrir sin tocar la notificación

1. Cerrar Driver del todo otra vez. Publicar una tercera carga.
2. Descartar la notificación sin tocarla. Abrir Driver desde su ícono.
3. Anotar: ¿salta la hoja «Cargas para tu camión»?, ¿cuántas tarjetas?, ¿cada una con ruta, kilos, día y
   un solo campo de precio? Escribir un precio y enviar: ¿queda enviada y no vuelve a saltar?

### C. Las que perdió

1. Cerrar Driver. Publicar una carga y, con **otro** conductor de prueba, contestarla y hacer que el
   cliente lo contrate. Publicar otra con el día de hoy y cerrarla como cliente.
2. Abrir Driver. Anotar si salen las dos bajo «Mientras estabas desconectado», con «ya la tomó otro
   camión» y «ya venció», sin botones, y con la línea de ánimo.
3. Cerrar y abrir Driver otra vez: no deben volver a salir.

### D. Avisos apagados

1. En el emulador, apagar las notificaciones de Driver en los ajustes del sistema. Cerrar Driver.
2. Publicar una carga. Comprobar que **no** llega notificación.
3. Abrir Driver: la hoja debe saltar igual. Si el conductor tiene el correo confirmado, comprobar en el
   registro de correos de la vista previa que salió el correo (y que **no** sale a uno sin confirmar).

### E. En medio de un viaje

1. Con un viaje de prueba en curso en Driver, publicar una carga. La hoja **no** debe saltar encima del
   viaje. Tocar la notificación tampoco debe abrir Camiones encima.
2. Terminar el viaje: la hoja salta entonces.

## Qué se entrega

- El video de cada bloque, cortado, y una tabla con la hora de publicación y la hora de llegada.
- El registro del sistema.
- El veredicto por punto: **medido y pasa**, **medido y falla** (con qué se vio), o **no se pudo medir**.
- Si falla el punto 1, 2 o 3, arreglarlo entra en este mismo trabajo. Los huecos conocidos del arranque
  en frío están en la pieza de avisos compartida por las apps (la notificación que abrió la app no se
  limpia; hay un instante sin escuchar; los permisos salen antes que la carga) y los lleva la sesión de
  Driver.
- En iPhone no se prueba aquí: el simulador no recibe notificaciones reales y la App Store la lleva otra
  sesión. Queda como «no medido».

> **Decidido (27 dic 2026 UTC):** el segundo aviso mudo de Android 16 queda como límite de esta versión. La
> pieza por datos de la oferta de viaje no sirve para una carga. Detalle en `docs/SIMULACION-CAMIONES.md`.
