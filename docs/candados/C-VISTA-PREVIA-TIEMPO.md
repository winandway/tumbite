## C-VISTA-PREVIA-TIEMPO · La vista previa de una rama de viajes cabe en su tiempo (7 dic 2026) — todos los países

- **Qué pasó:** la rama de la cancelación pagada se cortó dos veces a los 90 minutos sin ninguna prueba fallida: por tocar viajes corre además Perú, Carro y las pruebas S, y el recorrido de Comida quedó a la mitad.
- **Qué se hizo:** el trabajo `pruebas` de `.github/workflows/vista-previa-rama.yml` tiene 120 minutos (330 con `[repetir-recorrido:`).
- **Cómo se comprueba:** `apps/servidor/src/vistaPreviaGuion.test.ts` (en rojo con 90).
- **Qué NO tocar:** no bajarlo de 120 sin medir cuánto tarda una rama que corre todos los recorridos.
