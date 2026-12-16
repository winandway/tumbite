## C-DRIVER-MEMORIA-POR-CONDUCTOR · el panel de servicios de cada conductor sale de la memoria corta 30 s (16 dic 2026, Gerencia, emergencia por base saturada) — todos los países · servidor

- **Qué se rompió:** con 69 conductores conectados (16 dic, 16:53-16:54 UTC) la base dio 36 «overloaded» en dos minutos. Cada Driver hace de 5 a 7 llamadas cada 5 segundos, y la más cara es `GET /datos/conductor/panel-servicios`: 15 consultas por llamada, aun con C-DRIVER-LIVIANO.
- **Causa real:** el panel de cada conductor se rearmaba entero en cada sondeo, aunque no hubiera cambiado nada.
- **Qué se hizo:**
  - El panel de cada conductor sale de la memoria corta durante 30 s (`claveDeConductor`, `MS_MEMORIA_CONDUCTOR` en `apps/servidor/src/memoriaCorta.ts`). Así se arma 1 vez de cada 6 sondeos.
  - Cualquier escritura de esa persona lo olvida en el acto (`olvidarConductor`, middleware en `apps/servidor/src/app.ts`). La excepción es su ubicación, que llega cada pocos segundos y no cambia el panel.
  - Conectar o desconectar un servicio devuelve el panel recién leído.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/rutasDriverLivianas.test.ts`, «C-DRIVER-MEMORIA-POR-CONDUCTOR». Con el archivo anterior, el segundo sondeo vuelve a leer la base.
- **Qué NO tocar:**
  - El dinero no va a esta memoria: billetera, saldo-prepago y regalo. La memoria es de cada copia del servidor, y un movimiento que llega a otra copia no la limpiaría.
  - Tampoco van las rutas de Flex, porque traen ofertas con cuenta atrás.
  - Un cambio que hace el equipo sobre el conductor (aprobar un servicio) puede tardar hasta 30 s en verse en su panel.
