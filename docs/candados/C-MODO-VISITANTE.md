## C-MODO-VISITANTE · la cuenta viaja con la persona: pide o maneja en cualquier estado sin «fuera de su estado» (18 dic 2026, orden de Richard por Gerencia: «una persona se baja del avión en cualquier lugar del mundo, prende la aplicación y ya pidió un carro») — Venezuela y todos · servidor

- **Qué se rompía:** con un estado en su propia base, una cuenta de otro estado que pedía allí recibía el 409 «fuera_de_su_estado» («por ahora los viajes se piden en el estado de tu cuenta»). Un pasajero de Bolívar no podía pedir en Valencia, ni un conductor de Aragua trabajar en Valencia.
- **Causa real:** la petición la atendía siempre la base donde vive la cuenta, y el viaje tiene que nacer en la base del estado donde empieza, que es donde están sus conductores.
- **Qué se hizo:**
  - La entrada (`crearEntrada` en `celdas.ts`) mira dónde está la persona al cotizar un viaje (`/datos/viajes/cotizar`, el origen) o al conectarse un conductor (`/datos/repartidor/conectar`, su posición). Si es otro estado, lleva la cuenta entera a esa base antes de atender: la sesión, el perfil, la identidad, el vehículo y TODO su dinero (`mudarCuenta` en `mudanzaCuenta.ts`).
  - Lo que es del lugar se queda: los viajes y pedidos viejos, los comercios, los tickets. Lo de dinero sigue SOLO a su columna de cuenta (C-DINERO-SIGUE-A-LA-CUENTA). La cuenta misma no es «del lugar» aunque tenga zona.
  - No viajan: las cuentas que manejan un lugar (comercio, Gerente, equipo, agente, flota, franquicia, equipo interno), las que no son cliente ni conductor, y las que tienen un viaje o pedido en curso. Reciben un aviso claro (en español e inglés, `mensajesEnVisitante.ts`).
  - El dinero vive en UNA sola base a la vez: el cobro y la comisión se hacen una vez, sin transacciones entre bases. El detector `dineroAjeno` tiene que dar vacío en todas las bases.
  - Si una petición llega con 401 porque la sesión se mudó, la entrada pregunta a la central sin memoria y repite en la base correcta.
  - El 409 «fuera_de_su_estado» se retiró. `exigirOperacionEnSuEstado` queda como red de último recurso: si la cuenta no alcanzó a mudarse, responde 503 «cuenta_en_camino» («Intenta de nuevo en unos segundos») y el reintento vuelve a pasar por la entrada.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/rutas/modoVisitante.test.ts` (tres estados, pasando por la entrada de verdad):
    1. Una clienta de Bolívar pide en Valencia: el viaje nace en la base de Carabobo, lo ve y lo hace el conductor de Valencia, la comisión sale una sola vez y ningún dinero queda partido.
    2. Una clienta de Carabobo pide en Maracay (Aragua, en la central): su cuenta vuelve a la central y el viaje nace allí.
    3. Un conductor de Aragua se conecta en Valencia: su cuenta, su identidad, su vehículo y su saldo viajan, y recibe la oferta de Valencia.
  - En ROJO: con el código de antes, la cotización de Valencia daba «servicio no disponible», aceptar daba 500 y el conductor de Aragua no se podía conectar («tómate la foto de tu cara»).
  - `npx vitest run apps/servidor/src/mudanzaCuenta.test.ts apps/servidor/src/territorios.test.ts`.
- **Qué NO tocar:**
  - Nunca se vuelve a decir «pide en el estado de tu cuenta». Nunca se cobra cruzando dos bases.
  - El estado del lugar sale de la zona del catálogo oficial (`celdaDeZonaConCatalogo`), nunca de lo que diga el teléfono.
  - Límites conocidos, anotados para después: la comida de un visitante (el catálogo con sesión todavía no se enruta a la base de la zona), ver un viaje viejo desde otra base y el historial que junte todos los estados.
