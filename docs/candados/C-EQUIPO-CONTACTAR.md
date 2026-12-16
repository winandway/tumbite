## C-EQUIPO-CONTACTAR · el Gerente encuentra y contacta a su gente desde «Mi equipo» (6 dic 2026, URGENTE, orden de Richard por Gerencia: a Yusbaldo lo llaman pidiendo carros y no sabe cómo contactar a su gente) — todos los países · servidor, Driver (celular y web) y Docs

- **Qué se hizo:**
  - Filtros Todos, Conectados ahora, Carros y Motos, y búsqueda por nombre o placa, sin acentos, espacios ni guiones (`filtrarEquipo`).
  - Cada persona lleva su vehículo (carro o moto, con placa, marca y modelo; nada de sus papeles) y su número con Llamar y WhatsApp a la vista.
  - Un mapa con la gente conectada y libre de su ciudad. Al tocar a alguien salen su nombre, su vehículo y su número. De quien está en un viaje solo se dice «en viaje».
  - A quien está desconectado, el botón «Pedirle que se conecte» le manda el aviso «Hay una carrera esperando cerca de ti».
- **Privacidad (servidor):**
  - `ubicacion` solo llega si la persona está conectada (`barraActivacion.recibiendo`), libre (no en una carrera), en la ciudad del equipo y con una ubicación de los últimos 15 minutos (`ubicacionVisible`).
  - Solo su equipo.
  - `POST /datos/repartidor/mi-equipo/:id/pedir-conexion` responde 404 si la persona no es de su equipo y 409 si ya está conectada. A la misma persona se le pide como mucho una vez cada 30 minutos (429), contado en `avisos_enviados` (tipo `pedir_conexion`): ninguna tabla ni escritura nueva aparte del aviso.
- **Pruebas en rojo:**
  - `clientesGerente.test.ts` (C-EQUIPO-CONTACTAR): vehículo, ubicación solo de conectados y libres, el aviso, los 30 minutos, el 409, y que otro Gerente no puede pedírselo.
  - `equipoDelLider.test.ts`: los filtros y la búsqueda.
- **Candado visual:** `driver-mi-equipo-gente`, con el vehículo, los filtros y el botón. El mapa va sin ubicación en la referencia porque las calles cambiarían la captura.
- **Qué NO tocar:**
  - Nunca la ubicación de alguien desconectado o en viaje.
  - Nunca de otra ciudad ni de otro equipo.
  - Nunca los documentos.
  - Nunca más de un aviso cada 30 minutos a la misma persona.
