## C-PIN-OLVIDADO · el Gerente que olvidó su PIN (7 dic 2026) — todos los países

- **Qué es.** En la pantalla del código, «¿Olvidaste tu PIN?» abre el WhatsApp de Divoox. El equipo confirma que es él y en la ficha del Gerente (superadmin, menú de tres puntos) toca «Reiniciar su PIN»: `reiniciarPin` borra el PIN, los fallos y el bloqueo, y cierra sus sesiones. Al entrar crea uno nuevo.
- **Cómo comprobar.** `panelGerente.test.ts`.
- **Qué NO tocar.** El Gerente nunca reinicia su propio PIN solo con el código de WhatsApp: el PIN protege el dinero si le roban el celular.
