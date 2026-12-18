/**
 * C-BASE-CARGA (18 dic 2026, orden de Richard: «tiramos tres mensajitos, unas seis o siete personas los
 * responden y se cae nuestro sistema») — todos los países · servidor.
 *
 * Un aviso al celular despierta al conductor: muchos abren Driver en los segundos siguientes, y cada
 * apertura son decenas de peticiones a la base. El 18 dic, una prueba de timbre a 130 conductores hizo
 * que unos 20 abrieran la app en el mismo minuto y la base rechazó durante 40 segundos.
 *
 * Toda tarea que avisa a MUCHOS conductores a la vez (avisos generales, prueba de timbre, agente de
 * oferta) manda como mucho `TOPE_DESPERTAR_POR_MINUTO` por vuelta del reloj. Mil conductores tardan
 * media hora en recibirlo; la base no se entera.
 */
export const TOPE_DESPERTAR_POR_MINUTO = 30;
