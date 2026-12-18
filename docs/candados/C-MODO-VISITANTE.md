## C-MODO-VISITANTE · la cuenta viaja con la persona: pide o maneja en cualquier estado sin «fuera de su estado» (18 dic 2026, orden de Richard por Gerencia: «una persona se baja del avión en cualquier lugar del mundo, prende la aplicación y ya pidió un carro») — Venezuela y todos · servidor

- **Qué se rompía:** con un estado en su propia base, una cuenta de otro estado que pedía allí recibía el 409 «fuera_de_su_estado» («por ahora los viajes se piden en el estado de tu cuenta»). Un pasajero de Bolívar no podía pedir en Valencia, ni un conductor de Aragua trabajar en Valencia.
- **Causa real:** la petición la atendía siempre la base donde vive la cuenta, y el viaje tiene que nacer en la base del estado donde empieza, que es donde están sus conductores.
- **Qué se hizo:**
  - La entrada (`crearEntrada` en `celdas.ts`) mira dónde pide la persona: el origen al cotizar un viaje (`/datos/viajes/cotizar`) y el restaurante al pedir comida (`/datos/pedidos` y `/datos/grupos`, C-COMIDA-DEL-VISITANTE). Si es otro estado, lleva la cuenta entera a esa base antes de atender: la sesión, el perfil, la identidad, el vehículo y TODO su dinero (`mudarCuenta` en `mudanzaCuenta.ts`).
  - **El conductor NO se muda al conectarse** (Gerencia, 18 dic): recibe la oferta del estado donde está sin mudarse (C-DESPACHO-VISITANTE) y su cuenta viaja al ACEPTAR (`/datos/conductor/operaciones/:id/aceptar` va a la base donde vive esa operación).
  - **Regla de calma** (Gerencia, 18 dic): la cuenta de un conductor se muda como mucho una vez cada `mudanza_calma_horas` (config de la central, 12 por defecto). La central anota cada mudanza en `mudanzas_cuenta`. Dentro de la calma, aceptar en otro estado responde 409 `cuenta_en_calma` con un aviso amable. Referencia: Uber no deja trabajar en dos mercados a la vez y su cambio de ciudad tarda días ([OBS] centro de ayuda de Uber, «Drive in a new city»); aquí es automático, pero sin ir y venir el mismo día. Al pasajero no se le aplica: una persona que llega en avión pide en el acto.
  - **Nada abierto en el origen** (Gerencia, 18 dic): no se muda mientras quede algo que se cierra allí: un viaje o pedido en curso, un cobro retenido en la tarjeta, una liquidación por capturar, una recarga o un retiro por confirmar, o una deuda del pasajero (`ABIERTO_EN_EL_ORIGEN` en `mudanzaCuenta.ts`). La operación nueva espera con un aviso amable y la cuenta se muda cuando eso se cierre.
  - Lo que es del lugar se queda: los viajes y pedidos viejos, los comercios, los tickets. Lo de dinero sigue SOLO a su columna de cuenta (C-DINERO-SIGUE-A-LA-CUENTA). La cuenta misma no es «del lugar» aunque tenga zona.
  - No viajan: las cuentas que manejan un lugar (comercio, Gerente, equipo, agente, flota, franquicia, equipo interno) y las que no son cliente ni conductor. Reciben un aviso claro (en español e inglés, `mensajesEnVisitante.ts`).
  - De quién es una fila lo dice su primera referencia a algo que viaja: un catálogo fijo de la central (el servicio, la zona) nunca decide. Antes, la habilitación de Moto de un conductor (aprobada por el equipo) se quedaba en el origen porque la base listaba primero la referencia al catálogo de servicios, y en la base nueva no podía aceptar («Esta oferta ya no está disponible»).
  - El dinero vive en UNA sola base a la vez: el cobro y la comisión se hacen una vez, sin transacciones entre bases. El detector `dineroAjeno` tiene que dar vacío en todas las bases.
  - Si una petición llega con 401 porque la sesión se mudó, la entrada pregunta a la central sin memoria y repite en la base correcta.
  - El 409 «fuera_de_su_estado» se retiró. `exigirOperacionEnSuEstado` queda como red de último recurso: si la cuenta no alcanzó a mudarse, responde 503 «cuenta_en_camino» («Intenta de nuevo en unos segundos») y el reintento vuelve a pasar por la entrada.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/rutas/modoVisitante.test.ts` (tres estados, pasando por la entrada de verdad):
    1. Una clienta de Bolívar pide en Valencia: el viaje nace en la base de Carabobo, lo ve y lo hace el conductor de Valencia, la comisión sale una sola vez y ningún dinero queda partido.
    2. Una clienta de Carabobo pide en Maracay (Aragua, en la central): su cuenta vuelve a la central y el viaje nace allí.
    3. Un conductor de Aragua se conecta en Valencia: recibe la oferta SIN mudarse; al aceptar viajan su cuenta, su identidad, su vehículo y su saldo, y la comisión sale una vez. Esa noche, en Maracay, aceptar otro viaje responde `cuenta_en_calma`; pasadas las horas de calma, sí puede.
    4. La comida del visitante (C-COMIDA-DEL-VISITANTE).
  - `mudanzaCuenta.test.ts`: «nada abierto en el origen» (cada caso retiene la cuenta y, cerrado, la suelta) y el registro de la calma.
  - En ROJO: con el código de antes, la cotización de Valencia daba «servicio no disponible», aceptar daba 500 y el conductor de Aragua no se podía conectar («tómate la foto de tu cara»).
  - `npx vitest run apps/servidor/src/mudanzaCuenta.test.ts apps/servidor/src/territorios.test.ts`.
- **Qué NO tocar:**
  - Nunca se vuelve a decir «pide en el estado de tu cuenta». Nunca se cobra cruzando dos bases.
  - El estado del lugar sale de la zona del catálogo oficial (`celdaDeZonaConCatalogo`), nunca de lo que diga el teléfono.
  - Límites conocidos, anotados para después (Gerencia: pueden ir después): ver un viaje o pedido viejo desde otra base, el historial que junte todos los estados, el pedido en grupo con personas de varios estados y las entregas de comida para un conductor visitante.
