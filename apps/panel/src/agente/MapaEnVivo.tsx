import type { Idioma } from '@tumbite/compartido';
import { MapaEnVivoGerente } from '../panel/OperacionCiudad';
import '../panel/armazon/armazon.css';
import '../panel/diseno/diseno.css';

/**
 * C-MAPA-VIVO-GERENTE (8 dic 2026, Richard: «igual, hermosa como está», solo para mirar) — todos los
 * países. La pestaña «Mapa» del panel del Gerente de Zona: la MISMA pantalla «Operación de ciudad» del
 * superadmin (no una copia), dentro de la caja de diseño del panel de operaciones. Se carga aparte (el
 * panel del Gerente no baja el mapa ni la tabla hasta que la abre).
 */
export default function MapaEnVivo({ idioma }: { idioma: Idioma }) {
  return (
    <div className="pd pd-incrustado">
      <div className="pd-contenido">
        <MapaEnVivoGerente idioma={idioma} />
      </div>
    </div>
  );
}
