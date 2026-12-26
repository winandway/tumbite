# Camila: atender con la cuenta delante por WhatsApp, correo y web, sin pedir permiso de IA

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-sin-permiso-26dic)
Ordenó: Richard
Cita: «Elimina esa … de firma, de acepta, no acepta… Esto no es un permiso que se le pide a la gente. Esto es obligatorio… quita esa … de regla. Pensé que ya lo habías hecho.» y «autorizo romper el congelamiento de camila para quitar el permiso de IA, el aprendizaje y que lo reporto abra un caso» (escritas por Richard en el chat de control de Gerencia el 26 dic 2026, la segunda hacia las 04:29 UTC; las transmitió Gerencia textuales). Este papel cubre solo la parte de quitar el permiso de IA.
Commit:

## Qué se cambia

Todos los países. Candado C-CAMILA-SOPORTE-SIN-PERMISO.

- Por WhatsApp, por correo y en el chat de la web, Camila contesta con el modelo y con la cuenta de quien está identificado, haya contestado lo que haya contestado sobre la IA. Identificado quiere decir: celular de WhatsApp confirmado en una sola cuenta, correo confirmado, o sesión abierta.
- Dentro de las apps no cambia nada: el permiso explícito sigue, y lo escrito ahí sin permiso no sale al proveedor desde ningún canal. No hay que compilar apps.
- Se cierra un fallo de privacidad: el WhatsApp se unía a la cuenta por un celular sin confirmar. Ahora se comprueba en cada mensaje; con dos cuentas confirmadas no se une a ninguna.
- Tres datos los escribe el código y no van al proveedor (condición del dueño del módulo, adoptada por Gerencia): dónde va su viaje en curso, qué documento le falta o se le pidió de nuevo, y si su cuenta está activa o en pausa. Archivo nuevo `camila/datoDeSuCuenta.ts`.
- También dejan de mirar el permiso: la retoma de casos, la respuesta del equipo, la categoría de los casos abiertos en la web y la segunda revisión de Gerencia (`consultaRevision.ts` y `segundaRevision.ts`, fuera del módulo). `whatsappEntrante.ts` (fuera del módulo): la palabra BAJA vale para toda cuenta con ese número, esté o no confirmado.
- `POST /datos/camila/permiso-ia` desde la web contesta bien y no guarda nada; desde la app, igual que antes.
- No hay tabla, columna ni índice nuevo, ni llamadas nuevas al modelo.
- Pruebas: de las 99 de `sinPermisoWhatsappCorreo.test.ts` (casos contados uno por uno), 28 se conservan iguales, 71 se reescriben (afirmaban la regla que Richard revocó, o su comprobación dependía de ella) y ninguna se retira; hoy son 105. Fuera de ese archivo se reescriben 2 de `chatWebSinMuro`, 2 de `permisoIaChat`, 1 de `correoEntrante`, 1 de `ticketsCamila` y 1 de `whatsappEntrante`, y en `segundaRevision` los 2 casos «con un “no” no sale» pasan a afirmar que sí sale. Dos juegos de datos de prueba (`whatsappEntrante`, `gerenteContacto`) ahora confirman el celular. Prueba nueva: `soporteSinPermiso.test.ts`, 37 casos, vista en rojo freno por freno (detalle en el candado). Ninguna se saltó.

## Por qué

En una semana, de 211 personas con cuenta que escribieron por WhatsApp o correo, a 121 se les contestó sin ver su cuenta. Quien pregunta por su viaje o por su documento recibía una respuesta general. Richard ya lo había ordenado el 23 dic y quedó a medias.

## Riesgo y consecuencias

- **Tiendas:** el dictamen del auditor de tiendas del 23 dic puso como condición que los datos de la cuenta fueran al proveedor por WhatsApp y correo solo con el permiso vigente dado en la app (Apple 5.1.2(i)). Este cambio la retira por orden de Richard. Son canales de fuera de la app, pero la cuenta se crea en la app: si Apple lo mira así, puede pedir explicaciones. La política de privacidad lo dice con todas las letras.
- También alcanza a quien ya había dicho que no, y a quien la política anterior le decía otra cosa. No se le avisa aparte.
- Quien no tiene su celular confirmado deja de ver su cuenta por WhatsApp hasta confirmarlo en la app, tampoco manda documentos por ahí, y no se le escribe a ese número (la bienvenida le llega por la app o por correo). En la última semana fueron 12 de 210 personas con cuenta. Hay 7 números confirmados en dos cuentas: tampoco se unen a ninguna.
- El dato que escribe el código contesta solo ese tema: si un correo trae además otra pregunta y el modelo pidió el dato, la otra no va en esa respuesta.
- Más gasto de modelo por mensaje (ahora lleva la ficha), dentro del mismo tope diario. No toca dinero, saldos ni cobros.

## Cómo se vuelve atrás

Se revierte el cambio en un tren. No hay nada que deshacer en la base: los permisos guardados no se tocaron. Al revertir vuelve también la política anterior, que está en el papel del módulo web.

## Respuesta del dueño

PENDIENTE_DUENO
