# Política de privacidad y línea del chat: sin el país ni el proveedor de inteligencia artificial

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-android-sin-permiso-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web y de camila para quitar el país y la tecnología de la línea del chat de ayuda» (26 dic 2026, hacia las 15:17 UTC). Regla permanente: «esto no se tiene que poner en los contratos. Y que quede como una regla… podría tardar yo 3 días con una API, cambiarla 4 días otra» y «Esa parte de lo de China tiene que quitarlo… las APIs cambian» (26 dic 2026). Y, sobre el botón de Driver, «ese botón nosotros tenemos que quitarlo porque simplemente la persona pide el soporte y ya. Quien le va a atender, le va a atender. Lo importante es darle la respuesta. Estamos enfocados en dar la respuesta, no quien le atiende» (26 dic 2026). Escritas por Richard; las transmitió Gerencia textuales.
Commit: 1fcac60783cc40d6ea5b4a661b9e86c74a796556, 58ba66e8d10e0f6bc0c806747be16dbdd90256d0, 15f13a7aa77aa8e2f4c912f89fb05ceb79f4dcc0, 641fa4928d56de0c18974708a718bc60082d9758

## Qué se cambia

Todos los países, en español y en inglés. Acompaña a `2026-12-26-camila-android-sin-permiso.md`. Candado C-IA-SIN-PAIS-NI-PROVEEDOR.

- `apps/panel/src/sitio/legales.ts`, política de privacidad: se quita el país del proveedor de inteligencia artificial en las doce menciones (verificación, chat, voz, catálogo, carta y lista de proveedores, por dos idiomas). En su lugar dice que puede operar y guardar datos en países distintos, con leyes diferentes, y que podemos cambiar de proveedor. Se conserva que es inteligencia artificial, qué recibe y para qué. Ya no promete por el proveedor («sin identificar a nadie», «solo en ese momento»): dice que puede guardarlo en otros países y usarlo para mejorar su servicio según sus condiciones, y que las revisamos antes de encender un proveedor. Vale para verificación, chat, voz, catálogo, carta y lista de proveedores.
- La misma política separa Android de iPhone: en Divoox Driver para Android el chat lleva la línea; en iPhone y iPad sigue el permiso. Dice qué pasa con quien antes dijo que no (en Android se le contesta con la línea a la vista; en iPhone y iPad su «no» vale) y con las versiones de Android que todavía no traen la línea. El botón «Prefiero que me atienda una persona» queda atribuido solo al chat de la web, donde existe hoy.
- `ChatSoporte.tsx`: a quien ya tiene la marca «solo personas» no le sale la línea. El botón manda además un campo que el servidor ya no lee: hace lo mismo que en main (abre su caso `pide_persona`). Quitar el botón de la web va aparte, en `2026-12-26-web-sin-boton-persona.md`. El texto de la línea cambia (`permisoIaPorPlataforma.ts`, versión `linea-2026-12-26b`): sin país, sin nombrar la tecnología, que la explica la política, y con «según sus condiciones» en vez de «sin identificarte». La marca anterior sigue valiendo.
- `docs/guias.ts`: la guía «Habla con soporte» cuenta lo mismo.
- Pruebas: `legales.test.tsx` y `ChatSoporte.test.tsx` al día; nueva, `iaSinPais.test.ts`.

## Por qué

El proveedor cambia. Un texto legal con su país queda falso el día que cambia.

La segunda parte la decidió Gerencia el 26 dic 2026 (no es cita de Richard): «sin identificarte» era una promesa nuestra sobre lo que hace un tercero.

## Riesgo y consecuencias

- Es un texto legal público y ahora dice menos: ya no nombra el país. El iPhone no cambia aquí.
- La política es más franca: dice sin suavizarlo que el proveedor puede usar lo que recibe, también las fotos de verificación, para mejorar su servicio.
- El permiso de las fotos del catálogo todavía dice «Solo se usa en ese momento»; se corrige en la rama de comercios.
- La política y el servidor van en el mismo tren. Describe la línea de Android antes de que la app que la trae esté en Google Play, y lo dice: las versiones sin línea siguen la regla de antes.

## Cómo se vuelve atrás

Se revierte junto con el cambio de Camila. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política y la línea dejan de nombrar un país que puede cambiar, ya no prometen lo que hará un tercero, explican Android y iPhone por separado y dejan el botón de pedir una persona solo en el chat de la web.
Qué puede romper: es texto legal público que ahora dice menos sobre dónde se guardan los datos; describe Driver para Android antes de que esté en Google Play; la web conserva un campo y un comentario que ya no sirven; y a quien pidió que no usen sus datos con IA deja de mostrarle la línea y el botón.
¿Puede esperar a la 1.0?: No. Es orden de Richard.
