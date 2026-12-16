# Autorización: camila · fase-registro-fuera-de-zona

Módulo: camila
Tipo: normal
Aprobó: Gerencia (por orden de Richard, 15 dic 2026)
Cita: «Docs públicos bilingües con capturas para el formulario»
Autor: sesión kyc-robot-repaso (hizo el registro fuera de zona, rama fase-registro-fuera-de-zona)
Commit:

## Qué se cambia

Solo `apps/servidor/src/camila/docsPublicos.ts`, el archivo GENERADO con `node scripts/camila/generar-docs.mjs` desde las guías públicas de Docs. Suma la guía nueva «Lleva Divoox a tu ciudad: sé su Gerente de Zona» (español e inglés) y pone al día el texto de la guía del contacto de pánico de la zona. No cambia el código de Camila, ni su tono, ni sus reglas, ni su presupuesto.

## Por qué

Richard pidió por Gerencia (15 dic 2026) la guía pública bilingüe del formulario para ser Gerente de Zona. El candado C-CAMILA-CONOCIMIENTO exige que Camila tenga todas las guías públicas al día: sin regenerar el archivo, la verificación no deja pasar y Camila no sabría responder «¿cómo llevo Divoox a mi ciudad?».

## Riesgo y consecuencias

Si sale mal, Camila podría citar una guía con un texto distinto al de Docs. El archivo sale entero del generador y su prueba compara los dos. No toca dinero ni datos de personas.

## Cómo se vuelve atrás

Se revierte el commit de fase-registro-fuera-de-zona y se vuelve a correr el generador; se publica por el tren.
