## C-FLEX-DEVOLUCIONES · La devolución se completa solo con la recepción del centro

- Qué: incidencia con motivo y próxima acción (nunca marca entregado); reintento solo si la empresa lo permite o lo autorizó; lo no entregado pasa a `en_devolucion`; el conductor lo escanea al dejarlo (`traspaso_centro`); una PERSONA con `devoluciones.recibir` confirma (`registrado_centro` o `devuelto`). El cierre exige todo final o traspasado, libera la ocupación una sola vez y guarda el resumen; las recepciones posteriores lo ponen al día.
- Candado: `flexRutas.test.ts` («fallida → reintento… devolución… cierre y liberación»), ruta de 40 paquetes de punta a punta (5 eventos por paquete exactos, una sola ocupación).
