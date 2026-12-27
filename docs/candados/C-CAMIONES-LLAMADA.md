## C-CAMIONES-LLAMADA · el cliente y su conductor contratado se llaman por la app, sin números (26 dic 2026, aprobado por Gerencia con la demostración) — Venezuela, también con el cliente fuera del país · servidor, app del cliente y Driver

- **Qué se hizo:** `apps/servidor/src/camiones/llamada.ts` con su tabla `camiones_llamadas`. Las dos apps usan la misma pantalla de la llamada de los viajes (`LlamadaPorApp`) con la ruta del flete: en «Tu camión» y en «Mis fletes». El chat dice «Desde ahora pueden llamarse por la app» solo si de verdad se puede.
- **Cuándo se puede:** desde que se acepta el acuerdo hasta que el flete queda pagado, con el país encendido en Configuración («Llamada por la app») y sin un bloqueo entre los dos.
- **Cómo comprobar:** `apps/servidor/src/camiones/llamada.test.ts` (siete casos) y `hojaCargas.test.ts` de Driver.
- **Qué NO tocar:** (1) aquí nunca viaja un número, aunque en los viajes del país sí se vea: `telefonoOtro` va siempre vacío; (2) el aviso al cliente va sin `conductorId`, para que abra «Tu camión», donde suena, y no el chat; (3) «Mis fletes» se pone al día cada diez segundos: con treinta, una llamada de 45 segundos casi no suena.
- **Sin medir:** una llamada de verdad entre dos teléfonos.
