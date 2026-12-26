## C-CARRO-EEUU · Carro en Estados Unidos por la compuerta de país, con su tarifa (26 dic 2026, Richard por Gerencia) — Estados Unidos · servidor y panel

- **Fecha:** 26 dic 2026 · **País:** Estados Unidos · **Pidió:** Richard, por Gerencia, para Novi.
- **Qué pasaba:** no había camino para abrir Carro en una ciudad de Estados Unidos. «Producción por
  país» solo listaba Venezuela y Perú (Estados Unidos estaba bloqueado por código); «zona existente»
  solo abre Moto; y el formulario de abrir ciudad enseñaba siempre la tarifa de Venezuela y obligaba a
  escribir de nuevo el centro y el radio de una zona que ya existía.
- **Qué se hizo:**
  1. Carro en Estados Unidos entra por la MISMA compuerta de pasajeros por país
     (`apps/servidor/src/pasajerosPais.ts`). **Nace cerrada.** Abrirla sigue siendo de una persona del
     equipo, con la confirmación de que lo legal y el seguro de pasajeros de ese país están listos.
     Moto, Envíos y Carga siguen bloqueados por código allá.
  2. Tarifa de mercado de Carro para Estados Unidos (`TARIFA_CARRO_EEUU`, en
     `packages/compartido/src/perfilPasajeros.ts`): 3,00 de banderazo, 0,84 por km (1,35 por milla),
     0,28 por minuto, mínimo 9,00; espera gratis 2 minutos. Ficha con fuentes:
     `docs/investigaciones-rea/2026-12-26-carro-estados-unidos.md`.
  3. El formulario «Abrir en una ciudad» usa la tarifa de mercado del país de la ciudad (solo los
     países con tarifa en dólares: Venezuela y Estados Unidos; la de Perú va en soles y se escribe) y
     tiene el botón «Usar los datos de esta zona», que trae nombre, centro, radio, hora y moneda de una
     zona que ya existe para no cambiarle la cobertura.
- **Cómo comprobar:** `apps/servidor/src/rutas/carroEstadosUnidos.test.ts` (nace cerrada, exige la
  confirmación, abre con la tarifa de Estados Unidos, no abre lo demás, cerrar suspende) y
  `apps/panel/src/panel/SuperMoto.test.tsx` («C-CARRO-EEUU»). Comprobado en rojo: sin Estados Unidos
  en la compuerta fallan las pruebas de abrir y cerrar; sin la tarifa, la ciudad responde «escribe la
  tarifa». 4. Una ciudad que se abre sola en Estados Unidos NO hereda Carro de la ciudad vecina, ni su tarifa ni
  su encendido (`PAISES_PASAJEROS_POR_ESTADO`, `apps/servidor/src/zonasAutomaticas.ts`): allá los
  pasajeros se regulan por estado y cada ciudad la abre una persona. Venezuela sigue heredando como
  antes. Prueba en rojo en `apps/servidor/src/zonasAutomaticas.test.ts`.
- **Qué NO tocar:** la compuerta no se abre desde código ni desde una semilla. No quitar la
  confirmación. No sumar Moto, Envíos ni Carga para Estados Unidos sin su estudio.
- **Antes de abrir la compuerta en producción tiene que cumplirse:**
  1. La orden de Richard, con su confirmación del registro ante el estado y del seguro de pasajeros.
  2. El arreglo **C-DEUDA-TARJETA-NO-DESCUENTA** (rama `fase-deuda-anterior-tarjeta-26dic`) en main y
     publicado. Motivo: con tarjeta, una cancelación anterior del pasajero se marcaba cobrada al terminar
     el viaje y se le descontaba al conductor, aunque a la tarjeta solo se le captura el precio cotizado;
     saltaría con el primer viaje con tarjeta en Estados Unidos. Cómo comprobarlo: que exista
     `docs/candados/C-DEUDA-TARJETA-NO-DESCUENTA.md` en el main publicado.
- **No cubierto (queda dicho a Richard):**
  - Lo que el estado de Michigan publica para una empresa de viajes (Act 345 of 2016): registro ante
    LARA antes de operar, seguro de un millón durante el viaje, antecedentes e historial de manejo del
    conductor cada año, inspección del vehículo y **viajes sin efectivo**. Nada de eso lo decide el
    código: es la confirmación que da la persona al abrir.
  - El perfil de Estados Unidos ofrece efectivo y tarjeta para todos los servicios; no hay todavía una
    regla que quite el efectivo solo en Carro.
  - La compuerta es por país, no por estado: abrirla vale para todo Estados Unidos. Lo que frena otra
    ciudad es que cada una se abre a mano.
  - Sin recargo de aeropuerto ni precio dinámico. La tarifa queda muy por debajo de la referencia en
    viajes al aeropuerto.
  - El minuto de espera y los cargos de cancelación son propuesta nuestra, no dato observado.
- **Ayuda interna «?» (26 dic 2026):** guía `us-car-service` (`apps/servidor/src/ayudaInterna/carroEeuu.ts`),
  con su «?» en «Abrir un servicio de viajes en una ciudad» y en el renglón «US · Carro». Las capturas
  salen de `scripts/recorrido/capturas-carro-eeuu.mjs`. `carroEeuu.test.ts` falla si la tarifa o los
  servicios que se pueden abrir allá cambian y la guía no.
- **Códigos de dos partes (26 dic 2026, Gerencia):** la ciudad que se abre sola nace con código de dos
  partes (US-NOVI, la zona real de Novi) y no se le podía abrir Carro.
  - **Causa real:** el formato de tres partes estaba copiado en el panel y en tres rutas del servidor
    (viajes, comida y zonas), sin mirar cómo nombra sus ciudades `zonasAutomaticas.ts`.
  - **Qué se hizo:** un solo patrón en compartido (`CODIGO_CIUDAD`) y una sola puerta en el servidor
    (`apps/servidor/src/codigoCiudad.ts`): el código corto vale para una ciudad que YA existe; una nueva
    sigue llevando tres partes y, si no, responde 422 sin crear nada. La edad mínima de reparto por estado
    (`edadRepartidor.ts`) toma el estado de la `region` cuando el código no lo trae.
  - **Cómo comprobar:** `carroEstadosUnidos.test.ts` («código de dos partes»), `SuperMoto.test.tsx`
    («US-EJEMPLO»), `edadRepartidor.test.ts`. Vistas en rojo antes del arreglo.
  - **Volver a guardar una ciudad (26 dic 2026, revisión de calidad), todos los países:** el formulario de
    Zonas mandaba siempre «apagada» y la región vacía: guardar de nuevo una ciudad activa la apagaba y le
    borraba el estado, sin avisar. Ahora la ruta conserva las dos si no llegan escritas y el formulario ya
    no manda «apagada». El mensaje de edad nombra el estado también con código corto. Pruebas en rojo:
    `zonaIdioma.test.ts` («no le borra el estado ni la apaga»), `MunicipioZona.test.tsx` y `kyc.test.ts`.
  - **Qué NO tocar:** no volver a escribir el patrón suelto en una pantalla o ruta.
