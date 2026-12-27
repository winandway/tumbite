## C-CAMILA-AUDITOR · si lo que se le contestó a la persona sirvió, lo dice un auditor aparte de Camila, con registros que ella no escribe (26 dic 2026, Richard) — todos los países · servidor, panel y ayuda interna

- **Qué faltaba:** nadie medía si una respuesta resolvió algo. Un caso cerrado, un «gracias» o el silencio parecían éxitos.
- **Qué se hizo:** la carpeta `apps/servidor/src/auditor/`, dos tablas (`auditor_asuntos` y `auditor_historial`), la tarea del reloj `auditor_camila` (cada hora, minuto 36), tres rutas en `rutas/auditor.ts` y la pestaña «Auditor» de «Camila · Soporte» (`SuperCamilaAuditor.tsx`), con su guía interna `camila-auditor`. Diseño: `docs/CAMILA-AUDITOR.md`. Papel: `docs/autorizaciones/2026-12-26-camila-auditor.md`.
- **Qué NO tocar (cada punto tiene su prueba):**
  1. El silencio termina siempre en «Sin evidencia suficiente», también con el caso cerrado. «Gracias» no confirma.
  2. Una señal confirma solo si es posterior a la última respuesta, está dentro del plazo, es nueva y es de la cuenta enlazada. Donde no hay historia, no se sabe.
  3. Ningún archivo de `camila/` nombra las tablas ni la carpeta del auditor. El auditor escribe solo en sus dos tablas y no importa nada de fuera de su carpeta. No llama a ningún modelo.
  4. `auditor_historial` solo crece: el disparador `auditor_historial_solo_agregar` impide cambiar una fila. Borrar sí se puede, porque se va con la cuenta.
  5. La evidencia es clase de señal, tabla y hora. Nunca el texto de la persona, su nombre ni su contacto.
  6. Sin cambios, cero escrituras. Una vuelta llena cabe en `PRESUPUESTO_AUDITOR`, que es lo que la tarea declara al reloj.
  7. El número y su lista salen de la misma condición (`donde` en `lecturas.ts`), con la ciudad de quien mira y sin las cuentas de prueba.
  8. Si cambia una regla, sube `VERSION_REGLAS`: dos cifras de reglas distintas no se comparan.
- **Lo que no puede saber:** los temas sin señal (precios, requisitos, ciudades, trato) y quien escribe sin cuenta enlazada. El tema y el «sigue igual» se reconocen por palabras y su acierto no se midió a mano. «Confirmado» no prueba que Camila lo causó. La pantalla dice las tres cosas.
- **Cómo comprobar:** `apps/servidor/src/auditor/auditor.test.ts` (las doce pruebas del diseño, numeradas), `apps/panel/src/panel/SuperCamilaAuditor.test.tsx` y el recorrido `e2e/recorrido/camila-auditor.spec.ts`. Las pruebas se escribieron antes que el arreglo, en su propio commit, para verlas en rojo en la nube.
- **Cómo se apaga:** «Apagar el auditor» en la pestaña. Lo ya medido se queda y Camila sigue igual.
