## C-DIRECCION-OTRO-PAIS · una dirección de otro país se encuentra escribiendo el país (1 dic 2026, revisión de Apple 5.6) — todos los países · servidor

- **Qué se rompió:** con la ubicación de la persona dentro de una ciudad, Google buscaba solo en el país de esa ciudad. Desde Novi, «Avenida Bolívar, El Vigía, Venezuela» daba solo calles de EE. UU.: el revisor de Apple no podía llegar a los servicios de Venezuela que las notas le pedían ver.
- **Causa:** `includedRegionCodes` con el país de la ciudad (C-DESTINO-TABULADOR) más el sesgo de 30 km, sin salida para otro país.
- **Qué se hizo:** `paisEnElTexto` reconoce el país escrito (Venezuela, Colombia, Perú, México, Estados Unidos, con o sin tilde) y busca en ese país sin el sesgo de la ciudad. Si en su país Google no da nada (ni el tabulador), se repite la búsqueda en todo el mundo. «KM 9» en El Vigía sigue igual.
- **Cómo se comprueba:** `apps/servidor/src/rutas/lugaresOtroPais.test.ts` (en rojo sin el arreglo: 2 de 4).
- **Qué NO tocar:** no quitar la restricción por país de C-DESTINO-TABULADOR; la búsqueda mundial es solo el respaldo cuando no hay nada.
