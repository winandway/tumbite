// Memoria del compilador de Android (C-NO-RESPONDE-ANR, 5 dic 2026).
// Al encender la optimización de código (R8) la plantilla de Expo se queda con 2 GB de memoria y
// la compilación se cae con «OutOfMemoryError: Java heap space» (visto el 5 dic 2026 al compilar la
// app del cliente). R8 necesita más aire: se sube la memoria del proceso de Gradle a 4 GB.
const { withGradleProperties } = require('expo/config-plugins');

const MEMORIA = '-Xmx4096m -XX:MaxMetaspaceSize=1024m';

module.exports = function conMemoria(config) {
  return withGradleProperties(config, (cfg) => {
    cfg.modResults = (cfg.modResults || []).filter(
      (p) => !(p.type === 'property' && p.key === 'org.gradle.jvmargs'),
    );
    cfg.modResults.push({ type: 'property', key: 'org.gradle.jvmargs', value: MEMORIA });
    return cfg;
  });
};
