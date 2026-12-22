## C-DOMINIO-DIVISIONES · Divoox Flex vive en su subdominio, flex.divoox.com, con una sola pieza que dice el dominio de cada división (21 dic 2026, Richard por Gerencia) — todos los países · servidor, panel de empresas, página pública de Flex, Docs y API

- **Qué faltaba:** Flex es una división de Divoox y Richard la quiere en su propio subdominio, para entregarle la cuenta a la importadora de China en flex.divoox.com.
- **Qué se hizo:**
  - **Dominio:** flex.divoox.com quedó conectado el 21 dic 2026 al sitio de producción `tumbite` de YaDominios Cloud, con la herramienta `conectar_dominio` y la llave del sitio. Solo escribe el registro del subdominio en la zona de divoox.com, sin tocar el dominio principal ni su correo. HTTPS automático.
  - **La pieza:** `packages/compartido/src/divisiones.ts` (`DIVISIONES`, `divisionDeHost`, `sitioDeDivision`, `destinoEnDivision`, `enlaceDivision`) es lo ÚNICO que dice qué dominio tiene cada división y qué páginas viven ahí.
  - **En el subdominio:** la raíz lleva a la página de Flex (`/` → `/flex`, `/es` → `/es/flex`). Ahí mismo abren `/flex`, `/panel/business` (y todo `/panel`), `/track`, `/deliver/…` y `/driver/join/…`. Cualquier otra página pasa a divoox.com con la misma ruta (302). Lo hace el servidor (`app.ts`, después de C-DOMINIO-DIVOOX) y, por si la plataforma sirve una página sin pasar por él, el salto del navegador `apps/panel/public/dominio.js`, con la misma lista.
  - La API (`/datos`), las fotos (`/media`) y los archivos no se mueven nunca. La sesión es una cookie del mismo sitio: entrar en flex.divoox.com deja la sesión en flex.divoox.com.
  - **Sigue vivo:** divoox.com/panel/business y divoox.com/flex funcionan igual que antes, para quien ya tiene el enlace.
  - **Enlaces:** en producción (cuando el sitio es divoox.com), la invitación al dueño, la de los miembros, la del conductor, el seguimiento y «confirma dónde recibes» salen con flex.divoox.com (`sitioFlex` en `flex/empresas.ts`, `avisosFlex.ts`, `ubicacion.ts`). En pruebas, vistas previas y la computadora se quedan en su propio sitio. Los botones de la página pública de Flex llevan al subdominio desde divoox.com (`EnlaceFlex` en `sitio/Flex.tsx`).
  - Docs («Primeros pasos con Divoox Flex») y la guía de la API dicen flex.divoox.com.
- **Cómo comprobar (vista en ROJO):**
  - `packages/compartido/src/divisiones.test.ts`.
  - `apps/servidor/src/dominio.test.ts` «C-DOMINIO-DIVISIONES» falla si se quita la redirección del servidor.
  - `apps/servidor/src/flex/altaEmpresa.test.ts`: el enlace del dueño en producción.
  - En vivo: `curl -I https://flex.divoox.com/` da 302 a `/flex`; `https://flex.divoox.com/panel/business` da 200.
- **Qué NO tocar:** no mandar a divoox.com las rutas de Flex del subdominio. No mover `/datos` ni `/media`. No poner el subdominio en enlaces armados fuera de producción, porque mandaría gente de pruebas a producción. No borrar el dominio del sitio. Una división nueva se agrega en `DIVISIONES` y en `dominio.js`, nunca con condiciones sueltas.
