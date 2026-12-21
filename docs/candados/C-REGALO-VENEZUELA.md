## C-REGALO-VENEZUELA · Toda ciudad de Venezuela nace con el regalo del conductor encendido (10 dic 2026, orden de Richard) — Venezuela · servidor

- **Qué pidió.** «Todo conductor nuevo de toda Venezuela recibe 5 US$ hasta nuevo aviso», sin que nadie cree el regalo a mano en cada ciudad.
- **Monto vigente: 1 US$ desde el 20 dic 2026 (C-REGALO-CONDUCTOR-VE-UN-DOLAR).**
- **Qué se hizo.** La ciudad creada en el panel nace con el regalo del conductor encendido (entonces 500 centavos, presupuesto 10.000 US$, tope 300 US$ al día, 30 días); las que nacen por guion o semilla lo reciben en la vuelta de cada hora (`regaloConductorVenezuela`). Cuenta como nueva toda cuenta desde la orden (11 dic 04:16 UTC). Queda en la auditoría.
- **Excepción a C-REGALOS-TOPE-ZONA:** solo el conductor y solo Venezuela. Cliente y negocio siguen apagados; el aviso del 80 % sigue.
- **Cómo se detiene.** `config.regalo_conductor_ve` = '0' (las ciudades nuevas dejan de nacer encendidas) y apagar en el panel las que ya están. Una fila apagada nunca se reenciende sola.
- **Prueba.** `apps/servidor/src/regalosCiudadNueva.test.ts`.
