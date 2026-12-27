## C-CAMILA-AUDITOR · si lo que se le contestó a la persona sirvió, lo dice un auditor aparte de Camila, con registros que ella no escribe (26 dic 2026, Richard) — todos los países · servidor, panel y ayuda interna

- **Qué faltaba:** nadie medía si una respuesta resolvió algo. Un caso cerrado, un «gracias» o el silencio parecían éxitos.
- **Qué se hizo:** la carpeta `apps/servidor/src/auditor/`, tres tablas (`auditor_asuntos`, `auditor_historial` y `auditor_avance`), la tarea del reloj `auditor_camila` (cada hora, minuto 36), tres rutas en `rutas/auditor.ts` y la pestaña «Auditor» de «Camila · Soporte» (`SuperCamilaAuditor.tsx`), con su guía interna `camila-auditor`. Diseño: `docs/CAMILA-AUDITOR.md`. Papel: `docs/autorizaciones/2026-12-26-camila-auditor.md`.
- **Qué NO tocar (cada punto tiene su prueba):**
  1. El silencio termina siempre en «Sin evidencia suficiente», también con el caso cerrado. «Gracias» no confirma.
  2. Una señal confirma solo si es posterior a la última respuesta, está dentro del plazo, es nueva y es de la cuenta enlazada. Si la misma señal ya ocurrió entre el primer mensaje y la última respuesta, no es nueva. Donde no hay historia o constancia, no se sabe.
  3. Ningún archivo de `camila/` nombra las tablas ni la carpeta del auditor. El auditor escribe solo en sus tres tablas, desde un único archivo (`escrituras.ts`) con sus nombres enteros, y no importa nada de fuera de su carpeta. No llama a ningún modelo.
  4. `auditor_historial` solo crece: el disparador `auditor_historial_solo_agregar` impide cambiar una fila. Borrar sí se puede, porque se va con la cuenta.
  5. La evidencia es clase de señal, tabla y hora. Nunca el texto de la persona, su nombre ni su contacto.
  6. Sin cambios, cero escrituras. Una vuelta llena cabe en `PRESUPUESTO_AUDITOR`, que es lo que la tarea declara al reloj.
  7. El número y su lista salen de la misma condición (`donde` en `lecturas.ts`), con la ciudad de quien mira y sin las cuentas de prueba.
  8. Cuentan todos los temas del asunto. Con uno confirmado y otro sin saber, «Parcialmente resuelto».
  9. «Ya quedó» es una lista corta de frases enteras (`YA_QUEDO` en `temas.ts`). No se cambia por una regla amplia.
  10. Una aprobación vale solo si consta que antes no estaba aprobado (`auditoria_admin` para documentos, `vehiculo_revisiones` para vehículos). Un bloqueo levantado, solo si no queda otro. Una oferta, solo si la vio o la contestó.
  11. Entrar a la cuenta y actualizar la app no tienen señal: sus tablas no guardan historia.
  12. El avance (`auditor_avance`) sube solo cuando la vuelta terminó entera. Cada base tiene el suyo y no se muda.
  13. La respuesta del resumen tiene la forma que la entrada sabe sumar entre bases (`totales`, `faltan`, filas con `clave`, una fila por base en `bases`), y el interruptor está en `CONFIG_GLOBAL`. Al mudar un estado, los mensajes, los casos y los asuntos van con la ficha (`DE_LA_FICHA` en `mudanza.ts`).
  14. Si cambia una regla, sube `VERSION_REGLAS`: dos cifras de reglas distintas no se comparan.
- **Lo que no puede saber:** los temas sin señal (precios, requisitos, ciudades, trato, entrar con código o contraseña, actualizar la app) y quien escribe sin cuenta enlazada. El tema y el «sigue igual» se reconocen por palabras y su acierto no se midió a mano. «Confirmado» no prueba que Camila lo causó. La pantalla dice las tres cosas.
- **Cómo comprobar:** `apps/servidor/src/auditor/auditor.test.ts` (las doce pruebas del diseño, numeradas), `devueltos.test.ts` (lo que devolvió el revisor), `todasLasBases.test.ts` y `rutas/colasDeTodosLosEstados.test.ts` (varias bases y mudanza), `apps/panel/src/panel/SuperCamilaAuditor.test.tsx` y el recorrido `e2e/recorrido/camila-auditor.spec.ts`. Las pruebas se escribieron antes que el arreglo, en sus propios commits, para verlas en rojo en la nube.
- **Cómo se apaga:** «Apagar el auditor» en la pestaña. Lo ya medido se queda y Camila sigue igual.
