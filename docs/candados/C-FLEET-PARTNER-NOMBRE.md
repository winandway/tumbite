## C-FLEET-PARTNER-NOMBRE · el programa se llama «Fleet Partner» en todos los idiomas (16 dic 2026, Richard por Gerencia) — todos los países · panel, superadmin, web, Docs, servidor (avisos de Driver, novedad, mensajes) y ayuda interna

- **Qué pidió Richard:** «que aparezca el nombre en el panel de control» y después «me gusta más en inglés. Fleet Partner… Vamos a llamarlo así». Es un nombre propio y no se traduce: también en español («eres Fleet Partner de Divoox», «el Fleet Partner Luis Alfredo», «la flota de tu Fleet Partner»).
- **Qué se rompió:** el programa se mostraba como «Socio de Flota» y «Mi flota» en español y como «My fleet» en inglés: dos nombres distintos para lo mismo.
- **Qué se hizo:**
  - El menú y el título del panel del socio dicen «Fleet Partner»; la sección del superadmin, «Fleet Partners».
  - También usan el nombre la página del enlace en la web, la guía de Docs (y la copia que lee Camila), el aviso de Driver al entrar a la flota, el aviso del 3 %, la novedad, los mensajes de error y la ayuda interna.
  - Dentro de las pantallas se dice «tus conductores» o «tu flota».
  - No cambian la ruta `/panel/fleet` ni los nombres internos (tablas `socios_flota` y `flota_socio`, archivos, rutas `/admin/socios-flota`).
  - Además, «Fleet Partner» dice que los pagos de los conductores los confirma el Gerente de Zona de su ciudad. El socio solo los mira y no tiene ningún botón para confirmar; las rutas de confirmar le responden que no tiene permiso.
- **Cómo comprobar (en ROJO antes del cambio):** `apps/panel/src/panel/nombreFleetPartner.test.ts` (4 pruebas) revisa el texto visible de los archivos del programa: nada de «Socio de Flota», «Mi flota» ni «My fleet», y «Fleet Partner» en los dos idiomas en el menú, Docs, el superadmin, la web y los avisos. En `apps/panel/src/panel/flotaRegimen.test.tsx` están el título en los dos idiomas y la pantalla sin botón para confirmar. `apps/servidor/src/flotaRegimen.test.ts` comprueba que el socio no puede confirmar una recarga.
- **Qué NO tocar:** no traducir el nombre al español; no volver a «Mi flota» ni «My fleet» en el menú; no renombrar la ruta ni las tablas; no darle al socio ningún botón ni ruta para confirmar pagos.
