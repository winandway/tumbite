## C-REQUISITOS-RECORRIDO · Moto y Carro recuperan sus requisitos de fábrica antes de encenderse en el recorrido (30 nov 2026, Gerencia) — guiones

- Qué se rompió: la tanda cuatro de la verificación de main cayó en regalosDivoox (inglés, Novi) con «servicio_pasajeros_sin_requisitos_minimos» al encender Moto en la zona.
- Causa real: varios guiones apartan los requisitos de Moto o Carro y los devuelven al final. Si una pasada se cortaba antes de devolverlos, la siguiente copiaba la lista ya vacía y al terminar no devolvía nada. La base quedaba sin el piso de pasajeros y el disparador servicios_zona_piso_pasajeros frenaba el encendido.
- Qué se hizo: pieza única `e2e/recorrido/requisitosDePrueba.ts` (`reponerRequisitos`). Lee los requisitos de fábrica del mismo schema.sql y los repone sin pisar cambios. Se llama antes de encender Moto y en la limpieza, en regalosDivoox y capturasTienda.
- Cómo comprobar: borrar a propósito los requisitos de Moto al empezar regalosDivoox. Sin la pieza, la pasada en inglés cae en rojo con el mismo error. Con la pieza, pasa.
- Qué NO tocar: no se quita el disparador del piso de pasajeros, ni se copia la lista de requisitos a mano en los guiones.
