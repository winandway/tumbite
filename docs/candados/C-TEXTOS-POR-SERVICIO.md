## C-TEXTOS-POR-SERVICIO (30 oct 2026) — todos los países

- El formulario de pedir (`apps/cliente/src/viajes/PedirMoto.tsx`) es el mismo para Moto, Carro y Envíos, pero cada uno dice lo suyo: el casco y «un pasajero con mochila» solo en Moto; Carro dice hasta 4 pasajeros (6 en XL); Envíos pregunta «Dónde recogemos el paquete» y «¿A dónde lo llevamos?».
- Lo destapó el repaso en el celular del 30 oct en el sitio de pruebas. Prueba: `e2e/recorrido/mas.spec.ts` («cada servicio dice lo suyo»), rojo comprobado.
