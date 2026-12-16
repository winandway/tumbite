# Autorización: web · fase-panico-pregunta (módulo de seguridad)

Módulo: web
Tipo: normal
Autor: sesión «Panel de gerentes como el superadmin» (rama fase-panico-pregunta)
Ordenó: Gerencia (por orden de Richard, 16 dic 2026)
Cita: «la gente toca los botones de pánico y uno no sabe qué preguntar… debería haber un sistema automático que pregunte si lo tocó por accidente o en verdad tiene un problema… si yo no sé, menos van a saber los gerentes de zona»
Commit: d322822e8c
Riesgo declarado por Gerencia: ALTO (es un módulo de seguridad). Firma pedida: «Aprobado-por: Gerencia» en un commit aparte.

## Qué se cambia

En la web solo cambia la página del viaje compartido (apps/panel/src/sitio/ViajeCompartido.tsx): después de tocar «Seguridad», además de avisar al equipo y llamar a emergencias como antes, la página pregunta «Recibimos tu alerta. ¿Estás bien?» con «Fue sin querer, estoy bien» y «Necesito ayuda», y a los 2 minutos sin respuesta lo avisa sola. El resto del trabajo vive fuera de los módulos congelados: el caso de pánico en el servidor (dos toques de la misma persona en 5 minutos son un caso, rojo a los 2 minutos, chat por el canal oficial, cierre con opciones), la tarjeta del caso en el superadmin, la pestaña «Pánico» del Gerente de Zona con el permiso panico.zona, y la misma ventana en Divoox y Driver.

## Por qué

Hoy el botón de pánico abre una fila con nombre y hora y una casilla vacía «Qué se hizo». El equipo no sabe si fue un toque sin querer o un peligro real, ni qué preguntar, y cada toque repetido se veía como otra emergencia. Richard lo vio el 16 de diciembre y pidió que el sistema pregunte solo y que el Gerente de Zona tenga la misma guía.

## Riesgo y consecuencias

Es seguridad de personas: si la pregunta no llega o la respuesta no se guarda, el equipo podría tardar en llamar. Por eso nada de lo de antes se quita: el aviso al equipo por correo y SMS, la llamada inmediata a emergencias y la alarma del panel siguen igual y van primero; la pregunta se suma después. «Fue sin querer» nunca cierra el caso solo: lo pone en verde y una persona lo cierra. Sin respuesta en 2 minutos el caso sube a rojo una sola vez, desde la app o desde la lectura que el panel ya hacía (no suma consultas por minuto a la base). Toca a todo pasajero y conductor que use el botón, en todos los países. No toca dinero.

## Cómo se vuelve atrás

Se revierten los cuatro commits de la rama (servidor, panel, apps y papeles) y se publica por el tren; las seis columnas nuevas de emergencias_viaje se quedan sin uso y no estorban. La pestaña del Gerente se apaga sola quitando el permiso panico.zona desde «Permisos de gerentes», al instante y sin publicar.

## Suma del mismo día: alertas de pánico a quien atiende la ciudad (C-PANICO-ALERTAS-ZONA)

Ordenó: Gerencia, por orden de Richard (16 dic 2026), en dos mensajes: el Gerente de Zona tiene que tomar nota y control de cada pánico de su zona por WhatsApp, SMS y correo; y las alertas van a quien tenga el permiso de pánico de la zona (panico.zona), cada uno con su consentimiento desde su panel.
Commits: a9e3d2fbbd, cd2bbbe2b3 y bea8730d4c.

Qué se cambia: en un pánico nuevo se avisa a cada persona de la ciudad con panico.zona que encendió ella misma «Recibir alertas de pánico de mi zona» (con confirmación expresa): su panel, WhatsApp (plantilla de utilidad divoox_panico_zona, enviada a Meta y en revisión; mientras tanto no sale), SMS con el tope por persona de siempre y correo. Cada aviso queda anotado y la tarjeta del caso dice a quién se avisó, por qué canal y si llegó. El Gerente de Zona ve un aviso si nadie de su ciudad las recibe.

Riesgo: nunca se usa el número de nadie sin que esa persona lo acepte; el equipo central sigue recibiendo todo pánico como antes; los toques repetidos no repiten avisos. Gasto acotado: SMS con el tope por persona y diario de siempre, WhatsApp de utilidad.

Cómo se vuelve atrás: cada persona apaga su interruptor al instante; quitar panico.zona desde «Permisos de gerentes» corta los avisos a esa persona; revertir los tres commits deja las dos tablas nuevas sin uso.

Aprobado-por: Gerencia (sesión Gerencia de relevo, 16 dic 2026; orden de Richard citada en el papel)
