## C-CONCILIAR-RAPIDA · Las pruebas de conciliación arman UNA base (2 dic 2026, Gerencia) — todos los países

- **Qué pasaba.** `conciliarCon` (en `apps/servidor/src/rutas/diagnostico.test.ts`) armaba una base entera nueva en cada uno de sus 26 usos; en la nube cargada LAN-2 (cuatro llamadas) pasó de los 5 s y frenó la verificación de una rama. Misma familia que C-REGALAR-RAPIDA.
- **Qué se hizo.** Una sola base para todo el bloque; entre casos se borran solo las filas del pedido de prueba `zz-dual`. LAN-2 pasó de segundos a milésimas.
- **Qué NO tocar.** No volver a armar un `mundo` por llamada dentro de una prueba que llama varias veces.
