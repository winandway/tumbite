import { View } from 'react-native';
import { type Api, type Idioma } from '@tumbite/compartido';
import {
  DK,
  FilaDriver,
  FUENTE,
  ListaDriver,
  Text,
  abrirGrupoZona,
  textosDelGrupo,
  useGrupoZona,
} from '@tumbite/movil';
import { ListaAgentesCerca, useAgentesCerca } from '../grandes/AgentesCerca';
import { type MiGerente, TarjetaGerenteCuenta } from '../grandes/TuGerente';
import { flotaDelConductor, piezasZonaYSoporte } from './piezasZonaYSoporte';

const T = {
  es: {
    titulo: 'Tu zona y soporte',
    flota: (n: string) => `Tu flota: ${n} · Fleet Partner`,
  },
  en: {
    titulo: 'Your zone and support',
    flota: (n: string) => `Your fleet: ${n} · Fleet Partner`,
  },
};

/**
 * C-WHATSAPP-EN-CUENTA (16 dic 2026, orden de Richard por Gerencia) — todos los países · Driver.
 * Sus palabras: «yo no quiero quitar nada… quiero quitar de la pantalla principal… eso se iba para
 * cuenta». El bloque «Tu zona y soporte» de Cuenta reúne todo lo de WhatsApp que antes estaba en el
 * inicio: el grupo de su zona (C-BIENVENIDA-GRUPO-ZONA), quien lo atiende con Llamar y WhatsApp
 * (C-GERENTE-CONTACTO, C-CONTACTO-DE-ATENCION) y los Agentes Divoox de su ciudad (C-AGENTES-CERCA).
 * Cada pieza sale solo si tiene algo; sin ninguna, el bloque no aparece.
 */
export function ZonaYSoporteDriver({
  api,
  idioma,
  miGerente,
  alVerEquipo,
}: {
  api: Api;
  idioma: Idioma;
  miGerente: MiGerente | null;
  /** «Ver todo en Mi equipo ›» de la tarjeta de quien lo atiende. */
  alVerEquipo: () => void;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const grupoZona = useGrupoZona();
  const agentes = useAgentesCerca(api);
  // C-GRUPO-SOPORTE-ZONA: con nombre del grupo, la fila dice ese nombre y «Únete para recibir ayuda…».
  const tz =
    grupoZona.datos?.zona != null
      ? textosDelGrupo(
          { ...grupoZona.datos, ciudad: grupoZona.datos.zona.ciudad },
          idioma,
          'repartidor',
        )
      : null;
  const p = piezasZonaYSoporte({
    grupoUrl: tz ? grupoZona.datos?.grupoUrl : null,
    miGerente,
    agentes: agentes.length,
  });
  // C-FLEET-PARTNER-VISIBLE: la flota va primero; con ella, el bloque se ve aunque no tenga nada más.
  const flota = flotaDelConductor(miGerente);
  if (!p.visible && !flota) return null;
  return (
    <View testID="cuenta-zona-soporte" style={{ gap: 10 }}>
      <Text
        accessibilityRole="header"
        style={{ fontFamily: FUENTE.textoFuerte, fontSize: 13, color: DK.gris, marginTop: 2 }}
      >
        {t.titulo}
      </Text>
      {flota ? (
        <ListaDriver testID="cuenta-lista-flota">
          <FilaDriver
            primera
            icono="car-sport-outline"
            titulo={t.flota(flota)}
            testID="cuenta-tu-flota"
          />
        </ListaDriver>
      ) : null}
      {p.grupo && tz ? (
        <ListaDriver testID="cuenta-lista-grupo-zona">
          <FilaDriver
            primera
            icono="logo-whatsapp"
            colorIcono="#25D366"
            titulo={tz.fila}
            detalle={tz.filaDetalle}
            alTocar={() => abrirGrupoZona(grupoZona.datos?.grupoUrl ?? '')}
            testID="ir-grupo-zona"
          />
        </ListaDriver>
      ) : null}
      {p.gerente ? (
        <TarjetaGerenteCuenta datos={miGerente} idioma={idioma} alVerTodo={alVerEquipo} />
      ) : null}
      {p.agentes ? (
        <ListaAgentesCerca agentes={agentes} idioma={idioma} testID="cuenta-agentes-cerca" />
      ) : null}
    </View>
  );
}
