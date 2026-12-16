## C-STRIPE-AVISOS-POR-ANTIGUEDAD (6 dic 2026) — todos los países (solo vistas previas, Stripe de prueba)

- **Qué se rompió:** la limpieza de vistas previas (`vista-previa-podar`) quedó en rojo siete vueltas seguidas. Stripe de prueba admite 16 avisos; 3 son de otros servicios de la empresa (nunca se tocan) y 13 eran de ramas vivas con subidas del mismo día. La poda solo soltaba ramas cerradas o quietas más de 24 horas, así que no podía borrar ninguno y quedaban 0 lugares.
- **Causa real:** la regla no tenía salida cuando todas las vistas previas estaban vivas; la alarma era el único resultado posible con muchas ramas en paralelo.
- **Qué se hizo:** `planPodaAvisos` (`scripts/vista-previa/reglas.mjs`), después de la poda normal, suelta los avisos de vistas previas más viejos, de uno en uno, hasta dejar 3 lugares. Nunca el de la rama que se está abriendo, nunca uno de menos de tres horas, nunca uno ajeno. El aviso se rehace en la próxima subida de su rama. La alarma queda solo para cuando todo lo que queda tiene menos de tres horas.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/vistaPreviaAvisos.test.ts` (la prueba del caso del 6 dic sale en rojo sin el arreglo) y `node scripts/vista-previa/vista-previa.mjs podar --ensayo` con las llaves de prueba.
- **Qué NO tocar:** los avisos que no son de `divoox-preview-*` (yadominios, aliramoney) no son de este proyecto.
