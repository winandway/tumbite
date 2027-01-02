## C-CAMION-CIUDAD-BASE · Un camión desconectado cuenta en su ciudad base; conectado, donde está, sin perder las cargas de su base (1 ene 2027, Gerencia, visto en producción) — Venezuela · servidor, panel y Docs

- **Qué se rompió:** un camionero de El Vigía se desconectó de viaje cerca de Barquisimeto. Desde ese momento dejó de contar en El Vigía y salía en Barquisimeto: los clientes de su ciudad no lo veían y sus cargas no le llegaban.
- **Causa real:** `repartidores.zona_id` no es la ciudad del conductor: la mueve el GPS al conectarse (`POST /datos/repartidor/conectar` y la posición) y ahí se queda al desconectarse. Camiones la leía como si fuera la base. La base es `zona_base_id`.
- **Qué se hizo:** una sola pieza, `apps/servidor/src/camiones/ciudad.ts`. `SQL_CIUDAD_BASE`: la base; sin ella, la ciudad de la cuenta y, de última, la de la ficha (el mismo orden que usa la conexión al llenarla). `SQL_CIUDAD_CAMION`: la única ciudad donde se cuenta y se ve (conectado de verdad, donde está; si no, su base). `sqlEsSuCiudad(zona)`: le tocan las cargas de ahí, por su base o por estar ahí. La usan:
  - `anillos.ts`: a quién le llega una carga (recogida, cercanía y destino) y cuántos camiones hay por ciudad.
  - `comun.ts` y `cliente.ts`: la lista de una ciudad, la ficha, la foto y cuántos avisados son «de fuera» al cambiar la ciudad de una carga.
  - `conductor.ts`: la lista de cargas de Driver (las de su base y las de donde está) y si Camiones está abierto para él (basta una de las dos).
  - `equipo.ts`: el número de camiones por ciudad del panel.
  - `papelesCamion.ts`: la hora del aviso del ROTC.
  - `lados.ts`: sin ciudad en la cuenta, el lado (prueba o real) lo dice la base antes que la ficha.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/camiones/ciudadBase.test.ts`, diez casos; los principales, por la ruta de conexión de verdad. Con el código viejo fallan los diez; con cada archivo viejo por separado falla al menos uno.
- **Qué NO tocar:** en `apps/servidor/src/camiones/` no leer `d.zona_id` suelto como ciudad del camión. No cambiar la escritura de la conexión: Moto, Carro y comida sí despachan por donde está el conductor. «Conectado» es `SQL_CONECTADO_REAL`: sin señal, el camión cuenta en su base.
