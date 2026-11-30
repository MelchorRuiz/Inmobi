import { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import './MapaSimulado.css';

const centroLeon = [21.1221, -101.6826];

const pinUbicacionExacta = L.divIcon({
  className: 'custom-map-pin',
  html: `
    <div class="pin-casa-container pin-seleccionado">
      <span class="pin-icon-home">📍</span>
      <span class="pin-price-text">Ubicación</span>
    </div>
  `,
  iconSize: [110, 36],
  iconAnchor: [55, 18],
});

function SelectorUbicacionMapa({ enabled, onPickCoords }) {
  useMapEvents({
    click(e) {
      if (!enabled || !onPickCoords) return;
      onPickCoords(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function CentradorMapa({ targetCoords }) {
  const map = useMap();

  useEffect(() => {
    if (
      Array.isArray(targetCoords) &&
      targetCoords.length === 2 &&
      typeof targetCoords[0] === 'number' &&
      typeof targetCoords[1] === 'number' &&
      !Number.isNaN(targetCoords[0]) &&
      !Number.isNaN(targetCoords[1])
    ) {
      map.setView(targetCoords, map.getZoom() || 14, { animate: true });
    }
  }, [map, targetCoords]);

  return null;
}

const resolvePropertyCoords = (p) => {
  if (
    Array.isArray(p?.coordenadas) &&
    p.coordenadas.length === 2 &&
    !Number.isNaN(Number(p.coordenadas[0])) &&
    !Number.isNaN(Number(p.coordenadas[1]))
  ) {
    return [Number(p.coordenadas[0]), Number(p.coordenadas[1])];
  }

  const lat = Number(p?.latitude ?? p?.lat ?? p?.rawItem?.latitude);
  const lng = Number(p?.longitude ?? p?.lng ?? p?.rawItem?.longitude);

  if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat !== 0 && lng !== 0) {
    return [lat, lng];
  }

  return null;
};

export default function MapaSimulado({
  propiedades = [],
  propiedadSeleccionada,
  onSelectPropiedad,
  watermarkText,
  watermarkColor,
  pinColorClass,
  selectableLocation = false,
  selectedCoords = null,
  onLocationSelect,
}) {
  const initialCoords = selectedCoords
    ? Array.isArray(selectedCoords)
      ? selectedCoords
      : [selectedCoords.lat, selectedCoords.lng]
    : centroLeon;

  const [pinPos, setPinPos] = useState(initialCoords);

  useEffect(() => {
    if (!selectedCoords) return;
    const nextPos = Array.isArray(selectedCoords)
      ? selectedCoords
      : [selectedCoords.lat, selectedCoords.lng];
    setPinPos(nextPos);
  }, [selectedCoords]);

  const markersWithCoords = useMemo(() => {
    return propiedades
      .map((p) => {
        const coords = resolvePropertyCoords(p);
        return coords ? { prop: p, coords } : null;
      })
      .filter(Boolean);
  }, [propiedades]);

  const activeTargetCoords = useMemo(() => {
    if (selectableLocation) return pinPos;
    const selectedMatch = markersWithCoords.find(
      (m) => m.prop.id === propiedadSeleccionada?.id
    );
    if (selectedMatch) return selectedMatch.coords;
    if (markersWithCoords.length > 0) return markersWithCoords[0].coords;
    return centroLeon;
  }, [selectableLocation, pinPos, markersWithCoords, propiedadSeleccionada?.id]);

  const crearIconoCasita = (precio, isSelected) => {
    return L.divIcon({
      className: 'custom-map-pin',
      html: `
        <div class="pin-casa-container ${pinColorClass || ''} ${isSelected ? 'pin-seleccionado' : ''}">
          <span class="pin-icon-home">🏠</span>
          <span class="pin-price-text">${precio}</span>
        </div>
      `,
      iconSize: [125, 38],
      iconAnchor: [62, 19],
    });
  };

  const resolverDireccion = async (lat, lng) => {
    const latFixed = Number(lat.toFixed(6));
    const lngFixed = Number(lng.toFixed(6));
    setPinPos([latFixed, lngFixed]);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latFixed}&lon=${lngFixed}&accept-language=es`
      );
      const data = await res.json();
      const addr = data.address || {};

      onLocationSelect?.({
        latitude: latFixed,
        longitude: lngFixed,
        street_address: [addr.road, addr.house_number].filter(Boolean).join(' '),
        neighborhood:
          addr.neighbourhood || addr.suburb || addr.residential || addr.quarter || '',
        postal_code: addr.postcode || '',
        city: addr.city || addr.town || addr.village || addr.municipality || '',
        state_province: addr.state || '',
        country: addr.country === 'México' ? 'Mexico' : addr.country || 'Mexico',
      });
    } catch {
      onLocationSelect?.({
        latitude: latFixed,
        longitude: lngFixed,
      });
    }
  };

  return (
    <div className="map-simulation-box">
      {watermarkText && (
        <div className="map-watermark-tag" style={{ color: watermarkColor || '#3E9B94' }}>
          {watermarkText}
        </div>
      )}

      <MapContainer
        center={activeTargetCoords}
        zoom={14}
        zoomControl={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <CentradorMapa targetCoords={activeTargetCoords} />
        <SelectorUbicacionMapa enabled={selectableLocation} onPickCoords={resolverDireccion} />

        {selectableLocation ? (
          <Marker
            position={pinPos}
            icon={pinUbicacionExacta}
            draggable={true}
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng();
                resolverDireccion(pos.lat, pos.lng);
              },
            }}
          />
        ) : (
          markersWithCoords.map(({ prop: p, coords }) => {
            const isSelected = propiedadSeleccionada?.id === p.id;
            const iconoPersonalizado = crearIconoCasita(p.precio, isSelected);

            return (
              <Marker
                key={p.id}
                position={coords}
                icon={iconoPersonalizado}
                eventHandlers={{
                  click: () => onSelectPropiedad?.(p),
                }}
              />
            );
          })
        )}
      </MapContainer>

      {!selectableLocation && propiedades.length > 0 && (
        <div className="map-floating-carousel">
          {propiedades.map((p) => (
            <div
              key={p.id}
              className={`mini-thumb-card ${propiedadSeleccionada?.id === p.id ? 'selected-thumb-custom' : ''}`}
              onClick={() => onSelectPropiedad?.(p)}
            >
              <img src={p.imagen} alt={p.titulo} />
              <div className="thumb-info">
                <span className="thumb-precio">{p.precio.split('/')[0]}</span>
                <span className="thumb-zona">{p.ubicacion.split(',')[0]}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}