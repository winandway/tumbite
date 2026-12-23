## C-CAMILA-IA-SIN-PREGUNTAR · por WhatsApp y por correo Camila contesta con la IA sin pedir permiso; lo de dentro de las apps no se mezcla (23 dic 2026, orden de Richard vía Gerencia) — todos los países · servidor y política

- **Qué pasaba:** quien nunca contestó el permiso de IA recibía por WhatsApp solo reglas fijas («no entendí», un traspaso), aunque Camila sabía contestarle. Richard: «no tenemos necesidad de estarle preguntando a nadie si firmó, si no firmó… todo el que nos pregunte cosas le vamos a responder con la IA».
- **Causa real:** `cerebro.ts` cortaba el modelo por WhatsApp sin un «sí» guardado, y un «sí» con un texto anterior contaba como «no tiene permiso». Aparte, el permiso era uno solo para todos los sitios: un «sí» de la web abría la IA en el chat de Driver y en los casos abiertos desde una app, y contestar por correo mandaba al proveedor el hilo entero, también lo escrito dentro de la app sin permiso.
- **Qué se hizo:**
  - **WhatsApp y correo:** modelo para todos, sin aviso, sin línea y sin pregunta. No se escribe `permiso_ia`: no lo necesitan. Nunca contestó y «sí» vencido por versión cuentan igual.
  - **El «no» guardado se respeta** en los dos (también el del aviso de Driver, y el de un visitante de la web, que va con él al confirmar su correo): reglas, respuestas aprobadas y guías, sin modelo, y el equipo para lo demás. Antes el correo lo ignoraba.
  - **Dos permisos en la ficha** (`camila/memoria.ts`): `permiso_ia` (la web) y `permiso_app` (dentro de las apps: el explícito dado en la app o el aviso de Driver). El explícito se guarda con su sitio: `explicito-<versión>/app` o `/web`. Quien decide si la petición es de una app es la cabecera `x-tumbite-app` (`desdeLaApp.ts`), no lo que diga el mensaje.
  - **Lo que recibe el modelo** (`canalesParaElModelo`): WhatsApp, correo y mensajes de texto siempre; la web y la app, solo con el permiso de cada una. Vale para el historial, el reporte de un fallo y los casos que se retoman; el resumen no viaja si la persona escribió en un canal que no puede salir. Los mensajes seguidos de WhatsApp se juntan solo con los de WhatsApp.
  - **Casos (tickets):** uno abierto desde una app nunca va al modelo. Uno de la web, con sesión y con el permiso de la web, solo para elegir la categoría (el texto sale del código).
  - **El tope del día** (C-CAMILA-TOPE) no cambia: al alcanzarse sigue el camino sin IA y el equipo recibe un aviso.
  - **Política de privacidad (es/en):** dice qué hace cada canal (secciones 2, 4 y la de WhatsApp), los casos, el «no» y cómo pedir una persona. Sin marcas de IA. Dos cosas que hay que decir siempre: las fotos de registro que Camila pide por WhatsApp SÍ se guardan y pasan por la revisión de documentos; y el chat de una página de divoox.com abierta desde una app es el de la web, con su línea (hasta que la app de iPhone pida el «sí» explícito ahí).
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/camila/sinPermisoWhatsappCorreo.test.ts` (13 pruebas; con el código anterior fallan ocho de las once primeras; y abriendo a propósito el canal de la app en `canalesParaElModelo`, falla la de lo escrito en la app). `apps/panel/src/sitio/legales.test.tsx`, bloque C-CAMILA-IA-SIN-PREGUNTAR.
- **Qué NO tocar:**
  - No volver a pedir permiso, ni poner un aviso o una línea, por WhatsApp o por correo.
  - No guardar un «sí» por haber escrito por WhatsApp o por correo.
  - No aceptar dentro de las apps un «sí» de la web, ni mandar al proveedor lo escrito en la app desde otro canal: Apple exige el permiso explícito y Google Play el aviso y el consentimiento dentro de la app.
  - No usar el modelo con quien dijo que no.
  - Camila sigue sin anunciarse como IA y dice la verdad si se lo preguntan (C-CAMILA-SIN-AVISO).
