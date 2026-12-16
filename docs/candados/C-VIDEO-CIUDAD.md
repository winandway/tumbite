## C-VIDEO-CIUDAD · El video de una ciudad, solo para esa ciudad (2 dic 2026, Gerencia) — todos los países

- **Qué se rompió.** Con los videos de Tucaní (f6521185ff), Camila ofrecía «5 $ de regalo para tu primer viaje en Tucaní» a cualquiera que preguntara por Moto (también en Guayana o El Vigía), y la guía pública de Docs «Pedir moto» mostraba el mismo video. Main quedó en rojo (`tono.test.ts`).
- **Qué se hizo.** Cada pieza de una ciudad lleva `ciudad: { zona, nombres }` en `videosPublicados.ts` (las cuatro de Tucaní con Heriberto y las dos de Guayana con Yuswaldo). `videoDeGuia(guia, quien)` y `esParaQuien`: una pieza de ciudad solo sale para quien es de esa zona o nombra la ciudad en lo que escribió (sin tildes ni mayúsculas); sin datos (Docs, la portada), solo las generales. Camila pasa la zona de la persona y su pregunta (`cerebro.ts`).
- **Candado.** `apps/servidor/src/camila/videoCiudad.test.ts` (rojo comprobado) y `tono.test.ts` sin cambios. Una pieza nueva que nombra una ciudad en su título sin `ciudad` pone la prueba en rojo.
- **Qué NO tocar.** No agregar una pieza de ciudad sin su `ciudad`. No llamar `videoDeGuia` con la zona de otra persona.
