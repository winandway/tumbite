import { useState } from 'react';
import { type Idioma, paradasRecarga, textosRecarga } from '@tumbite/compartido';

export type RecargaVista = {
  botellones: number;
  etapa: string;
  fotoVacios: boolean;
  vaciosEn: string | null;
};

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países. En el panel de Merchant, la tarjeta de una recarga
 * de agua: en qué parada va, «Ya están llenos» solo cuando el repartidor dejó los vacíos, y «No pude
 * recargar» con su motivo (el repartidor se los devuelve al cliente y no se le cobra).
 */
export function RecargaPedido({
  pedidoId,
  estado,
  recarga,
  comercio,
  idioma,
  accion,
}: {
  pedidoId: string;
  estado: string;
  recarga: RecargaVista;
  comercio: string;
  idioma: Idioma;
  accion: (ruta: string, cuerpo?: unknown) => Promise<void>;
}) {
  const t = textosRecarga(idioma);
  const [motivo, setMotivo] = useState('');
  const [pidiendo, setPidiendo] = useState(false);
  const paradas = paradasRecarga(recarga.etapa, estado, idioma, {
    comercio,
    botellones: recarga.botellones,
  });
  return (
    <div className="tarjeta" data-testid="recarga-pedido" style={{ marginTop: 8 }}>
      <strong>
        {t.titulo} · {t.etapa(recarga.etapa, estado) || ''}
      </strong>
      <ol style={{ margin: '8px 0', paddingLeft: 20 }}>
        {paradas.map((p) => (
          <li
            key={p.numero}
            style={{
              color: p.estado === 'pendiente' ? '#666B73' : '#101010',
              fontWeight: p.estado === 'ahora' ? 700 : 400,
            }}
          >
            {p.estado === 'hecha' ? '✓ ' : ''}
            {p.titulo} — <span style={{ color: '#666B73' }}>{p.detalle}</span>
          </li>
        ))}
      </ol>
      {recarga.fotoVacios && recarga.vaciosEn ? (
        <a
          href={`/datos/pedidos/${pedidoId}/recarga/foto/vacios?v=${encodeURIComponent(recarga.vaciosEn)}`}
          target="_blank"
          rel="noreferrer"
        >
          {t.fotoVacios}
        </a>
      ) : null}
      {estado === 'aceptado' &&
      (recarga.etapa === 'ir_cliente' || recarga.etapa === 'vacios_recogidos') ? (
        <p style={{ color: '#666B73', margin: '6px 0 0' }}>{t.vaciosEnCamino}</p>
      ) : null}
      {estado === 'aceptado' && recarga.etapa === 'en_recargadora' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          <strong>{t.vaciosAqui}</strong>
          {pidiendo ? (
            <>
              <input
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder={t.noPudeMotivo}
                aria-label={t.noPudeMotivo}
                maxLength={200}
              />
              <button
                type="button"
                className="boton secundario"
                onClick={() =>
                  void accion(`/datos/restaurante/pedidos/${pedidoId}/recarga/sin-recarga`, {
                    motivo: motivo.trim(),
                  }).then(() => {
                    setPidiendo(false);
                    setMotivo('');
                  })
                }
              >
                {t.noPude}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="boton secundario"
              data-testid="recarga-no-pude"
              onClick={() => setPidiendo(true)}
            >
              {t.noPude}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
