# Web pública de Divoox · qué se guarda de una carga publicada en Camiones, en la política de privacidad

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-camiones-privacidad-27dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de base, comun, app-divoox, app-driver, avisos, publicidad, registro, superadmin-armazon, superadmin-pantallas, web, docs y publicacion para construir Camiones, y ordeno cambiar el candado de los ocho íconos para que el cuarto cuadro sea Camiones y el de anuncios para permitir el banner «Contrata camiones» en el carrusel» — escrito por Richard en el chat de control de Gerencia el 26 de diciembre de 2026, a las 19:52 UTC. Gerencia confirmó el 27 de diciembre que cubre este párrafo, y solo lo de Camiones en la política.
Commit: c3e6d42fb24, 9cb7ddc3ade, 0494336168e

## Qué se cambia

`apps/panel/src/sitio/legales.ts` y su prueba. Un punto nuevo en la política de privacidad, en español e inglés: qué se guarda de una carga publicada, qué conductores la pueden ver antes de que el cliente contrate, si les llega por correo, qué datos no ven, qué se borra al borrar la cuenta, qué se conserva sin el nombre y qué queda en los avisos ya recibidos. La fecha de la política pasa al 27 de diciembre. Ningún otro renglón cambia.

## Por qué

El auditor de tiendas lo exige para enviar la versión de Divoox con Camiones a Google Play. La política ya contaba el chat, las fotos del camión y los documentos del viaje, pero no la carga misma, y Camiones está encendido en Venezuela desde hoy.

## Riesgo y consecuencias

Es solo texto. El riesgo es que diga algo que el código no hace, y por eso se comparó campo por campo con la tabla `camiones_cargas`, con lo que recibe Driver (`GET /conductor/camiones/cargas` y su chat) y con `borrarCuenta.ts`. El conductor recibe el nombre de pila y los lugares como los escribió el cliente; no recibe el punto del mapa, el apellido, el teléfono ni el correo.

## Cómo se vuelve atrás

Revertir el commit por el tren, alrededor de una hora. No toca datos, cobros ni pantallas de las apps.

## Respuesta del dueño

Contesta: revisor-calidad
Revisado (27 de diciembre de 2026, agente revisor como dueño del módulo web): 5d86ec6da872baa7716c5b37a6474df8195967e2.
Qué gana: la política de privacidad cuenta qué se guarda de una carga publicada en Camiones, quién la ve, qué llega por correo y qué se borra y qué se conserva al borrar la cuenta. Cumple los dos cambios que pidió el auditor de tiendas.
Qué puede romper: ninguna función, dato ni cobro, porque solo cambia texto público y su prueba. El riesgo es que la política deje de ser cierta si cambia lo que se comparte con el conductor, el correo de cargas, el borrado de cuenta o el plazo de 30 días de los avisos.
¿Puede esperar a la 1.0?: no. Camiones ya está encendido en Venezuela y el auditor exige este texto para enviar la versión.

## Firma

Firma de Gerencia (Control, 27 dic 2026): FIRMO el párrafo de la carga publicada en la política de privacidad, en español e inglés. Leí el texto y lo comparé con el código en 8d09bc50c1b: lo que recibe el conductor en su lista, la regla de quién la ve, el correo solo a quien lo confirmó, lo que limpia el borrado de cuenta y la limpieza de avisos a los 30 días. La frase de Richard del 26 dic a las 19:52 UTC nombra web y cubre solo este párrafo de Camiones.

Gerencia firmó por adelantado la punta con los dos cambios del auditor (0494336168e), con tres condiciones: que nada más cambie, que el revisor apruebe la punta nueva y que el auditor confirme. Las tres se cumplieron: el revisor aprobó 5d86ec6da87 y el auditor dio el texto por aprobado con esos dos cambios, según lo pasó la sesión de Driver.
