## C-PASE-DE-UN-USO · Código QR de un solo uso para llevar la cuenta de prueba a un teléfono (26 dic 2026, Richard) — página de progreso, todos los países

**Qué pidió Richard.** Pasar la clave de una cuenta de prueba a un teléfono que no tiene WhatsApp, con un código QR. La página de apps de prueba es pública, así que el código va detrás de la clave del equipo, vence al primer uso y nunca deja una clave a la vista.

**Qué se hizo.** En la página de apps de prueba, cada cuenta tiene el botón «Pasar a un teléfono». Solo aparece después de escribir la clave del equipo.

- El botón pide un pase al servidor de la página (`POST /datos/pase/crear`, con la clave del equipo) y lo pinta como código QR en el navegador (`progreso/qr.js`, la biblioteca empaquetada).
- El código QR lleva una dirección con el pase después de «#». No lleva ni el usuario ni la contraseña, y lo que va después de «#» no viaja al servidor al abrir la página.
- El teléfono abre `progreso/pase.html`, toca «Ver la cuenta» y ahí cambia el pase por la cuenta (`POST /datos/pase/usar`). Se pide con un toque, no al cargar, para que una vista previa del enlace no gaste el código. El pase se quita de la barra de direcciones al cargar.
- El pase vale UNA vez y diez minutos (`MINUTOS_PASE`). Una sola sentencia lo marca usado y devuelve la cuenta: dos teléfonos a la vez no entran los dos.
- En la base (`pases`, en `progreso/schema.sql`) queda solo la huella del pase: ni el pase ni la clave de la cuenta. Hay tope de veinte pases sin usar a la vez (`PASES_VIVOS_MAXIMO`) y lo viejo se borra al crear uno nuevo.

**Pruebas (vistas en rojo).** `scripts/verify/paseDeUnUso.test.mjs`: sin la clave del equipo no se crea; entrega una vez y la segunda no; vencido o inventado no entrega; cuenta inexistente no crea; tope de pases; la página del teléfono pide con un toque y limpia la dirección. Comprobado en vivo el 26 dic: crear, primer uso con cuenta, segundo uso rechazado, sin errores de consola en tamaño de celular.

**Escrituras.** Crear un pase escribe una fila y usarlo actualiza esa fila. Mirar la página no escribe nada.

**Qué NO tocar.**

- No poner el usuario ni la contraseña dentro del código QR ni en la dirección.
- No entregar la cuenta al cargar la página: siempre con el toque.
- No guardar el pase en claro en la base.
- No quitar la clave del equipo de `/datos/pase/crear`.
