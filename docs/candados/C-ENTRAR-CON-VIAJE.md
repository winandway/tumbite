## C-ENTRAR-CON-VIAJE: entrar con un viaje en curso lleva al viaje, no a una pantalla en blanco (27 dic 2026) — todos los países · app Divoox

- **Qué se rompió:** al entrar con un viaje en curso, la pantalla quedaba en blanco (4 de 4 en el emulador con 948b048ba0e); se salía con «atrás» o reabriendo.
- **Causa:** la portada, que sigue montada debajo de «Entrar», abre el viaje encima (`useVolverAlViaje`). Después contesta la puerta del celular y `DespuesDeEntrar` hacía un «atrás» global: quitaba el viaje y dejaba «Entrar», que con sesión no pinta nada. Desde 6db4a8f9591 (4 dic), cuando ese «atrás» empezó a esperar a la puerta; va en la 0.1.112.
- **Qué se hizo:** `apps/cliente/src/app/sign-in.tsx` se quita a sí misma de la pila (con su llave), esté o no encima otra pantalla. Vale para todas las formas de entrar y para la variante «solo viajes», que usa la misma pantalla. Driver y Merchant no lo tienen: entran en una sola pantalla.
- **Prueba:** `apps/cliente/src/entrarConViaje.test.ts`, con la pantalla, el gancho y la pila de pantallas de verdad. En rojo con el código anterior: queda `[portada, Entrar]` en vez de `[portada, viaje]`.
- **Falta comprobar:** en un teléfono o emulador, que Android quite sin parpadeo la pantalla de debajo.
- **No tocar:** no volver a usar `router.back()` para cerrar «Entrar» después de esperar algo: quita la pantalla de encima, que ya puede ser otra.
