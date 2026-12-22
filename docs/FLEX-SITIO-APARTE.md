# El panel de empresas de Divoox Flex como sitio aparte (flex.divoox.com)

> Orden de Richard por Gerencia, 22 dic 2026: «ese panel es importante que tenga como su software
> aparte, como en unas carpetas aparte, por cuestiones de seguridad, separarlo».
> Candado: C-DOMINIO-DIVISIONES. Aplica a todos los países.

## Cómo quedó

- **Su propia carpeta y su propio paquete:** `apps/flex` (`@tumbite/flex`). Tiene su Vite, su página,
  su caparazón (`AppFlex.tsx`: sesión, acceso de empresas, invitación del dueño, puerta del celular y el
  panel de la empresa) y sus pantallas (`apps/flex/src/pantallas`). Las piezas comunes (casillas, el
  acceso, el armazón visual) se toman de `apps/panel` y `packages/compartido`.
- **Nada del equipo adentro.** Al armar, la guarda del Vite (`PROHIBIDOS` en `apps/flex/vite.config.ts`)
  frena el armado si entra una pantalla del superadmin, `PanelApp`, Docs o el servidor. Después,
  `scripts/flex/revisar-paquete.mjs` revisa el paquete armado: ninguna ruta del equipo
  (`/datos/admin…`), la API apunta a `https://divoox.com`, la página no se indexa y la pieza del sitio
  no toca base ni almacén. La ayuda interna «?» se cambia por una pieza vacía.
- **La API sigue en divoox.com**, con la misma base. El paquete habla con `https://divoox.com/datos/…`
  (variable `VITE_DATOS_URL`, puesta al armar).
- **La sesión:** la cookie segura de divoox.com viaja con cada llamada (`credentials: include`).
  flex.divoox.com y divoox.com son el mismo sitio para el navegador, así que la cookie `SameSite=Lax`
  pasa. El servidor abre su API (CORS con credenciales) SOLO al origen de `FLEX_SITIO_URL`, y solo si es
  un subdominio conocido de una división (`origenDeDivision`). Sin la variable, la puerta sigue cerrada.
- **La pieza mínima del sitio** (`apps/flex/sitio/_worker.js`): devuelve la página del panel en sus
  direcciones (por ejemplo, la invitación del dueño) y pone cabeceras de seguridad (no se mete en otra
  página, no se indexa). No tiene base, ni claves, ni API.
- **El armado y la rama:** el flujo `flex-build` (`.github/workflows/flex-build.yml`) arma `apps/flex`
  después de cada verificación verde de main y empuja el paquete a la rama `flex-build`.
- **Mientras tanto:** las empresas entran por divoox.com/panel/business, como siempre. flex.divoox.com
  sigue conectado al sitio «tumbite» y rebota a divoox.com (`dominio.js` y `destinoEnDivision`).
- **La mudanza:** el día que el servidor tiene `FLEX_SITIO_URL`, el panel de divoox.com lee
  `GET /datos/v1/flex/sitio` y manda a la empresa a la misma dirección en flex.divoox.com. Tiene freno
  contra un ir y venir (una vuelta por minuto). Las invitaciones nuevas salen con flex.divoox.com.

## Lo que falta: el sí de Richard para el sitio «divoox-flex»

Gerencia le pide el sí a Richard con el nombre exacto **divoox-flex**. Ninguna sesión crea el sitio ni
mueve el dominio sin ese sí. Con el sí, son estos pasos, en este orden (el orden importa: si la
variable se pone antes de mover el dominio, la empresa va y vuelve hasta que el freno la deja en
divoox.com):

1. **Comprobar que la rama existe.** Después de la primera verificación verde de main con este
   cambio, la rama `flex-build` del repositorio `tumbite` tiene `index.html` y `_worker.js`. Si no,
   correr el flujo `flex-build` a mano (Actions → flex-build → Run workflow).
2. **Crear el sitio** en YaDominios Cloud (cuenta de tumbite.com): nombre `divoox-flex`, repositorio
   `tumbite`, rama `flex-build`. No lleva variables ni secretos: todo va dentro del paquete.
   El sitio recibe una base y un almacén vacíos (la plataforma los da a todo sitio con `_worker.js`):
   el panel no los usa nunca.
3. **Probar el sitio en su dirección de pruebas:** `https://divoox-flex.sitios.dev/panel/business`
   abre el acceso de empresas (todavía no entra: la puerta del servidor solo se abre a flex.divoox.com).
4. **Mover el dominio:** quitar `flex.divoox.com` del sitio «tumbite» y conectarlo al sitio
   `divoox-flex`. Esperar a que `https://flex.divoox.com/panel/business` muestre el acceso de empresas
   (ya no rebota a divoox.com).
5. **Turnstile:** en Cloudflare (Turnstile → el widget de divoox.com) agregar el nombre de host
   `flex.divoox.com`. Sin eso, el acceso no deja entrar.
6. **Encender:** en el sitio «tumbite», variable `FLEX_SITIO_URL` = `https://flex.divoox.com`, y
   republicar.
7. **Comprobar en vivo:**
   - `https://divoox.com/datos/v1/flex/sitio` responde `{"sitio":"https://flex.divoox.com"}`;
   - una empresa entra en `https://flex.divoox.com/panel/business` y ve su panel;
   - quien abre `https://divoox.com/panel/business` pasa solo a flex.divoox.com;
   - una invitación nueva del dueño llega con flex.divoox.com.

## Volver atrás

Quitar la variable `FLEX_SITIO_URL` del sitio «tumbite» y republicar. Las empresas vuelven a entrar
por divoox.com/panel/business al instante; el sitio aparte queda sin acceso a la API.

## Qué no tocar

- No poner `FLEX_SITIO_URL` con otro dominio: el servidor no abre la puerta a uno que no sea de una
  división conocida (`DIVISIONES` en `packages/compartido/src/divisiones.ts`).
- No quitar la guarda `PROHIBIDOS` ni el revisor del paquete para que el armado pase.
- No mover el seguimiento (`/track`), la ubicación (`/deliver`) ni la invitación del conductor: son
  páginas de divoox.com.
