## C-FLEX-VENCIMIENTO · Las ofertas vencen solas, en el reloj existente

- Qué: `vencerOfertasFlex` (`flex/automatizacion.ts`) dentro de `TAREAS_RELOJ` (`flex_ofertas`, crítica). Reutiliza `volverABorrador` (clave + `guardaClave`): si el conductor acepta en el mismo instante, gana uno solo. Auditoría `ruta.oferta_vencida` con actor sistema; avisos a la empresa y al conductor. `flex_ofertas_por_vencer` avisa a 10 minutos, una vez.
- No tocar: no hay un segundo reloj. Candado: `flexFase3.test.ts` (vencimiento, carrera y «las tareas de Flex van en el reloj existente»).
