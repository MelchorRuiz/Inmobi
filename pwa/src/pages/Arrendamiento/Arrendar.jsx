import { useState, useEffect, useContext, useCallback, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "./Arrendar.css";
import Logo from "../../assets/LogoTipo.png";
import casaHero from "../../assets/Inicio.png";
import NavBar from "../../components/NavBar.jsx";
import PropiedadCard from "../../components/PropiedadCard.jsx";
import StatCard from "../../components/StatCard.jsx";
import { UserContext } from "../../context/UserContext.jsx";
import {
  getMyPropertiesApi,
  getAmenitiesApi,
  uploadPropertyFileApi,
  createPropertyApi,
  updatePropertyApi,
  deletePropertyApi,
  reactivatePropertyApi,
} from "../../services/propertyService";

const API_BASE_URL = "http://127.0.0.1:8000";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const initialRentFormState = {
  operation_type: "rent",
  listing_title: "",
  description: "",
  price: "",
  currency: "MXN",
  maintenance_fee: "0",
  listing_status: "active",
  property_type: "apartment",
  street_address: "",
  neighborhood: "",
  postal_code: "",
  city: "León",
  state_province: "Guanajuato",
  country: "Mexico",
  latitude: 21.1221,
  longitude: -101.6826,
  lot_size_sqm: "120",
  built_area_sqm: "120",
  bedrooms: "2",
  full_bathrooms: "2",
  half_bathrooms: "0",
  parking_spaces: "1",
  stories_floors: "1",
  property_age_years: "0",
  amenity_ids: [],
};

const formatCurrency = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return val || "$0";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(num);
};

const resolveBackendMediaUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const clean = rawUrl.trim();
  if (!clean) return null;
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("blob:") ||
    clean.startsWith("data:")
  ) {
    return clean;
  }
  const normalizedPath = clean.startsWith("/") ? clean : `/${clean}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

const extractRawImagePath = (imgEntry) => {
  if (!imgEntry) return null;
  if (typeof imgEntry === "string") return imgEntry;
  return (
    imgEntry.url ||
    imgEntry.image_url ||
    imgEntry.path ||
    imgEntry.file_url ||
    imgEntry.src ||
    null
  );
};

const isRentalPropertyItem = (item) => {
  const rawOp = String(
    item.operation_type ??
      item.operation_name ??
      item.operation ??
      item.tipo_operacion ??
      ""
  )
    .trim()
    .toLowerCase();

  return (
    rawOp === "rent" ||
    rawOp.includes("rent") ||
    rawOp.includes("lease") ||
    rawOp.includes("arrend")
  );
};

const normalizeRentalProperty = (item, index = 0) => {
  const rawPrice = item.price ?? item.monthly_rent ?? item.precio ?? 0;
  const rawMaintenance = item.maintenance_fee ?? 0;
  const rawBuiltArea =
    item.built_area_sqm ??
    item.area_m2 ??
    item.superficie_m2 ??
    item.superficie ??
    0;
  const rawLotArea = item.lot_size_sqm ?? 0;
  const rawParking = item.parking_spaces ?? 0;
  const rawFloors = item.stories_floors ?? 1;
  const rawAge = item.property_age_years ?? 0;

  const rawStatus = String(
    item.listing_status ?? item.status ?? item.estado ?? "active"
  ).toLowerCase();

  const isRented =
    rawStatus.includes("rented") ||
    rawStatus.includes("arrend") ||
    rawStatus.includes("clos") ||
    rawStatus.includes("cerr") ||
    rawStatus.includes("ocup");

  const isCancelled =
    rawStatus.includes("cancel") ||
    rawStatus.includes("paus") ||
    rawStatus.includes("inact") ||
    rawStatus.includes("baj");

  const isInactive = isRented || isCancelled;

  let estadoLabel = "Disponible";
  let badgeClass = "badge-disponible";
  if (isRented) {
    estadoLabel = "Arrendada";
    badgeClass = "badge-arrendada";
  } else if (isCancelled) {
    estadoLabel = "Dada de baja";
    badgeClass = "badge-pausada";
  } else if (rawStatus.includes("borr") || rawStatus.includes("draft")) {
    estadoLabel = "Borrador";
    badgeClass = "badge-borrador";
  }

  const rawImagesArray = Array.isArray(item.images) ? item.images : [];
  const resolvedImages = rawImagesArray
    .map((img) => resolveBackendMediaUrl(extractRawImagePath(img)))
    .filter(Boolean);

  const fallbackSingle = resolveBackendMediaUrl(
    extractRawImagePath(item.image_url) || item.imagen || null
  );

  const combinedImages =
    resolvedImages.length > 0
      ? resolvedImages
      : fallbackSingle
        ? [fallbackSingle]
        : [];

  const uniqueImages = Array.from(new Set(combinedImages));
  const sinFoto = uniqueImages.length === 0;
  const primeraImagen = uniqueImages[0] || casaHero;
  const imagenesList = sinFoto ? [casaHero] : uniqueImages;

  const direccionArmada = [
    item.street_address,
    item.neighborhood,
    item.city,
    item.state_province,
  ]
    .filter(Boolean)
    .join(", ");

  const ubicacionTexto =
    item.ubicacion ||
    direccionArmada ||
    item.location ||
    item.address ||
    "León, Gto.";

  const tituloTexto =
    item.listing_title || item.title || item.titulo || "Inmueble en renta";

  const amenidadesList = Array.isArray(item.amenities)
    ? item.amenities
        .map((a) => (typeof a === "string" ? a : a?.name || a?.title || ""))
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const priceNum = Number(String(rawPrice).replace(/[^0-9.]/g, "")) || 0;
  const maintenanceNum = Number(rawMaintenance) || 0;

  const maintenanceSuffix =
    maintenanceNum > 0 ? ` · Mant. ${formatCurrency(maintenanceNum)}/mes` : "";

  const extraSpecs = [
    `${rawParking} est.`,
    `${rawFloors} ${Number(rawFloors) === 1 ? "piso" : "pisos"}`,
    Number(rawAge) === 0 ? "A estrenar" : `${rawAge} años`,
    rawLotArea ? `Terr. ${rawLotArea} m²` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: item.property_id ?? item.id ?? item._id ?? index + 1,
    rawItem: item,
    titulo: tituloTexto,
    estado: estadoLabel,
    isRented,
    isCancelled,
    isInactive,
    tipoEstadoClass: badgeClass,
    precio:
      typeof rawPrice === "string" && rawPrice.startsWith("$")
        ? rawPrice
        : `${formatCurrency(priceNum)} / mes`,
    rawPriceNumber: priceNum,
    ubicacion: ubicacionTexto,
    banios:
      item.banios ??
      `${item.bedrooms ?? 0} rec · ${item.full_bathrooms ?? item.bathrooms ?? 0} baños`,
    mediosBanios: `${item.half_bathrooms ?? item.mediosBanios ?? 0} medios baños`,
    superficie:
      typeof rawBuiltArea === "string" && rawBuiltArea.includes("m²")
        ? rawBuiltArea
        : `Const. ${rawBuiltArea} m²`,
    amenidades: amenidadesList,
    visitas: `${
      item.description ??
      item.detalleInquilino ??
      "Disponible para contrato de arrendamiento"
    }${maintenanceSuffix} (${extraSpecs})`,
    imagen: primeraImagen,
    imagenes: imagenesList,
    sinFoto,
    accionPrincipal: isInactive ? "Reactivar" : "Dar de baja",
    badgeIA: item.ai_fair_price ? "Renta equilibrada IA" : "Renta equilibrada",
  };
};

export default function Arrendar() {
  const { user } = useContext(UserContext);

  const [propiedadesRenta, setPropiedadesRenta] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [loadingProps, setLoadingProps] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [successMsg, setSuccessMsg] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [originalStatus, setOriginalStatus] = useState("active");
  const [formData, setFormData] = useState(initialRentFormState);
  const [existingImages, setExistingImages] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [loadingGeo, setLoadingGeo] = useState(false);
  const [wheelZoomEnabled, setWheelZoomEnabled] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef(null);
  const modalBodyRef = useRef(null);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);

  const fetchRentalData = useCallback(async () => {
    setLoadingProps(true);
    setErrorMsg("");
    try {
      const [myProps, amenityList] = await Promise.all([
        getMyPropertiesApi(user?.token, { operation_type: "rent" }),
        getAmenitiesApi(user?.token).catch(() => []),
      ]);

      const onlyRentals = Array.isArray(myProps)
        ? myProps.filter(isRentalPropertyItem)
        : [];

      setPropiedadesRenta(
        onlyRentals.map((p, idx) => normalizeRentalProperty(p, idx))
      );
      setAmenities(Array.isArray(amenityList) ? amenityList : []);
    } catch (err) {
      setErrorMsg(err.message || "Error al cargar tus propiedades en renta.");
    } finally {
      setLoadingProps(false);
    }
  }, [user?.token]);

  useEffect(() => {
    fetchRentalData();
  }, [fetchRentalData]);

  const clearFieldError = (fieldName) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const copy = { ...prev };
      delete copy[fieldName];
      return copy;
    });
  };

  const reverseGeocode = useCallback(async (lat, lng) => {
    const latFixed = Number(lat.toFixed(6));
    const lngFixed = Number(lng.toFixed(6));
    setLoadingGeo(true);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latFixed}&lon=${lngFixed}&accept-language=es`
      );
      const data = await res.json();
      const addr = data.address || {};

      const street = [addr.road, addr.house_number].filter(Boolean).join(" ");
      const neighborhood =
        addr.neighbourhood || addr.suburb || addr.residential || addr.quarter || "";
      const postalCode = addr.postcode || "";
      const city =
        addr.city || addr.town || addr.village || addr.municipality || "";
      const state = addr.state || "";
      const country =
        addr.country === "México" ? "Mexico" : addr.country || "Mexico";

      setFormData((prev) => ({
        ...prev,
        latitude: latFixed,
        longitude: lngFixed,
        street_address: street || prev.street_address,
        neighborhood: neighborhood || prev.neighborhood,
        postal_code: postalCode || prev.postal_code,
        city: city || prev.city,
        state_province: state || prev.state_province,
        country,
      }));

      setFieldErrors((prev) => {
        const next = { ...prev };
        if (street) delete next.street_address;
        if (neighborhood) delete next.neighborhood;
        if (postalCode) delete next.postal_code;
        if (city) delete next.city;
        if (state) delete next.state_province;
        return next;
      });
    } catch {
      setFormData((prev) => ({
        ...prev,
        latitude: latFixed,
        longitude: lngFixed,
      }));
    } finally {
      setLoadingGeo(false);
    }
  }, []);

  useEffect(() => {
    if (!showForm || !mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      scrollWheelZoom: false,
    }).setView(
      [
        Number(formData.latitude) || 21.1221,
        Number(formData.longitude) || -101.6826,
      ],
      14
    );

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    const marker = L.marker(
      [
        Number(formData.latitude) || 21.1221,
        Number(formData.longitude) || -101.6826,
      ],
      { draggable: true }
    ).addTo(map);

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      reverseGeocode(pos.lat, pos.lng);
    });

    map.on("click", (e) => {
      marker.setLatLng(e.latlng);
      reverseGeocode(e.latlng.lat, e.latlng.lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, [showForm, reverseGeocode]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (wheelZoomEnabled) {
      map.scrollWheelZoom.enable();
    } else {
      map.scrollWheelZoom.disable();
    }
  }, [wheelZoomEnabled]);

  useEffect(() => {
    return () => {
      selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [selectedImages]);

  const resetModalState = () => {
    selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setSelectedImages([]);
    setExistingImages([]);
    setEditingId(null);
    setOriginalStatus("active");
    setFormData(initialRentFormState);
    setWheelZoomEnabled(false);
    setFieldErrors({});
    setErrorMsg("");
    setShowForm(false);
  };

  const openEditModal = (prop) => {
    const raw = prop.rawItem || {};
    const amenityIds = Array.isArray(raw.amenity_ids)
      ? raw.amenity_ids
      : Array.isArray(raw.amenities)
        ? raw.amenities.map((a) => a.id ?? a.amenity_id).filter(Boolean)
        : [];

    const currentStatus =
      raw.listing_status ||
      (prop.isRented ? "closed" : prop.isCancelled ? "cancelled" : "active");

    setErrorMsg("");
    setFieldErrors({});
    setSuccessMsg("");
    setEditingId(prop.id);
    setOriginalStatus(currentStatus);
    setExistingImages(Array.isArray(raw.images) ? raw.images : []);
    setSelectedImages([]);
    setWheelZoomEnabled(false);
    setFormData({
      operation_type: raw.operation_type || "rent",
      listing_title: raw.listing_title || raw.title || prop.titulo || "",
      description: raw.description || "",
      price: raw.price != null ? String(raw.price) : "",
      currency: raw.currency || "MXN",
      maintenance_fee:
        raw.maintenance_fee != null ? String(raw.maintenance_fee) : "0",
      listing_status: currentStatus,
      property_type: raw.property_type || "apartment",
      street_address: raw.street_address || "",
      neighborhood: raw.neighborhood || "",
      postal_code: raw.postal_code || "",
      city: raw.city || "León",
      state_province: raw.state_province || "Guanajuato",
      country: raw.country || "Mexico",
      latitude: Number(raw.latitude) || 21.1221,
      longitude: Number(raw.longitude) || -101.6826,
      lot_size_sqm: raw.lot_size_sqm != null ? String(raw.lot_size_sqm) : "120",
      built_area_sqm:
        raw.built_area_sqm != null ? String(raw.built_area_sqm) : "120",
      bedrooms: raw.bedrooms != null ? String(raw.bedrooms) : "2",
      full_bathrooms:
        raw.full_bathrooms != null ? String(raw.full_bathrooms) : "2",
      half_bathrooms:
        raw.half_bathrooms != null ? String(raw.half_bathrooms) : "0",
      parking_spaces:
        raw.parking_spaces != null ? String(raw.parking_spaces) : "1",
      stories_floors:
        raw.stories_floors != null ? String(raw.stories_floors) : "1",
      property_age_years:
        raw.property_age_years != null ? String(raw.property_age_years) : "0",
      amenity_ids: amenityIds,
    });
    setShowForm(true);
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    clearFieldError(name);
  };

  const handleAmenityToggle = (amenityId) => {
    setFormData((prev) => {
      const exists = prev.amenity_ids.includes(amenityId);
      const updated = exists
        ? prev.amenity_ids.filter((id) => id !== amenityId)
        : [...prev.amenity_ids, amenityId];
      return {
        ...prev,
        amenity_ids: updated,
      };
    });
  };

  const appendImageFiles = (fileList) => {
    const imageFiles = Array.from(fileList || []).filter((f) =>
      f.type.startsWith("image/")
    );
    if (!imageFiles.length) return;

    const previews = imageFiles.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setSelectedImages((prev) => [...prev, ...previews]);
  };

  const handleImagesSelect = (e) => {
    appendImageFiles(e.target.files);
    e.target.value = "";
  };

  const handleRemoveImage = (indexToRemove) => {
    setSelectedImages((prev) => {
      const target = prev[indexToRemove];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const scrollToModalSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el && modalBodyRef.current) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const validateFullForm = () => {
    const errors = {};

    if (!formData.listing_title.trim()) {
      errors.listing_title = "El título de la publicación es obligatorio.";
    } else if (formData.listing_title.trim().length < 4) {
      errors.listing_title =
        "Escribe un título más descriptivo (mínimo 4 caracteres).";
    }

    if (formData.price === "" || Number(formData.price) <= 0) {
      errors.price = "La renta mensual debe ser mayor a cero.";
    }

    if (
      formData.maintenance_fee !== "" &&
      Number(formData.maintenance_fee) < 0
    ) {
      errors.maintenance_fee =
        "El mantenimiento no puede ser un número negativo.";
    }

    if (
      formData.built_area_sqm === "" ||
      Number(formData.built_area_sqm) < 0
    ) {
      errors.built_area_sqm = "Ingresa el área construida (0 o más m²).";
    }

    if (formData.lot_size_sqm === "" || Number(formData.lot_size_sqm) <= 0) {
      errors.lot_size_sqm = "El área de terreno debe ser mayor a cero.";
    }

    if (
      formData.property_type !== "land" &&
      Number(formData.built_area_sqm) <= 0
    ) {
      errors.built_area_sqm = "La superficie construida debe ser mayor a cero.";
    }

    if (formData.bedrooms === "" || Number(formData.bedrooms) < 0) {
      errors.bedrooms = "Ingresa el número de recámaras (0 o más).";
    }

    if (
      formData.full_bathrooms === "" ||
      Number(formData.full_bathrooms) < 0
    ) {
      errors.full_bathrooms = "Ingresa el número de baños completos (0 o más).";
    }

    if (
      formData.half_bathrooms === "" ||
      Number(formData.half_bathrooms) < 0
    ) {
      errors.half_bathrooms = "Ingresa el número de medios baños (0 o más).";
    }

    if (
      formData.parking_spaces === "" ||
      Number(formData.parking_spaces) < 0
    ) {
      errors.parking_spaces = "Ingresa los estacionamientos (0 o más).";
    }

    if (formData.stories_floors === "" || Number(formData.stories_floors) < 1) {
      errors.stories_floors = "Ingresa el número de pisos o niveles (1 o más).";
    }

    if (
      formData.property_age_years === "" ||
      Number(formData.property_age_years) < 0
    ) {
      errors.property_age_years = "Ingresa la antigüedad en años (0 o más).";
    }

    if (
      formData.property_type !== "land" &&
      Number(formData.bedrooms) === 0 &&
      Number(formData.full_bathrooms) === 0
    ) {
      errors.bedrooms = "Indica al menos 1 recámara o 1 baño completo.";
    }

    if (!formData.description.trim()) {
      errors.description =
        "Describe las condiciones de renta, depósito o características del inmueble.";
    } else if (formData.description.trim().length < 10) {
      errors.description = "Agrega una descripción de al menos 10 caracteres.";
    }

    if (!formData.street_address.trim()) {
      errors.street_address = "La calle y número son obligatorios.";
    }

    if (!formData.neighborhood.trim()) {
      errors.neighborhood = "La colonia es obligatoria.";
    }

    if (
      formData.postal_code.trim() &&
      !/^\d{5}$/.test(formData.postal_code.trim())
    ) {
      errors.postal_code = "El código postal debe tener 5 dígitos.";
    }

    if (!formData.city.trim()) {
      errors.city = "La ciudad es obligatoria.";
    }

    if (!formData.state_province.trim()) {
      errors.state_province = "El estado es obligatorio.";
    }

    return errors;
  };

  const buildImagesPayload = async () => {
    const normalizedExisting = existingImages
      .map((img, idx) => {
        const src = extractRawImagePath(img);
        if (!src) return null;
        return {
          url: src,
          image_url: src,
          path: src,
          media_type: img.media_type || "image",
          is_primary: idx === 0,
          sort_order: idx,
        };
      })
      .filter(Boolean);

    const uploadedList = [];
    for (let i = 0; i < selectedImages.length; i++) {
      const item = selectedImages[i];
      const uploadRes = await uploadPropertyFileApi(item.file, user?.token);
      const imgPath =
        uploadRes?.url ||
        uploadRes?.file_url ||
        uploadRes?.path ||
        uploadRes?.data?.url ||
        uploadRes?.data?.path;

      if (imgPath) {
        const sortIndex = normalizedExisting.length + uploadedList.length;
        uploadedList.push({
          url: imgPath,
          image_url: imgPath,
          path: imgPath,
          media_type: "image",
          is_primary: sortIndex === 0,
          sort_order: sortIndex,
        });
      }
    }

    return [...normalizedExisting, ...uploadedList];
  };

  const handleSaveRental = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const errors = validateFullForm();
    setFieldErrors(errors);

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      setErrorMsg(errors[errorKeys[0]]);
      if (modalBodyRef.current) {
        modalBodyRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    setSubmitting(true);

    try {
      const imagesPayload = await buildImagesPayload();

      const payload = {
        operation_type: "rent",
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
        country: formData.country.trim() || "Mexico",
        latitude: Number(formData.latitude) || 21.1221,
        longitude: Number(formData.longitude) || -101.6826,
        lot_size_sqm: Number(formData.lot_size_sqm) || 0,
        built_area_sqm: Number(formData.built_area_sqm) || 0,
        bedrooms: parseInt(formData.bedrooms, 10) || 0,
        full_bathrooms: parseInt(formData.full_bathrooms, 10) || 0,
        half_bathrooms: parseInt(formData.half_bathrooms, 10) || 0,
        parking_spaces: parseInt(formData.parking_spaces, 10) || 0,
        stories_floors: parseInt(formData.stories_floors, 10) || 1,
        property_age_years: parseInt(formData.property_age_years, 10) || 0,
        amenity_ids: formData.amenity_ids,
        images: imagesPayload,
      };

      if (editingId) {
        await updatePropertyApi(editingId, payload, user?.token);

        if (formData.listing_status !== originalStatus) {
          if (formData.listing_status === "active") {
            await reactivatePropertyApi(editingId, user?.token).catch(() => {});
          } else if (
            formData.listing_status === "cancelled" ||
            formData.listing_status === "closed"
          ) {
            await deletePropertyApi(
              editingId,
              user?.token,
              formData.listing_status
            ).catch(() => {});
          }
        }

        setSuccessMsg("Publicación de arrendamiento actualizada correctamente.");
      } else {
        await createPropertyApi(payload, user?.token);
        setSuccessMsg("Propiedad en renta publicada correctamente.");
      }

      resetModalState();
      await fetchRentalData();
    } catch (err) {
      setErrorMsg(err.message || "No se pudo guardar la propiedad en renta.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (prop) => {
    setErrorMsg("");
    setSuccessMsg("");
    try {
      if (prop.isInactive) {
        await reactivatePropertyApi(prop.id, user?.token);
        setSuccessMsg("Propiedad marcada como disponible nuevamente.");
      } else {
        await deletePropertyApi(prop.id, user?.token, "cancelled");
        setSuccessMsg("Propiedad dada de baja del catálogo de renta.");
      }
      await fetchRentalData();
    } catch (err) {
      setErrorMsg(
        err.message || "No se pudo actualizar el estado del arrendamiento."
      );
    }
  };

  const disponiblesList = propiedadesRenta.filter(
    (p) => !p.isInactive && p.estado === "Disponible"
  );
  const arrendadasCount = propiedadesRenta.filter((p) => p.isRented).length;
  const totalRentaMensual = disponiblesList.reduce(
    (acc, p) => acc + (p.rawPriceNumber || 0),
    0
  );
  const totalFotosActuales = existingImages.length + selectedImages.length;

  return (
    <div className="arrendar-page">
      <NavBar />

      <main className="arrendar-main-container">
        <div className="arrendar-header-row">
          <div>
            <span className="section-mini-tag">PANEL DE ARRENDAMIENTO</span>
            <h1>Mis rentas</h1>
            <p>
              Administra tus inmuebles disponibles y arrendados, cuotas de mantenimiento y condiciones de renta.
            </p>
          </div>
          <button
            type="button"
            className="btn-publicar-propiedad"
            onClick={() => {
              resetModalState();
              setShowForm(true);
            }}
          >
            + Publicar renta
          </button>
        </div>

        {errorMsg && !showForm && (
          <div className="ventas-alert ventas-alert-error">{errorMsg}</div>
        )}

        {successMsg && (
          <div className="ventas-alert ventas-alert-success">{successMsg}</div>
        )}

        {showForm && (
          <div
            className="inmobi-modal-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) resetModalState();
            }}
          >
            <form
              onSubmit={handleSaveRental}
              noValidate
              className="inmobi-modal-card"
            >
              <div className="inmobi-modal-header">
                <div>
                  <span className="inmobi-modal-kicker">
                    {editingId
                      ? "EDICIÓN DE ARRENDAMIENTO"
                      : "NUEVA PROPIEDAD EN RENTA"}
                  </span>
                  <h2 className="inmobi-modal-title">
                    {editingId
                      ? "Editar propiedad en renta"
                      : "Publicar propiedad en renta"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={resetModalState}
                  className="inmobi-modal-close"
                  aria-label="Cerrar modal"
                >
                  ✕
                </button>
              </div>

              <div className="inmobi-modal-nav">
                <button
                  type="button"
                  className="inmobi-modal-nav-pill"
                  onClick={() => scrollToModalSection("sec-datos")}
                >
                  1. Datos y medidas
                </button>
                <button
                  type="button"
                  className="inmobi-modal-nav-pill"
                  onClick={() => scrollToModalSection("sec-ubicacion")}
                >
                  2. Ubicación
                </button>
                <button
                  type="button"
                  className="inmobi-modal-nav-pill"
                  onClick={() => scrollToModalSection("sec-amenidades")}
                >
                  3. Amenidades ({formData.amenity_ids.length})
                </button>
                <button
                  type="button"
                  className="inmobi-modal-nav-pill"
                  onClick={() => scrollToModalSection("sec-fotos")}
                >
                  4. Fotografías ({totalFotosActuales})
                </button>
              </div>

              <div className="inmobi-modal-body" ref={modalBodyRef}>
                {errorMsg && (
                  <div className="inmobi-modal-alert-error">
                    <strong>Revisa los siguientes datos:</strong> {errorMsg}
                  </div>
                )}

                <section id="sec-datos" className="inmobi-form-section">
                  <div className="inmobi-section-head">
                    <span className="inmobi-step-badge">1</span>
                    <div>
                      <h3>Datos de renta, superficies y características</h3>
                      <p>
                        Define renta, mantenimiento, áreas construida y de terreno, estacionamientos, pisos y antigüedad.
                      </p>
                    </div>
                  </div>

                  <div className="inmobi-form-grid-3">
                    <div className="inmobi-field inmobi-col-span-2">
                      <label>
                        Título de la publicación <span className="req">*</span>
                      </label>
                      <input
                        type="text"
                        name="listing_title"
                        placeholder="Ej. Departamento amueblado cerca de Blvd. Campestre"
                        value={formData.listing_title}
                        onChange={handleFieldChange}
                        className={fieldErrors.listing_title ? "input-error" : ""}
                      />
                      {fieldErrors.listing_title && (
                        <span className="field-error-text">
                          {fieldErrors.listing_title}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Tipo de inmueble <span className="req">*</span>
                      </label>
                      <select
                        name="property_type"
                        value={formData.property_type}
                        onChange={handleFieldChange}
                      >
                        <option value="apartment">Departamento</option>
                        <option value="house">Casa</option>
                        <option value="commercial">Local comercial</option>
                        <option value="office">Oficina</option>
                        <option value="land">Terreno</option>
                      </select>
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Renta mensual (MXN) <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="price"
                        min="1"
                        step="any"
                        placeholder="14500"
                        value={formData.price}
                        onChange={handleFieldChange}
                        className={fieldErrors.price ? "input-error" : ""}
                      />
                      {fieldErrors.price && (
                        <span className="field-error-text">
                          {fieldErrors.price}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>Mantenimiento mensual (MXN)</label>
                      <input
                        type="number"
                        name="maintenance_fee"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={formData.maintenance_fee}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.maintenance_fee ? "input-error" : ""
                        }
                      />
                      {fieldErrors.maintenance_fee && (
                        <span className="field-error-text">
                          {fieldErrors.maintenance_fee}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>Estado de arrendamiento</label>
                      <select
                        name="listing_status"
                        value={formData.listing_status}
                        onChange={handleFieldChange}
                      >
                        <option value="active">Disponible</option>
                        <option value="closed">Arrendada / Contrato activo</option>
                        <option value="cancelled">Dada de baja</option>
                      </select>
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Área construida (m²) <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="built_area_sqm"
                        min="0"
                        step="any"
                        placeholder="120"
                        value={formData.built_area_sqm}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.built_area_sqm ? "input-error" : ""
                        }
                      />
                      {fieldErrors.built_area_sqm && (
                        <span className="field-error-text">
                          {fieldErrors.built_area_sqm}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Área terreno (m²) <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="lot_size_sqm"
                        min="1"
                        step="any"
                        placeholder="120"
                        value={formData.lot_size_sqm}
                        onChange={handleFieldChange}
                        className={fieldErrors.lot_size_sqm ? "input-error" : ""}
                      />
                      {fieldErrors.lot_size_sqm && (
                        <span className="field-error-text">
                          {fieldErrors.lot_size_sqm}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Recámaras <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="bedrooms"
                        min="0"
                        step="1"
                        value={formData.bedrooms}
                        onChange={handleFieldChange}
                        className={fieldErrors.bedrooms ? "input-error" : ""}
                      />
                      {fieldErrors.bedrooms && (
                        <span className="field-error-text">
                          {fieldErrors.bedrooms}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Baños completos <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="full_bathrooms"
                        min="0"
                        step="1"
                        value={formData.full_bathrooms}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.full_bathrooms ? "input-error" : ""
                        }
                      />
                      {fieldErrors.full_bathrooms && (
                        <span className="field-error-text">
                          {fieldErrors.full_bathrooms}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Medios baños <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="half_bathrooms"
                        min="0"
                        step="1"
                        value={formData.half_bathrooms}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.half_bathrooms ? "input-error" : ""
                        }
                      />
                      {fieldErrors.half_bathrooms && (
                        <span className="field-error-text">
                          {fieldErrors.half_bathrooms}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Estacionamientos <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="parking_spaces"
                        min="0"
                        step="1"
                        placeholder="1"
                        value={formData.parking_spaces}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.parking_spaces ? "input-error" : ""
                        }
                      />
                      {fieldErrors.parking_spaces && (
                        <span className="field-error-text">
                          {fieldErrors.parking_spaces}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Pisos / niveles <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="stories_floors"
                        min="1"
                        step="1"
                        placeholder="1"
                        value={formData.stories_floors}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.stories_floors ? "input-error" : ""
                        }
                      />
                      {fieldErrors.stories_floors && (
                        <span className="field-error-text">
                          {fieldErrors.stories_floors}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Antigüedad (años) <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        name="property_age_years"
                        min="0"
                        step="1"
                        placeholder="0"
                        value={formData.property_age_years}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.property_age_years ? "input-error" : ""
                        }
                      />
                      {fieldErrors.property_age_years && (
                        <span className="field-error-text">
                          {fieldErrors.property_age_years}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field inmobi-col-span-3">
                      <label>
                        Condiciones de renta y descripción{" "}
                        <span className="req">*</span>
                      </label>
                      <textarea
                        name="description"
                        rows="3"
                        placeholder="Ej. Contrato mínimo 12 meses, 1 mes de depósito, servicios incluidos o por cuenta del inquilino..."
                        value={formData.description}
                        onChange={handleFieldChange}
                        className={fieldErrors.description ? "input-error" : ""}
                      />
                      {fieldErrors.description && (
                        <span className="field-error-text">
                          {fieldErrors.description}
                        </span>
                      )}
                    </div>
                  </div>
                </section>

                <section id="sec-ubicacion" className="inmobi-form-section">
                  <div className="inmobi-section-head inmobi-section-head-split">
                    <div className="inmobi-section-head-left">
                      <span className="inmobi-step-badge">2</span>
                      <div>
                        <h3>Ubicación del inmueble</h3>
                        <p>
                          Haz clic en el mapa o arrastra el marcador para autocompletar la dirección.
                        </p>
                      </div>
                    </div>

                    <div className="inmobi-map-controls">
                      <span className="inmobi-coords-pill">
                        {loadingGeo
                          ? "Obteniendo dirección..."
                          : `${formData.latitude}, ${formData.longitude}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWheelZoomEnabled((prev) => !prev)}
                        className={`inmobi-wheel-btn ${wheelZoomEnabled ? "active" : ""}`}
                      >
                        {wheelZoomEnabled
                          ? "Zoom con rueda: Activo"
                          : "Zoom con rueda: Bloqueado"}
                      </button>
                    </div>
                  </div>

                  <div ref={mapContainerRef} className="inmobi-map-box" />

                  <div className="inmobi-form-grid-3">
                    <div className="inmobi-field inmobi-col-span-2">
                      <label>
                        Calle y número <span className="req">*</span>
                      </label>
                      <input
                        type="text"
                        name="street_address"
                        placeholder="Ej. Prolongación Calzada de los Héroes 410"
                        value={formData.street_address}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.street_address ? "input-error" : ""
                        }
                      />
                      {fieldErrors.street_address && (
                        <span className="field-error-text">
                          {fieldErrors.street_address}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Colonia <span className="req">*</span>
                      </label>
                      <input
                        type="text"
                        name="neighborhood"
                        placeholder="Ej. Valle del Campestre"
                        value={formData.neighborhood}
                        onChange={handleFieldChange}
                        className={fieldErrors.neighborhood ? "input-error" : ""}
                      />
                      {fieldErrors.neighborhood && (
                        <span className="field-error-text">
                          {fieldErrors.neighborhood}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>Código Postal</label>
                      <input
                        type="text"
                        name="postal_code"
                        maxLength={5}
                        placeholder="37150"
                        value={formData.postal_code}
                        onChange={handleFieldChange}
                        className={fieldErrors.postal_code ? "input-error" : ""}
                      />
                      {fieldErrors.postal_code && (
                        <span className="field-error-text">
                          {fieldErrors.postal_code}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Ciudad <span className="req">*</span>
                      </label>
                      <input
                        type="text"
                        name="city"
                        value={formData.city}
                        onChange={handleFieldChange}
                        className={fieldErrors.city ? "input-error" : ""}
                      />
                      {fieldErrors.city && (
                        <span className="field-error-text">
                          {fieldErrors.city}
                        </span>
                      )}
                    </div>

                    <div className="inmobi-field">
                      <label>
                        Estado <span className="req">*</span>
                      </label>
                      <input
                        type="text"
                        name="state_province"
                        value={formData.state_province}
                        onChange={handleFieldChange}
                        className={
                          fieldErrors.state_province ? "input-error" : ""
                        }
                      />
                      {fieldErrors.state_province && (
                        <span className="field-error-text">
                          {fieldErrors.state_province}
                        </span>
                      )}
                    </div>
                  </div>
                </section>

                <section id="sec-amenidades" className="inmobi-form-section">
                  <div className="inmobi-section-head inmobi-section-head-split">
                    <div className="inmobi-section-head-left">
                      <span className="inmobi-step-badge">3</span>
                      <div>
                        <h3>Amenidades y equipamiento</h3>
                        <p>
                          Opcional: selecciona las amenidades incluidas en la renta.
                        </p>
                      </div>
                    </div>

                    <span className="inmobi-counter-badge">
                      {formData.amenity_ids.length} seleccionada(s)
                    </span>
                  </div>

                  {amenities.length === 0 ? (
                    <p className="field-hint">
                      No hay amenidades disponibles en este momento.
                    </p>
                  ) : (
                    <div className="inmobi-amenities-chips">
                      {amenities.map((am) => {
                        const id = am.id ?? am.amenity_id;
                        const label = am.name ?? am.title ?? `Amenidad ${id}`;
                        const checked = formData.amenity_ids.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleAmenityToggle(id)}
                            className={`inmobi-amenity-chip ${checked ? "selected" : ""}`}
                          >
                            <span className="chip-check">
                              {checked ? "✓" : "+"}
                            </span>
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section id="sec-fotos" className="inmobi-form-section">
                  <div className="inmobi-section-head inmobi-section-head-split">
                    <div className="inmobi-section-head-left">
                      <span className="inmobi-step-badge">4</span>
                      <div>
                        <h3>Galería fotográfica</h3>
                        <p>
                          Opcional: sube varias fotos para activar el carrusel en la card o déjalo sin foto.
                        </p>
                      </div>
                    </div>

                    <span className="inmobi-counter-badge">
                      {totalFotosActuales} foto(s)
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImagesSelect}
                    style={{ display: "none" }}
                  />

                  <div
                    className={`inmobi-dropzone ${isDraggingFiles ? "dragging" : ""}`}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFiles(true);
                    }}
                    onDragLeave={() => setIsDraggingFiles(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFiles(false);
                      appendImageFiles(e.dataTransfer.files);
                    }}
                  >
                    <span className="dropzone-title">
                      Arrastra tus fotografías aquí o haz clic para seleccionar
                    </span>
                    <span className="dropzone-sub">
                      Formatos compatibles: JPG, PNG, WEBP
                    </span>
                  </div>

                  {(existingImages.length > 0 || selectedImages.length > 0) && (
                    <div className="inmobi-preview-grid">
                      {existingImages.map((img, idx) => {
                        const rawSrc = extractRawImagePath(img);
                        const displaySrc = resolveBackendMediaUrl(rawSrc);
                        if (!displaySrc) return null;
                        return (
                          <div
                            key={`existing-${idx}`}
                            className="inmobi-preview-item"
                          >
                            {idx === 0 && (
                              <span className="preview-primary-tag">
                                Portada
                              </span>
                            )}
                            <img src={displaySrc} alt={`Guardada ${idx + 1}`} />
                            <button
                              type="button"
                              onClick={() =>
                                setExistingImages((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              title="Quitar imagen"
                              className="preview-remove-btn"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}

                      {selectedImages.map((img, idx) => {
                        const isPortada =
                          existingImages.length === 0 && idx === 0;
                        return (
                          <div
                            key={img.previewUrl}
                            className="inmobi-preview-item"
                          >
                            {isPortada && (
                              <span className="preview-primary-tag">
                                Portada
                              </span>
                            )}
                            <img
                              src={img.previewUrl}
                              alt={`Vista previa ${idx + 1}`}
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              title="Quitar imagen"
                              className="preview-remove-btn"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>

              <div className="inmobi-modal-footer">
                <span className="inmobi-footer-note">
                  Los campos marcados con <span className="req">*</span> son
                  obligatorios.
                </span>

                <div className="inmobi-footer-actions">
                  <button
                    type="button"
                    onClick={resetModalState}
                    className="inmobi-btn-secondary"
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-publicar-propiedad"
                  >
                    {submitting
                      ? "Guardando..."
                      : editingId
                        ? "Guardar cambios"
                        : "Publicar renta"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        <div className="stats-cards-grid">
          <StatCard
            icon="🔑"
            value={String(disponiblesList.length)}
            label="Disponibles"
            iconBg="#f0f7f6"
            iconColor="#3E9B94"
          />
          <StatCard
            icon="📄"
            value={String(arrendadasCount)}
            label="Arrendadas"
            iconBg="#eff6ff"
            iconColor="#3b82f6"
          />
          <StatCard
            icon="💵"
            value={formatCurrency(totalRentaMensual)}
            label="Renta mensual disponible"
            iconBg="#fef3c7"
            iconColor="#d97706"
          />
        </div>

        {loadingProps ? (
          <p style={{ padding: "24px 0" }}>
            Cargando tus propiedades en renta desde el backend...
          </p>
        ) : propiedadesRenta.length === 0 ? (
          <div
            style={{
              padding: "28px",
              background: "#ffffff",
              color: "#334155",
              borderRadius: "12px",
              textAlign: "center",
            }}
          >
            <p style={{ marginBottom: "12px" }}>
              Aún no tienes propiedades en renta registradas en tu cuenta.
            </p>
            <button
              type="button"
              className="btn-publicar-propiedad"
              onClick={() => {
                resetModalState();
                setShowForm(true);
              }}
            >
              + Publicar mi primera renta
            </button>
          </div>
        ) : (
          <div className="propiedades-grid">
            {propiedadesRenta.map((prop) => (
              <PropiedadCard
                key={prop.id}
                propiedad={prop}
                onEditClick={openEditModal}
                onActionClick={handleToggleStatus}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="principal-footer">
        <div className="footer-left-brand">
          <img src={Logo} alt="Logo" style={{ height: "22px" }} />
          <span>Inmobi Platform · Entorno Seguro</span>
        </div>
        <p>© 2026 Inmobi. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}