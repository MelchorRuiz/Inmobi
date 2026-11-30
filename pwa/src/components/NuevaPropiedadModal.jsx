import { useState, useEffect, useRef } from 'react';
import MapaSimulado from './MapaSimulado';

const AMENIDADES_CATALOGO = [
  { id: 1, label: 'Alberca' },
  { id: 2, label: 'Amueblado' },
  { id: 3, label: 'Cancha deportiva' },
  { id: 4, label: 'Cuarto de servicio' },
  { id: 5, label: 'Jardín' },
  { id: 6, label: 'Seguridad 24/7' },
];

export default function NuevaPropiedadModal({
  isOpen,
  onClose,
  onCreated,
  apiUrl = 'http://127.0.0.1:8000',
  token,
}) {
  const [formData, setFormData] = useState({
    operation_type: 'sale',
    listing_title: '',
    description: '',
    price: '',
    currency: 'MXN',
    maintenance_fee: 0,
    listing_status: 'active',
    property_type: 'house',
    street_address: '',
    neighborhood: '',
    postal_code: '',
    city: 'León',
    state_province: 'Guanajuato',
    country: 'Mexico',
    latitude: 21.1221,
    longitude: -101.6826,
    lot_size_sqm: '',
    built_area_sqm: '',
    bedrooms: 1,
    full_bathrooms: 1,
    half_bathrooms: 0,
    parking_spaces: 0,
    stories_floors: 1,
    property_age_years: 0,
    amenity_ids: [],
  });

  // Fotos múltiples con vista previa (sin mostrar ruta)
  const [selectedImages, setSelectedImages] = useState([]); // [{ file, previewUrl }]
  const fileInputRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Limpiar URLs temporales de vista previa al desmontar
  useEffect(() => {
    return () => {
      selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [selectedImages]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAmenityToggle = (id) => {
    setFormData((prev) => {
      const exists = prev.amenity_ids.includes(id);
      return {
        ...prev,
        amenity_ids: exists
          ? prev.amenity_ids.filter((item) => item !== id)
          : [...prev.amenity_ids, id],
      };
    });
  };

  // Recibe coordenadas y dirección autocompletada desde MapaSimulado
  const handleMapLocationSelect = (geo) => {
    setFormData((prev) => ({
      ...prev,
      latitude: geo.latitude,
      longitude: geo.longitude,
      street_address: geo.street_address || prev.street_address,
      neighborhood: geo.neighborhood || prev.neighborhood,
      postal_code: geo.postal_code || prev.postal_code,
      city: geo.city || prev.city,
      state_province: geo.state_province || prev.state_province,
      country: geo.country || prev.country,
    }));
  };

  // Selección múltiple de imágenes
  const handleImagesChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const newPreviews = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setSelectedImages((prev) => [...prev, ...newPreviews]);
    e.target.value = '';
  };

  const handleRemoveImage = (indexToRemove) => {
    setSelectedImages((prev) => {
      const target = prev[indexToRemove];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      const imageStrings = await Promise.all(
        selectedImages.map((item) => fileToBase64(item.file))
      );

      const payload = {
        operation_type: 'sale',
        listing_title: formData.listing_title.trim(),
        description: formData.description.trim(),
        price: Number(formData.price) || 0,
        currency: formData.currency,
        maintenance_fee: Number(formData.maintenance_fee) || 0,
        listing_status: formData.listing_status,
        property_type: formData.property_type,
        street_address: formData.street_address.trim(),
        neighborhood: formData.neighborhood.trim(),
        postal_code: formData.postal_code.trim(),
        city: formData.city.trim(),
        state_province: formData.state_province.trim(),
        country: formData.country.trim() || 'Mexico',
        latitude: Number(formData.latitude),
        longitude: Number(formData.longitude),
        lot_size_sqm: Number(formData.lot_size_sqm) || 0,
        built_area_sqm: Number(formData.built_area_sqm) || 0,
        bedrooms: parseInt(formData.bedrooms, 10) || 0,
        full_bathrooms: parseInt(formData.full_bathrooms, 10) || 0,
        half_bathrooms: parseInt(formData.half_bathrooms, 10) || 0,
        parking_spaces: parseInt(formData.parking_spaces, 10) || 0,
        stories_floors: parseInt(formData.stories_floors, 10) || 1,
        property_age_years: parseInt(formData.property_age_years, 10) || 0,
        amenity_ids: formData.amenity_ids,
        images: imageStrings,
      };

      const response = await fetch(`${apiUrl}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        const detail = Array.isArray(errData?.detail)
          ? errData.detail.map((d) => `${d.loc?.join('.')}: ${d.msg}`).join(' | ')
          : errData?.detail || 'No se pudo registrar la propiedad.';
        throw new Error(detail);
      }

      const created = await response.json();
      onCreated?.(created);
      onClose();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div style={styles.modal}>
        {/* Encabezado */}
        <div style={styles.header}>
          <div>
            <h2 style={styles.title}>Nueva propiedad en venta</h2>
            <p style={styles.subtitle}>
              Completa los datos y coloca el pin en el mapa para autocompletar la dirección.
            </p>
          </div>
          <button type="button" onClick={onClose} style={styles.closeBtn} aria-label="Cerrar">
            ✕
          </button>
        </div>

        {errorMsg && <div style={styles.errorBanner}>⚠️ {errorMsg}</div>}

        <form onSubmit={handleSubmit} style={styles.form}>
          {/* Título y Tipo */}
          <div style={styles.grid2}>
            <div style={styles.field}>
              <label style={styles.label}>Título de la publicación *</label>
              <input
                type="text"
                name="listing_title"
                required
                placeholder="Ej. Casa en Jardines del Moral"
                value={formData.listing_title}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Tipo de propiedad *</label>
              <select
                name="property_type"
                value={formData.property_type}
                onChange={handleChange}
                style={styles.input}
              >
                <option value="house">Casa</option>
                <option value="apartment">Departamento</option>
                <option value="land">Terreno</option>
                <option value="commercial">Local comercial</option>
                <option value="office">Oficina</option>
              </select>
            </div>
          </div>

          {/* Precio, Mantenimiento y Estado */}
          <div style={styles.grid3}>
            <div style={styles.field}>
              <label style={styles.label}>Precio (MXN) *</label>
              <input
                type="number"
                name="price"
                min="1"
                step="any"
                required
                value={formData.price}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Mantenimiento mensual</label>
              <input
                type="number"
                name="maintenance_fee"
                min="0"
                step="any"
                value={formData.maintenance_fee}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Estado inicial</label>
              <select
                name="listing_status"
                value={formData.listing_status}
                onChange={handleChange}
                style={styles.input}
              >
                <option value="active">Publicada</option>
                <option value="draft">Borrador</option>
                <option value="paused">Pausada</option>
              </select>
            </div>
          </div>

          {/* Reutilización directa de MapaSimulado */}
          <div style={styles.sectionBox}>
            <div style={styles.sectionHeader}>
              <span style={styles.sectionTitle}>📍 Ubicación exacta</span>
              <span style={styles.hint}>
                Lat: {formData.latitude} | Lng: {formData.longitude}
              </span>
            </div>
            <p style={styles.smallHelp}>
              Haz clic en el mapa o arrastra el marcador para llenar los campos automáticamente.
            </p>

            <div style={styles.mapWrapper}>
              <MapaSimulado
                selectableLocation={true}
                selectedCoords={{ lat: formData.latitude, lng: formData.longitude }}
                watermarkText="Punto de propiedad"
                onLocationSelect={handleMapLocationSelect}
              />
            </div>

            <div style={{ ...styles.grid2, marginTop: '12px' }}>
              <div style={styles.field}>
                <label style={styles.label}>Calle y número *</label>
                <input
                  type="text"
                  name="street_address"
                  required
                  value={formData.street_address}
                  onChange={handleChange}
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Colonia / Fraccionamiento *</label>
                <input
                  type="text"
                  name="neighborhood"
                  required
                  value={formData.neighborhood}
                  onChange={handleChange}
                  style={styles.input}
                />
              </div>
            </div>

            <div style={{ ...styles.grid3, marginTop: '10px' }}>
              <div style={styles.field}>
                <label style={styles.label}>Código Postal *</label>
                <input
                  type="text"
                  name="postal_code"
                  required
                  value={formData.postal_code}
                  onChange={handleChange}
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Ciudad *</label>
                <input
                  type="text"
                  name="city"
                  required
                  value={formData.city}
                  onChange={handleChange}
                  style={styles.input}
                />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Estado *</label>
                <input
                  type="text"
                  name="state_province"
                  required
                  value={formData.state_province}
                  onChange={handleChange}
                  style={styles.input}
                />
              </div>
            </div>
          </div>

          {/* Medidas y características */}
          <div style={styles.grid4}>
            <div style={styles.field}>
              <label style={styles.label}>Terreno (m²)</label>
              <input
                type="number"
                name="lot_size_sqm"
                min="0"
                step="any"
                value={formData.lot_size_sqm}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Construcción (m²)</label>
              <input
                type="number"
                name="built_area_sqm"
                min="0"
                step="any"
                value={formData.built_area_sqm}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Recámaras</label>
              <input
                type="number"
                name="bedrooms"
                min="0"
                step="1"
                value={formData.bedrooms}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Estacionamientos</label>
              <input
                type="number"
                name="parking_spaces"
                min="0"
                step="1"
                value={formData.parking_spaces}
                onChange={handleChange}
                style={styles.input}
              />
            </div>
          </div>

          <div style={styles.grid4}>
            <div style={styles.field}>
              <label style={styles.label}>Baños completos</label>
              <input
                type="number"
                name="full_bathrooms"
                min="0"
                step="1"
                value={formData.full_bathrooms}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Medios baños (entero)</label>
              <input
                type="number"
                name="half_bathrooms"
                min="0"
                step="1"
                value={formData.half_bathrooms}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Niveles / Pisos</label>
              <input
                type="number"
                name="stories_floors"
                min="1"
                step="1"
                value={formData.stories_floors}
                onChange={handleChange}
                style={styles.input}
              />
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Antigüedad (años)</label>
              <input
                type="number"
                name="property_age_years"
                min="0"
                step="1"
                value={formData.property_age_years}
                onChange={handleChange}
                style={styles.input}
              />
            </div>
          </div>

          {/* Descripción */}
          <div style={styles.field}>
            <label style={styles.label}>Descripción</label>
            <textarea
              name="description"
              rows="3"
              placeholder="Describe la propiedad..."
              value={formData.description}
              onChange={handleChange}
              style={{ ...styles.input, resize: 'vertical' }}
            />
          </div>

          {/* Amenidades */}
          <div style={styles.field}>
            <label style={styles.label}>Amenidades</label>
            <div style={styles.amenitiesGrid}>
              {AMENIDADES_CATALOGO.map((item) => (
                <label key={item.id} style={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={formData.amenity_ids.includes(item.id)}
                    onChange={() => handleAmenityToggle(item.id)}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Carga múltiple de fotos sin mostrar ruta */}
          <div style={styles.sectionBox}>
            <div style={styles.sectionHeader}>
              <span style={styles.sectionTitle}>🖼️ Fotografías</span>
              <span style={styles.hint}>{selectedImages.length} seleccionada(s)</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleImagesChange}
              style={{ display: 'none' }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={styles.uploadBtn}
            >
              + Seleccionar imágenes
            </button>

            {selectedImages.length > 0 && (
              <div style={styles.previewGrid}>
                {selectedImages.map((img, idx) => (
                  <div key={img.previewUrl} style={styles.previewCard}>
                    <img
                      src={img.previewUrl}
                      alt={`Vista previa ${idx + 1}`}
                      style={styles.previewImg}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      style={styles.removeImgBtn}
                      title="Quitar imagen"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Botones */}
          <div style={styles.footer}>
            <button type="button" onClick={onClose} style={styles.cancelBtn}>
              Cancelar
            </button>
            <button type="submit" disabled={submitting} style={styles.submitBtn}>
              {submitting ? 'Guardando...' : 'Publicar propiedad'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    zIndex: 1000,
  },
  modal: {
    backgroundColor: '#FFFFFF',
    borderRadius: '14px',
    width: '100%',
    maxWidth: '860px',
    maxHeight: '90vh',
    overflowY: 'auto',
    padding: '24px',
    boxShadow: '0 20px 45px rgba(0, 0, 0, 0.2)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #E2E8F0',
    paddingBottom: '14px',
    marginBottom: '18px',
  },
  title: {
    margin: 0,
    fontSize: '1.35rem',
    fontWeight: 700,
    color: '#0F172A',
  },
  subtitle: {
    margin: '4px 0 0',
    fontSize: '0.88rem',
    color: '#64748B',
  },
  closeBtn: {
    background: '#F1F5F9',
    border: 'none',
    borderRadius: '8px',
    width: '34px',
    height: '34px',
    cursor: 'pointer',
    fontSize: '1rem',
    color: '#334155',
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    color: '#991B1B',
    padding: '12px 14px',
    borderRadius: '8px',
    marginBottom: '16px',
    fontSize: '0.9rem',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  grid2: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '12px',
  },
  grid3: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: '12px',
  },
  grid4: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
    gap: '12px',
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '5px',
  },
  label: {
    fontSize: '0.86rem',
    fontWeight: 600,
    color: '#1E293B',
  },
  input: {
    padding: '9px 12px',
    borderRadius: '8px',
    border: '1px solid #CBD5E1',
    fontSize: '0.92rem',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
  },
  sectionBox: {
    border: '1px solid #E2E8F0',
    borderRadius: '10px',
    padding: '14px',
    backgroundColor: '#F8FAFC',
  },
  sectionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '6px',
  },
  sectionTitle: {
    fontWeight: 700,
    fontSize: '0.95rem',
    color: '#0F172A',
  },
  hint: {
    fontSize: '0.8rem',
    color: '#3E9B94',
    fontWeight: 600,
  },
  smallHelp: {
    margin: '0 0 10px',
    fontSize: '0.82rem',
    color: '#64748B',
  },
  mapWrapper: {
    height: '240px',
    width: '100%',
    borderRadius: '8px',
    overflow: 'hidden',
    border: '1px solid #CBD5E1',
  },
  amenitiesGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
    gap: '8px',
  },
  checkboxLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '0.88rem',
    color: '#334155',
    cursor: 'pointer',
  },
  uploadBtn: {
    backgroundColor: '#FFFFFF',
    color: '#3E9B94',
    border: '1.5px dashed #3E9B94',
    borderRadius: '8px',
    padding: '10px 16px',
    fontWeight: 600,
    cursor: 'pointer',
    fontSize: '0.9rem',
  },
  previewGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))',
    gap: '10px',
    marginTop: '12px',
  },
  previewCard: {
    position: 'relative',
    borderRadius: '8px',
    overflow: 'hidden',
    aspectRatio: '1 / 1',
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  previewImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  removeImgBtn: {
    position: 'absolute',
    top: '5px',
    right: '5px',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '50%',
    width: '22px',
    height: '22px',
    fontSize: '0.75rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '10px',
    borderTop: '1px solid #E2E8F0',
    paddingTop: '14px',
    marginTop: '6px',
  },
  cancelBtn: {
    padding: '10px 18px',
    borderRadius: '8px',
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#334155',
    fontWeight: 600,
    cursor: 'pointer',
  },
  submitBtn: {
    padding: '10px 20px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#3E9B94',
    color: '#FFFFFF',
    fontWeight: 600,
    cursor: 'pointer',
  },
};