## C-IA-SIN-PAIS-NI-PROVEEDOR · ningún texto público dice en qué país está ni cómo se llama el proveedor de inteligencia artificial (26 dic 2026, regla permanente de Richard vía Gerencia) — todos los países · web, política, Driver y ayuda interna

- **Qué se rompió:** la política de privacidad y la línea del chat decían «incluida China». El proveedor puede cambiar en días y el texto legal quedaría falso. Richard: «esto no se tiene que poner en los contratos. Y que quede como una regla… podría tardar yo 3 días con una API, cambiarla 4 días otra» y «Esa parte de lo de China tiene que quitarlo… las APIs cambian».
- **Causa real:** el país del proveedor de hoy se escribió como si fuera fijo, en doce párrafos de la política y en los textos de permiso.
- **Qué se hizo:**
  - Sin país en ninguna mención de la política: chat, fotos de verificación, voz, catálogo, carta y lista de proveedores (secciones 2 y 5, español e inglés). Sigue diciendo lo que es cierto: que es inteligencia artificial, qué recibe, para qué, que puede guardarlo en países distintos y usarlo sin identificar a nadie, y que podemos cambiar de proveedor.
  - La línea del chat (web y Driver para Android) tampoco dice la tecnología: «un proveedor externo procesa automáticamente…». La política explica que es inteligencia artificial, y el enlace «Privacidad» la abre.
- **Lista antes de encender un proveedor nuevo** (también en la ayuda interna «?», guía de Camila; se cumple en minutos):
  1. ¿Qué datos recibe?
  2. ¿Cuánto tiempo los guarda?
  3. ¿Entrena con ellos?
  4. ¿Protege igual que el de hoy y la política sigue siendo cierta? Si no, primero se cambia la política y después se enciende.
  5. ¿Soporte sabe decir quién es y dónde guarda los datos si alguien pregunta? A quien pregunta se le dice la verdad.
- **Excepciones, contadas en la prueba:** el aviso de Driver en iPhone (`textosAvisoIa.ts`), el permiso explícito del chat para iPhone (`camilaChat.ts`) y el permiso de las fotos del catálogo de Merchant (`permisoIaComercio.ts`, que también usa el panel de comercios). Son permisos versionados que las apps publicadas enseñan palabra por palabra: hoy son ciertos y cambiarlos obliga a volver a pedirlos. **Se revisan antes de encender un proveedor nuevo.** En el iPhone los lleva un dictamen propio de Apple.
- **Alcance:** solo proveedores de inteligencia artificial. No toca Stripe, Twilio, los mapas ni las guías de Divoox Flex sobre envíos desde China.
- **No hay pantalla para cambiar de proveedor.** El panel solo enciende o apaga las respuestas y pone el tope de gasto; la llave es una variable del servidor. Por eso el aviso vive en la ayuda interna y aquí.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/panel/src/sitio/iaSinPais.test.ts` recorre los textos de las tres apps, la web, el panel, los paquetes y el servidor, y `legales.test.tsx`. Reponiendo cada fallo, uno por uno, fallan: el país en la política, 4; el país en la línea, 4; la marca del proveedor en la política, 2; la ayuda interna sin la lista, 1.
- **Qué NO tocar:** no nombrar el país ni la marca en un texto público. No quitar de la política «inteligencia artificial», los países distintos ni el uso para mejorar el servicio: es lo que la hace cierta. No sumar una excepción sin su motivo.
