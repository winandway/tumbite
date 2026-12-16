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
