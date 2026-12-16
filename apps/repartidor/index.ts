// C-TAREA-DEFINIDA-AL-ARRANCAR (15 dic 2026): la entrada de Driver. Cuando Android revive la app sin
// pantalla (al encender el teléfono, tras matarla o con el pulso), Expo Router no evalúa las rutas:
// solo lo hace al dibujar. Visto en el emulador tras reiniciar: «No task registered for key
// expo-task-manager» y ubicaciones entregadas sin ningún «Finished task». Por eso las tareas de
// ubicación (y el registro de expo-task-manager) se cargan aquí, ANTES que Expo Router.
import './src/ubicacionFondo';
import 'expo-router/entry';
