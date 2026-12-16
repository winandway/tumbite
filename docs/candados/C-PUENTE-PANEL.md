## C-PUENTE-PANEL — el panel web se abre dentro de la app con la sesión (2 nov 2026) — todos los países

- **Pedido de Richard:** «que no tenga que salir afuera para nada… 100 % nativa la navegación».
- **Qué se hizo:** `POST /datos/cuentas/puente` (con sesión) da un código de un solo uso (60 s, se guarda su hash en `puentes_sesion`); `GET /datos/cuentas/puente/:codigo?a=/ruta` deja la cookie de sesión y lleva a la ruta, solo del propio sitio. En la app, `abrirPanel(api, URL_SERVIDOR, '/panel/...')` abre esa dirección en el visor interno (C-PAGINA-EN-APP). Lo usan Configuración (cliente y menú de cuenta), Ganancias y las opciones de «Más» del restaurante. Stripe, la verificación y los antecedentes del repartidor, y «Olvidé mi contraseña», también se abren dentro.
- **Lo único que sale de la app:** llamar por teléfono, la app de mapas para navegar y WhatsApp (como DoorDash y Uber).
- **Pruebas:** `rutas/puentePanel.test.ts` (una vez, vencido, inventado, nunca afuera) y el tercer caso de `packages/compartido/src/paginaEnApp.test.ts` (en rojo si vuelve un `Linking.openURL` a una página).
