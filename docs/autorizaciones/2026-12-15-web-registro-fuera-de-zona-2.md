# Autorización: web · fase-registro-fuera-de-zona

Módulo: web
Tipo: normal
Aprobó: Gerencia (por orden de Richard, 15 dic 2026)
Cita: «cada rama que ya está en camino y toca módulos congelados (la página de estado toca la web; el registro fuera de zona toca la web y el superadmin) necesita su papel en docs/autorizaciones citando a Richard»
Autor: sesión kyc-robot-repaso (hizo el registro fuera de zona, rama fase-registro-fuera-de-zona)
Commit:

## Qué se cambia

Solo dos archivos de la web pública (fuera de Docs):

- `apps/panel/src/sitio/GerentesZona.tsx`: el formulario de Gerente de Zona toma la ciudad del enlace (`/zone-managers?zona=Novi`) cuando la casilla «Ciudad o zona» está vacía. Nada más cambia en la página.
- `apps/panel/src/sitio/GerentesZona.test.tsx`: la prueba de ese prellenado.

El armazón del superadmin (`apps/panel/src/panel/armazon/**`) NO se toca en esta rama: el menú ya tenía la pantalla en Personas; solo cambió su nombre visible en `apps/panel/src/panel/textos.ts`, que no es parte del armazón. Docs (`sitio/docs`) no está congelado.

## Por qué

Orden de Richard por Gerencia del 15 de diciembre de 2026: quien se registra en una ciudad sin servicio o sin Gerente de Zona recibe las gracias y la invitación a ser el Gerente de Zona de su ciudad. En la web, el botón de la invitación lleva a este formulario y la persona no tiene que volver a escribir su ciudad.

## Riesgo y consecuencias

Si sale mal, la casilla «Ciudad o zona» podría quedar con un texto que la persona no escribió; lo puede borrar y escribir otro. No toca el envío, Turnstile ni el borrador del formulario. No toca dinero.

## Cómo se vuelve atrás

Se revierte el commit de fase-registro-fuera-de-zona que toca `GerentesZona.tsx` y se publica por el tren.
