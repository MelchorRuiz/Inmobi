import { useState, useEffect } from 'react';
import casa1 from '../assets/Inicio.png';
import './PropiedadCard.css';

export default function PropiedadCard({
  propiedad,
  onActionClick,
  onEditClick,
}) {
  const {
    id,
    titulo,
    estado,
    tipoEstadoClass,
    precio,
    ubicacion,
    banios,
    mediosBanios,
    superficie,
    visitas,
    imagen,
    imagenes = [],
    sinFoto = false,
    accionPrincipal,
    badgeIA,
    amenidades = [],
  } = propiedad;

  const [expandedAmenities, setExpandedAmenities] = useState(false);
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  const gallery =
    Array.isArray(imagenes) && imagenes.length > 0
      ? imagenes
      : [imagen || casa1];

  useEffect(() => {
    setActiveImgIdx(0);
  }, [id, gallery.length]);

  const safeIdx = activeImgIdx < gallery.length ? activeImgIdx : 0;
  const currentImg = gallery[safeIdx] || casa1;
  const hasMultipleImages = gallery.length > 1;

  const handlePrevImg = (e) => {
    e.stopPropagation();
    setActiveImgIdx((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  };

  const handleNextImg = (e) => {
    e.stopPropagation();
    setActiveImgIdx((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
  };

  const visibleAmenities = expandedAmenities
    ? amenidades
    : amenidades.slice(0, 3);
  const extraAmenitiesCount = amenidades.length - 3;

  return (
    <article className="propiedad-card">
      <div className="propiedad-img-container">
        <img
          key={`${id}-${safeIdx}-${currentImg}`}
          src={currentImg}
          alt={
            sinFoto
              ? 'Esta propiedad no cuenta con foto'
              : `${titulo || 'Inmueble'} (${safeIdx + 1})`
          }
          className={`propiedad-img ${sinFoto ? 'propiedad-img-sin-foto' : ''}`}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = casa1;
          }}
        />

        {hasMultipleImages && (
          <>
            <button
              type="button"
              className="carousel-arrow carousel-arrow-prev"
              onClick={handlePrevImg}
              aria-label="Foto anterior"
              title="Foto anterior"
            >
              ‹
            </button>
            <button
              type="button"
              className="carousel-arrow carousel-arrow-next"
              onClick={handleNextImg}
              aria-label="Siguiente foto"
              title="Siguiente foto"
            >
              ›
            </button>
            <div className="carousel-dots">
              {gallery.map((_, idx) => (
                <button
                  key={`${id}-dot-${idx}`}
                  type="button"
                  className={`carousel-dot ${idx === safeIdx ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImgIdx(idx);
                  }}
                  aria-label={`Ver foto ${idx + 1}`}
                />
              ))}
            </div>
          </>
        )}

        {sinFoto && (
          <div className="sin-foto-overlay">
            <span>Esta propiedad no cuenta con foto</span>
          </div>
        )}

        <span className={`estado-badge ${tipoEstadoClass || 'badge-publicada'}`}>
          {estado}
        </span>

        {onEditClick && (
          <button
            type="button"
            className="btn-options-dots"
            title="Editar propiedad"
            onClick={() => onEditClick(propiedad)}
          >
            ⋮
          </button>
        )}
      </div>

      <div className="propiedad-content">
        {titulo && <span className="propiedad-titulo-tag">{titulo}</span>}

        <div className="propiedad-precio">{precio}</div>
        <div className="propiedad-ubicacion">{ubicacion}</div>

        <div className="propiedad-details-row">
          <span>{banios}</span>
          <span>{mediosBanios}</span>
          <span>{superficie}</span>
        </div>

        {amenidades.length > 0 && (
          <div className="propiedad-amenidades-row">
            {visibleAmenities.map((am, idx) => (
              <span key={`${id}-am-${idx}`} className="amenidad-pill">
                {am}
              </span>
            ))}
            {extraAmenitiesCount > 0 && (
              <button
                type="button"
                className="amenidad-pill amenidad-pill-extra"
                onClick={() => setExpandedAmenities((prev) => !prev)}
                title={
                  expandedAmenities
                    ? 'Contraer amenidades'
                    : 'Ver todas las amenidades'
                }
              >
                {expandedAmenities ? 'Menos' : `+${extraAmenitiesCount}`}
              </button>
            )}
          </div>
        )}

        <p className="propiedad-visitas-text">{visitas}</p>

        <div className="propiedad-footer-card">
          <span className="ia-tag">{badgeIA}</span>

          {onActionClick && (
            <button
              type="button"
              className="btn-card-action"
              onClick={() => onActionClick(propiedad)}
            >
              {accionPrincipal}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}