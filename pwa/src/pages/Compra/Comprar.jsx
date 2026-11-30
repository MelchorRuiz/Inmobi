import { useState, useEffect, useContext, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import "./Comprar.css";
import Logo from "../../assets/LogoTipo.png";
import casaHero from "../../assets/Inicio.png";
import NavBar from "../../components/NavBar.jsx";
import MapaSimulado from "../../components/MapaSimulado.jsx";
import { UserContext } from "../../context/UserContext.jsx";

const API_BASE_URL = "http://127.0.0.1:8000";
const GEOCODE_CACHE = new Map();

const PROPERTY_TYPE_LABELS = {
  house: "Casa",
  apartment: "Departamento",
  land: "Terreno",
  commercial: "Local comercial",
  office: "Oficina",
};

const formatCurrency = (val, decimals = 0) => {
  const num = Number(val);
  if (Number.isNaN(num)) return val || "$0 MXN";
  return (
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(num) + " MXN"
  );
};

const formatShortPin = (priceNum) => {
  if (!priceNum || Number.isNaN(priceNum)) return "$0";
  if (priceNum >= 1_000_000) {
    return `$${(priceNum / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  }
  if (priceNum >= 1_000) {
    return `$${Math.round(priceNum / 1_000)}k`;
  }
  return `$${priceNum}`;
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
    imgEntry.file_url ||
    imgEntry.url ||
    imgEntry.image_url ||
    imgEntry.path ||
    imgEntry.src ||
    null
  );
};

const isSalePropertyItem = (item) => {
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
    rawOp === "sale" ||
    rawOp.includes("sell") ||
    rawOp.includes("vent")
  );
};

const isOwnedByCurrentUser = (item, currentUserId, currentUserEmail) => {
  const ownerId =
    item.owner_user_id ??
    item.user_id ??
    item.owner?.user_id ??
    item.owner?.id ??
    null;

  const ownerEmail = String(
    item.owner_email ?? item.owner?.email ?? ""
  )
    .trim()
    .toLowerCase();

  if (
    currentUserId != null &&
    ownerId != null &&
    String(ownerId) === String(currentUserId)
  ) {
    return true;
  }

  if (currentUserEmail && ownerEmail && ownerEmail === currentUserEmail) {
    return true;
  }

  return false;
};

const parseCoordsFromItem = (item) => {
  const latRaw =
    item.latitude ??
    item.lat ??
    item.location?.lat ??
    item.location?.latitude ??
    item.coords?.lat ??
    null;
  const lngRaw =
    item.longitude ??
    item.lng ??
    item.lon ??
    item.location?.lng ??
    item.location?.lon ??
    item.location?.longitude ??
    item.coords?.lng ??
    null;

  const lat = latRaw !== null && latRaw !== "" ? Number(latRaw) : null;
  const lng = lngRaw !== null && lngRaw !== "" ? Number(lngRaw) : null;

  if (
    lat !== null &&
    lng !== null &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat !== 0 &&
    lng !== 0 &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    return { lat, lng };
  }
  return null;
};

const normalizeSaleListing = (item, index = 0) => {
  const id = item.property_id ?? item.id ?? item._id ?? index + 1;
  const ownerUserId =
    item.owner_user_id ??
    item.user_id ??
    item.owner?.user_id ??
    item.owner?.id ??
    null;

  const priceNum = Number(String(item.price ?? 0).replace(/[^0-9.]/g, "")) || 0;
  const builtArea = Number(item.built_area_sqm ?? 0) || 0;
  const lotArea = Number(item.lot_size_sqm ?? 0) || 0;
  const bedrooms = Number(item.bedrooms ?? 0) || 0;
  const fullBathrooms = Number(item.full_bathrooms ?? 0) || 0;
  const halfBathrooms = Number(item.half_bathrooms ?? 0) || 0;
  const parkingSpaces = Number(item.parking_spaces ?? 0) || 0;
  const storiesFloors = Number(item.stories_floors ?? 1) || 1;
  const propertyAge = Number(item.property_age_years ?? 0) || 0;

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
  const imagenes = uniqueImages.length > 0 ? uniqueImages : [casaHero];

  const streetLine = [
    item.street_address,
    item.neighborhood,
    item.postal_code ? `CP ${item.postal_code}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const cityLine = [item.city, item.state_province, item.country || "México"]
    .filter(Boolean)
    .join(", ");

  const ubicacionCorta =
    [item.neighborhood, item.city, item.state_province]
      .filter(Boolean)
      .join(", ") || "León, Guanajuato";

  const geocodeQuery = [
    item.street_address,
    item.neighborhood,
    item.postal_code,
    item.city || "León",
    item.state_province || "Guanajuato",
    item.country || "México",
  ]
    .filter(Boolean)
    .join(", ");

  const directCoords = parseCoordsFromItem(item);
  const coordenadas = directCoords ? [directCoords.lat, directCoords.lng] : null;

  const estimation = item.price_estimation || null;
  const estimatedPrice = estimation?.estimated_price
    ? Number(estimation.estimated_price)
    : priceNum;
  const minPrice = estimation?.min_price
    ? Number(estimation.min_price)
    : Math.round(estimatedPrice * 0.92);
  const maxPrice = estimation?.max_price
    ? Number(estimation.max_price)
    : Math.round(estimatedPrice * 1.08);
  const confidenceScore =
    estimation?.confidence_score != null
      ? Math.round(
          Number(estimation.confidence_score) <= 1
            ? Number(estimation.confidence_score) * 100
            : Number(estimation.confidence_score)
        )
      : null;
  const modelVersion = estimation?.model_version || "IA Inmobi";

  let fairnessStatus = "fair";
  let fairnessLabel = "Precio justo certificado";
  if (estimatedPrice > 0 && priceNum > maxPrice) {
    fairnessStatus = "above";
    fairnessLabel = "Por encima del precio justo";
  } else if (estimatedPrice > 0 && priceNum < minPrice) {
    fairnessStatus = "below";
    fairnessLabel = "Oportunidad bajo precio justo";
  }

  const amenidadesList = Array.isArray(item.amenities)
    ? item.amenities
        .map((a) => (typeof a === "string" ? a : a?.name || a?.title || ""))
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    id,
    ownerUserId,
    rawItem: item,
    titulo: item.listing_title || "Propiedad en venta",
    tipoInmueble:
      PROPERTY_TYPE_LABELS[item.property_type] || item.property_type || "Casa",
    ubicacion: ubicacionCorta,
    direccionExacta: streetLine || ubicacionCorta,
    ciudadCompleta: cityLine,
    geocodeQuery,
    latitude: directCoords?.lat ?? null,
    longitude: directCoords?.lng ?? null,
    lat: directCoords?.lat ?? null,
    lng: directCoords?.lng ?? null,
    coordenadas,
    precio: formatCurrency(priceNum, 0),
    priceNumber: priceNum,
    valorCertificado: formatCurrency(estimatedPrice, 2),
    estimatedPrice,
    minPrice,
    maxPrice,
    confidenceScore,
    modelVersion,
    fairnessStatus,
    fairnessLabel,
    recamaras: `${bedrooms} rec`,
    bedroomsCount: bedrooms,
    banios: `${fullBathrooms} completos + ${halfBathrooms} medios`,
    baniosCorto: `${fullBathrooms}${halfBathrooms > 0 ? `.${halfBathrooms}` : ""} baños`,
    superficie: `${builtArea} m²`,
    builtArea,
    lotArea,
    storiesFloors,
    parkingSpaces,
    propertyAge,
    amenidades: amenidadesList,
    descripcion:
      item.description || "Propiedad verificada disponible para compraventa.",
    imagen: imagenes[0],
    imagenes,
    pinMapa: formatShortPin(priceNum),
  };
};

// Normaliza la respuesta de GET /journey/properties/{property_id}/progress
const normalizeJourneyProgress = (payload) => {
  if (!payload || typeof payload !== "object") {
    return { interested: false, steps: [], progressPct: 0 };
  }

  const rawSteps = Array.isArray(payload.steps)
    ? payload.steps
    : Array.isArray(payload.items)
      ? payload.items
      : Array.isArray(payload)
        ? payload
        : [];

  const steps = rawSteps
    .map((s, idx) => ({
      stepId: s.step_id ?? s.id ?? idx + 1,
      stepOrder: Number(s.step_order ?? idx + 1),
      title: s.title || s.step?.title || `Paso ${idx + 1}`,
      description: s.description || s.step?.description || "",
      completed: Boolean(s.is_completed ?? s.completed ?? s.done ?? false),
    }))
    .sort((a, b) => a.stepOrder - b.stepOrder);

  const interested =
    typeof payload.is_interested === "boolean"
      ? payload.is_interested
      : typeof payload.interested === "boolean"
        ? payload.interested
        : steps.length > 0;

  const completedCount = steps.filter((s) => s.completed).length;
  const progressPct =
    typeof payload.progress_percentage === "number"
      ? Math.round(payload.progress_percentage)
      : typeof payload.percentage === "number"
        ? Math.round(payload.percentage)
        : steps.length > 0
          ? Math.round((completedCount / steps.length) * 100)
          : 0;

  return {
    interested,
    steps,
    progressPct,
  };
};

export default function Comprar() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext);

  const [propiedades, setPropiedades] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  // Búsqueda y filtros
  const [busqueda, setBusqueda] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterType, setFilterType] = useState("all");
  const [minBeds, setMinBeds] = useState("0");
  const [maxBudget, setMaxBudget] = useState("");
  const [fairnessFilter, setFairnessFilter] = useState("all");

  // Modales: Calcular costo real y Mi progreso
  const [showCostModal, setShowCostModal] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);

  // Estado del Journey conectado a backend por property_id
  const [journeyByProperty, setJourneyByProperty] = useState({});
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [updatingStepId, setUpdatingStepId] = useState(null);

  // Parámetros de calculadora de costo real de compra
  const [downPaymentPct, setDownPaymentPct] = useState(20);
  const [notaryPct, setNotaryPct] = useState(5);
  const [appraisalFee, setAppraisalFee] = useState(6500);
  const [loanYears, setLoanYears] = useState(20);
  const [annualRate, setAnnualRate] = useState(10.5);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 4000);
  };

  const getAuthHeaders = useCallback(() => {
    const headers = { "Content-Type": "application/json" };
    if (user?.token) {
      headers.Authorization = `Bearer ${user.token}`;
    }
    return headers;
  }, [user?.token]);

  const resolveRealCoordinates = useCallback(async (items) => {
    const resolved = [...items];

    for (let i = 0; i < resolved.length; i += 1) {
      const prop = resolved[i];
      if (Array.isArray(prop.coordenadas) && prop.coordenadas.length === 2) {
        continue;
      }

      const query = prop.geocodeQuery;
      if (!query) continue;

      if (GEOCODE_CACHE.has(query)) {
        const cached = GEOCODE_CACHE.get(query);
        if (cached) {
          resolved[i] = {
            ...prop,
            latitude: cached.lat,
            longitude: cached.lng,
            lat: cached.lat,
            lng: cached.lng,
            coordenadas: [cached.lat, cached.lng],
          };
        }
        continue;
      }

      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=mx&q=${encodeURIComponent(
          query
        )}`;
        const resp = await fetch(url, {
          headers: { Accept: "application/json" },
        });
        if (resp.ok) {
          const results = await resp.json();
          if (Array.isArray(results) && results.length > 0) {
            const lat = Number(results[0].lat);
            const lng = Number(results[0].lon);
            if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
              GEOCODE_CACHE.set(query, { lat, lng });
              resolved[i] = {
                ...prop,
                latitude: lat,
                longitude: lng,
                lat,
                lng,
                coordenadas: [lat, lng],
              };
            } else {
              GEOCODE_CACHE.set(query, null);
            }
          } else {
            GEOCODE_CACHE.set(query, null);
          }
        }
      } catch {
        // Conservar sin coordenadas inventadas
      }
    }

    return resolved;
  }, []);

  const fetchSaleProperties = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `${API_BASE_URL}/properties/?operation_type=sale&limit=100`,
        { headers: getAuthHeaders() }
      );

      if (!res.ok) {
        throw new Error("No se pudieron cargar las propiedades en venta.");
      }

      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : [];

      const currentUserId = user?.user_id ?? user?.id ?? null;
      const currentUserEmail = String(user?.email ?? "").trim().toLowerCase();

      const onlySales = rawList
        .filter(isSalePropertyItem)
        .filter((item) => !isOwnedByCurrentUser(item, currentUserId, currentUserEmail))
        .map((item, idx) => normalizeSaleListing(item, idx));

      setPropiedades(onlySales);
      if (onlySales.length > 0) {
        setSelectedId((prev) =>
          onlySales.some((p) => p.id === prev) ? prev : onlySales[0].id
        );
      } else {
        setSelectedId(null);
      }

      const withCoords = await resolveRealCoordinates(onlySales);
      setPropiedades(withCoords);
    } catch (err) {
      setErrorMsg(
        err.message || "Ocurrió un error al consultar el catálogo de compra."
      );
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, resolveRealCoordinates, user?.user_id, user?.id, user?.email]);

  useEffect(() => {
    fetchSaleProperties();
  }, [fetchSaleProperties]);

  const filteredProperties = useMemo(() => {
    return propiedades.filter((prop) => {
      const term = busqueda.trim().toLowerCase();
      const matchesSearch =
        !term ||
        prop.titulo.toLowerCase().includes(term) ||
        prop.ubicacion.toLowerCase().includes(term) ||
        prop.direccionExacta.toLowerCase().includes(term) ||
        prop.ciudadCompleta.toLowerCase().includes(term);

      const matchesType =
        filterType === "all" || prop.rawItem?.property_type === filterType;

      const bedsMinNum = Number(minBeds) || 0;
      const matchesBeds = prop.bedroomsCount >= bedsMinNum;

      const maxNum = Number(maxBudget);
      const matchesBudget =
        !maxBudget ||
        Number.isNaN(maxNum) ||
        maxNum <= 0 ||
        prop.priceNumber <= maxNum;

      const matchesFairness =
        fairnessFilter === "all" || prop.fairnessStatus === fairnessFilter;

      return (
        matchesSearch &&
        matchesType &&
        matchesBeds &&
        matchesBudget &&
        matchesFairness
      );
    });
  }, [propiedades, busqueda, filterType, minBeds, maxBudget, fairnessFilter]);

  const propiedadSeleccionada = useMemo(() => {
    if (filteredProperties.length === 0) return null;
    return (
      filteredProperties.find((p) => p.id === selectedId) ||
      filteredProperties[0]
    );
  }, [filteredProperties, selectedId]);

  // GET /journey/properties/{property_id}/progress
  const fetchPropertyJourney = useCallback(
    async (propertyId) => {
      if (!propertyId || !user?.token) return;
      setJourneyLoading(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/journey/properties/${propertyId}/progress`,
          { headers: getAuthHeaders() }
        );

        if (res.status === 404) {
          setJourneyByProperty((prev) => ({
            ...prev,
            [propertyId]: { interested: false, steps: [], progressPct: 0 },
          }));
          return;
        }

        if (!res.ok) {
          return;
        }

        const data = await res.json();
        const normalized = normalizeJourneyProgress(data);
        setJourneyByProperty((prev) => ({
          ...prev,
          [propertyId]: normalized,
        }));
      } catch {
        // Ignorar errores silenciosos de consulta de progreso
      } finally {
        setJourneyLoading(false);
      }
    },
    [user?.token, getAuthHeaders]
  );

  useEffect(() => {
    setActiveImgIdx(0);
    setLightboxOpen(false);
    if (propiedadSeleccionada?.id) {
      fetchPropertyJourney(propiedadSeleccionada.id);
    }
  }, [propiedadSeleccionada?.id, fetchPropertyJourney]);

  const handleSelectPropiedad = (prop) => {
    setSelectedId(prop.id);
    setActiveImgIdx(0);
  };

  const currentJourney = propiedadSeleccionada
    ? journeyByProperty[propiedadSeleccionada.id] || {
        interested: false,
        steps: [],
        progressPct: 0,
      }
    : { interested: false, steps: [], progressPct: 0 };

  const isInterested = currentJourney.interested;
  const journeySteps = currentJourney.steps;
  const completedStepsCount = journeySteps.filter((s) => s.completed).length;
  const progressPct = currentJourney.progressPct;

  // POST /journey/properties/{property_id}/interest
  const handleMarkInterest = async () => {
    if (!propiedadSeleccionada) return;
    if (!user?.token) {
      setErrorMsg("Inicia sesión para guardar tu seguimiento de compra.");
      return;
    }

    setJourneyLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `${API_BASE_URL}/journey/properties/${propiedadSeleccionada.id}/interest`,
        {
          method: "POST",
          headers: getAuthHeaders(),
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(
          errData?.detail || "No se pudo registrar el interés en la propiedad."
        );
      }

      const data = await res.json().catch(() => null);
      if (data && (Array.isArray(data.steps) || Array.isArray(data))) {
        setJourneyByProperty((prev) => ({
          ...prev,
          [propiedadSeleccionada.id]: {
            ...normalizeJourneyProgress(data),
            interested: true,
          },
        }));
      } else {
        await fetchPropertyJourney(propiedadSeleccionada.id);
      }

      showToast(
        `"${propiedadSeleccionada.titulo}" agregada a tu seguimiento de compra.`
      );
    } catch (err) {
      setErrorMsg(err.message || "Error al marcar interés.");
    } finally {
      setJourneyLoading(false);
    }
  };

  // DELETE /journey/properties/{property_id}/interest
  const handleRemoveInterest = async () => {
    if (!propiedadSeleccionada || !user?.token) return;

    setJourneyLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `${API_BASE_URL}/journey/properties/${propiedadSeleccionada.id}/interest`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!res.ok && res.status !== 204) {
        const errData = await res.json().catch(() => null);
        throw new Error(
          errData?.detail || "No se pudo quitar el seguimiento de la propiedad."
        );
      }

      setJourneyByProperty((prev) => ({
        ...prev,
        [propiedadSeleccionada.id]: {
          interested: false,
          steps: [],
          progressPct: 0,
        },
      }));
      setShowProgressModal(false);
      showToast("Propiedad eliminada de tu seguimiento.");
    } catch (err) {
      setErrorMsg(err.message || "Error al eliminar seguimiento.");
    } finally {
      setJourneyLoading(false);
    }
  };

  // PUT /journey/properties/{property_id}/steps/{step_id}
  const handleToggleStep = async (stepObj) => {
    if (!propiedadSeleccionada || !user?.token || !stepObj?.stepId) return;

    const nextCompleted = !stepObj.completed;
    setUpdatingStepId(stepObj.stepId);

    setJourneyByProperty((prev) => {
      const current = prev[propiedadSeleccionada.id];
      if (!current) return prev;
      const updatedSteps = current.steps.map((s) =>
        s.stepId === stepObj.stepId ? { ...s, completed: nextCompleted } : s
      );
      const doneCount = updatedSteps.filter((s) => s.completed).length;
      const nextPct =
        updatedSteps.length > 0
          ? Math.round((doneCount / updatedSteps.length) * 100)
          : 0;
      return {
        ...prev,
        [propiedadSeleccionada.id]: {
          ...current,
          steps: updatedSteps,
          progressPct: nextPct,
        },
      };
    });

    try {
      const res = await fetch(
        `${API_BASE_URL}/journey/properties/${propiedadSeleccionada.id}/steps/${stepObj.stepId}`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            is_completed: nextCompleted,
            completed: nextCompleted,
          }),
        }
      );

      if (!res.ok) {
        await fetchPropertyJourney(propiedadSeleccionada.id);
        return;
      }

      const data = await res.json().catch(() => null);
      if (data && (Array.isArray(data.steps) || Array.isArray(data))) {
        setJourneyByProperty((prev) => ({
          ...prev,
          [propiedadSeleccionada.id]: {
            ...normalizeJourneyProgress(data),
            interested: true,
          },
        }));
      }
    } catch {
      await fetchPropertyJourney(propiedadSeleccionada.id);
    } finally {
      setUpdatingStepId(null);
    }
  };

  const handleContactOwner = () => {
    if (!propiedadSeleccionada) return;
    navigate("/mensajes", {
      state: {
        propertyId: propiedadSeleccionada.id,
        propertyTitle: propiedadSeleccionada.titulo,
        ownerUserId: propiedadSeleccionada.ownerUserId,
        operationType: "sale",
        price: propiedadSeleccionada.priceNumber,
        location: propiedadSeleccionada.ubicacion,
        specs: `${propiedadSeleccionada.bedroomsCount} rec · ${propiedadSeleccionada.baniosCorto} · ${propiedadSeleccionada.superficie}`,
        image: propiedadSeleccionada.imagen,
      },
    });
  };

  const costBreakdown = useMemo(() => {
    const price = propiedadSeleccionada?.priceNumber || 0;
    const downPayment = (price * downPaymentPct) / 100;
    const notaryAndTaxes = (price * notaryPct) / 100;
    const appraisal = Number(appraisalFee) || 0;
    const initialCashNeeded = downPayment + notaryAndTaxes + appraisal;

    const loanAmount = Math.max(price - downPayment, 0);
    const monthlyRate = annualRate / 100 / 12;
    const totalMonths = loanYears * 12;
    let estimatedMonthlyMortgage = 0;

    if (loanAmount > 0 && monthlyRate > 0 && totalMonths > 0) {
      const factor = Math.pow(1 + monthlyRate, totalMonths);
      estimatedMonthlyMortgage =
        (loanAmount * (monthlyRate * factor)) / (factor - 1);
    } else if (loanAmount > 0 && totalMonths > 0) {
      estimatedMonthlyMortgage = loanAmount / totalMonths;
    }

    const recommendedNetIncome = estimatedMonthlyMortgage * 3;

    return {
      price,
      downPayment,
      notaryAndTaxes,
      appraisal,
      initialCashNeeded,
      loanAmount,
      estimatedMonthlyMortgage,
      recommendedNetIncome,
    };
  }, [
    propiedadSeleccionada?.priceNumber,
    downPaymentPct,
    notaryPct,
    appraisalFee,
    loanYears,
    annualRate,
  ]);

  const currentIndex = propiedadSeleccionada
    ? filteredProperties.findIndex((p) => p.id === propiedadSeleccionada.id)
    : -1;

  const activeFiltersCount = [
    filterType !== "all",
    Number(minBeds) > 0,
    Boolean(maxBudget),
    fairnessFilter !== "all",
  ].filter(Boolean).length;

  return (
    <div className="comprar-page">
      <NavBar />

      {/* Contenedor Principal */}
      <main className="comprar-main-container">
        {/* Cabecera */}
        <div className="comprar-header-flex">
          <div>
            <span className="section-mini-tag">MERCADO INMOBI</span>
            <h1>Comprar con precio justo</h1>
            <p>
              Explora inmuebles en venta en su ubicación real: cada precio se evalúa frente a su referencia de valor justo.
            </p>
          </div>

          <div className="search-map-bar">
            <div className="search-input-wrapper">
              <input
                type="text"
                placeholder="Buscar colonia, calle o ciudad..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={`btn-filtros ${showFilters ? "active" : ""}`}
              onClick={() => setShowFilters((prev) => !prev)}
            >
              <span>Filtros</span>
              {activeFiltersCount > 0 && (
                <span className="filter-count-pill">{activeFiltersCount}</span>
              )}
            </button>
          </div>
        </div>

        {/* Panel de Filtros */}
        {showFilters && (
          <div className="comprar-filters-panel">
            <div className="filters-top-presets">
              <span className="presets-label">Rangos rápidos:</span>
              {[
                { label: "Todos", val: "" },
                { label: "Hasta $1.5M", val: "1500000" },
                { label: "Hasta $3M", val: "3000000" },
                { label: "Hasta $5M", val: "5000000" },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`preset-chip ${
                    maxBudget === preset.val ? "selected" : ""
                  }`}
                  onClick={() => setMaxBudget(preset.val)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="comprar-filters-grid">
              <div className="filter-group">
                <label>Tipo de inmueble</label>
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                >
                  <option value="all">Todos los tipos</option>
                  <option value="house">Casa</option>
                  <option value="apartment">Departamento</option>
                  <option value="land">Terreno</option>
                  <option value="commercial">Local comercial</option>
                  <option value="office">Oficina</option>
                </select>
              </div>

              <div className="filter-group">
                <label>Recámaras mínimas</label>
                <select
                  value={minBeds}
                  onChange={(e) => setMinBeds(e.target.value)}
                >
                  <option value="0">Cualquiera</option>
                  <option value="1">1+ recámara</option>
                  <option value="2">2+ recámaras</option>
                  <option value="3">3+ recámaras</option>
                  <option value="4">4+ recámaras</option>
                </select>
              </div>

              <div className="filter-group">
                <label>Evaluación de precio</label>
                <select
                  value={fairnessFilter}
                  onChange={(e) => setFairnessFilter(e.target.value)}
                >
                  <option value="all">Todas las evaluaciones</option>
                  <option value="fair">Precio justo certificado</option>
                  <option value="below">Oportunidad bajo precio justo</option>
                  <option value="above">Por encima del precio justo</option>
                </select>
              </div>

              <div className="filter-group">
                <label>Presupuesto máximo (MXN)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Ej. 3500000"
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(e.target.value)}
                />
              </div>
            </div>

            <div className="filters-footer-actions">
              <span className="filters-result-count">
                {filteredProperties.length}{" "}
                {filteredProperties.length === 1
                  ? "propiedad disponible"
                  : "propiedades disponibles"}
              </span>
              <button
                type="button"
                className="btn-clear-filters"
                onClick={() => {
                  setBusqueda("");
                  setFilterType("all");
                  setMinBeds("0");
                  setMaxBudget("");
                  setFairnessFilter("all");
                }}
              >
                Restablecer filtros
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="comprar-alert comprar-alert-error">{errorMsg}</div>
        )}

        {toastMsg && (
          <div className="comprar-alert comprar-alert-success">{toastMsg}</div>
        )}

        {loading ? (
          <div className="comprar-empty-box">
            Cargando inmuebles en venta desde el catálogo...
          </div>
        ) : filteredProperties.length === 0 || !propiedadSeleccionada ? (
          <div className="comprar-empty-box">
            <p>
              No se encontraron propiedades de otros propietarios en venta con los criterios actuales.
            </p>
            <button
              type="button"
              className="btn-agendar-visita"
              style={{ maxWidth: "240px", margin: "14px auto 0" }}
              onClick={() => {
                setBusqueda("");
                setFilterType("all");
                setMinBeds("0");
                setMaxBudget("");
                setFairnessFilter("all");
              }}
            >
              Mostrar todas las propiedades
            </button>
          </div>
        ) : (
          <div className="map-and-detail-grid">
            {/* Columna Izquierda: Mapa en ubicación real + Catálogo en tarjetas */}
            <div className="comprar-left-column">
              <div className="map-card-shell">
                <div className="map-active-banner">
                  <span className="map-banner-dot" />
                  <span className="map-banner-address">
                    {propiedadSeleccionada.direccionExacta}
                  </span>
                </div>
                <MapaSimulado
                  propiedades={filteredProperties}
                  propiedadSeleccionada={propiedadSeleccionada}
                  onSelectPropiedad={handleSelectPropiedad}
                  watermarkText="Precio justo certificado"
                  watermarkColor="#3E9B94"
                />
              </div>

              <div className="comprar-mini-list">
                {filteredProperties.map((item) => {
                  const active = item.id === propiedadSeleccionada.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPropiedad(item)}
                      className={`comprar-mini-card ${active ? "selected" : ""}`}
                    >
                      <img src={item.imagen} alt={item.titulo} />
                      <div className="comprar-mini-card-info">
                        <span className="mini-type-tag">{item.tipoInmueble}</span>
                        <strong>{item.titulo}</strong>
                        <span className="mini-price">{item.precio}</span>
                        <span className="mini-loc">{item.direccionExacta}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Panel Derecho: Detalle completo con galería interactiva */}
            <div className="property-detail-panel">
              <div className="panel-top-row">
                <span className="prop-selected-indicator">
                  {propiedadSeleccionada.tipoInmueble} ·{" "}
                  {propiedadSeleccionada.titulo}
                </span>
                <span className="prop-counter">
                  {currentIndex + 1} de {filteredProperties.length}
                </span>
              </div>

              {/* Galería principal + tiras de fotos */}
              <div className="detail-gallery-section">
                <div
                  className="detail-img-wrapper"
                  onClick={() => setLightboxOpen(true)}
                  title="Haz clic para ver la foto ampliada"
                >
                  <img
                    src={
                      propiedadSeleccionada.imagenes[activeImgIdx] ||
                      propiedadSeleccionada.imagen
                    }
                    alt={`${propiedadSeleccionada.titulo} - foto ${
                      activeImgIdx + 1
                    }`}
                  />
                  <span
                    className={`badge-precio-justo ${
                      propiedadSeleccionada.fairnessStatus === "above"
                        ? "badge-fairness-above"
                        : ""
                    }`}
                  >
                    {propiedadSeleccionada.fairnessLabel}
                  </span>

                  <span className="gallery-counter-badge">
                    {activeImgIdx + 1} / {propiedadSeleccionada.imagenes.length}{" "}
                    fotos
                  </span>
                </div>

                {propiedadSeleccionada.imagenes.length > 1 && (
                  <div className="detail-thumbs-row">
                    {propiedadSeleccionada.imagenes.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveImgIdx(idx)}
                        className={`detail-thumb-btn ${
                          idx === activeImgIdx ? "active" : ""
                        }`}
                        aria-label={`Ver foto ${idx + 1}`}
                      >
                        <img src={imgUrl} alt={`Miniatura ${idx + 1}`} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="detail-content-box">
                <div className="detail-title-row">
                  <div>
                    <h3>{propiedadSeleccionada.titulo}</h3>
                    <p className="detail-ubicacion">
                      {propiedadSeleccionada.direccionExacta}
                      {propiedadSeleccionada.ciudadCompleta &&
                      propiedadSeleccionada.ciudadCompleta !==
                        propiedadSeleccionada.direccionExacta
                        ? ` · ${propiedadSeleccionada.ciudadCompleta}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="detail-price-box">
                  <h2>{propiedadSeleccionada.precio}</h2>
                  <button
                    type="button"
                    className="btn-calc-real-cost"
                    onClick={() => setShowCostModal(true)}
                  >
                    Calcular costo real
                  </button>
                </div>

                {/* Especificaciones completas */}
                <div className="specs-grid-box">
                  <div className="spec-box">
                    <span className="spec-label">Recámaras</span>
                    <span className="spec-val">
                      {propiedadSeleccionada.bedroomsCount}
                    </span>
                  </div>
                  <div className="spec-box">
                    <span className="spec-label">Baños</span>
                    <span className="spec-val">{propiedadSeleccionada.banios}</span>
                  </div>
                  <div className="spec-box">
                    <span className="spec-label">Construcción</span>
                    <span className="spec-val">
                      {propiedadSeleccionada.builtArea} m²
                    </span>
                  </div>
                  <div className="spec-box">
                    <span className="spec-label">Terreno</span>
                    <span className="spec-val">
                      {propiedadSeleccionada.lotArea} m²
                    </span>
                  </div>
                  <div className="spec-box">
                    <span className="spec-label">Pisos</span>
                    <span className="spec-val">
                      {propiedadSeleccionada.storiesFloors}
                    </span>
                  </div>
                  <div className="spec-box">
                    <span className="spec-label">Estacionamiento</span>
                    <span className="spec-val">
                      {propiedadSeleccionada.parkingSpaces}
                    </span>
                  </div>
                  <div className="spec-box">
                    <span className="spec-label">Antigüedad</span>
                    <span className="spec-val">
                      {propiedadSeleccionada.propertyAge === 0
                        ? "A estrenar"
                        : `${propiedadSeleccionada.propertyAge} años`}
                    </span>
                  </div>
                </div>

                {/* Amenidades y servicios */}
                {propiedadSeleccionada.amenidades.length > 0 && (
                  <div className="detail-amenities-block">
                    <h4>Amenidades y servicios</h4>
                    <div className="detail-amenities-list">
                      {propiedadSeleccionada.amenidades.map((am, i) => (
                        <span key={i} className="detail-amenity-pill">
                          {am}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bloque Precio Justo Sugerido */}
                <div className="fair-price-ai-card">
                  <span
                    className={`fair-price-tag ${
                      propiedadSeleccionada.fairnessStatus === "above"
                        ? "above"
                        : "fair"
                    }`}
                  >
                    {propiedadSeleccionada.fairnessLabel}
                  </span>
                  <div className="fair-price-label">Precio justo sugerido</div>
                  <div className="fair-price-amount">
                    {propiedadSeleccionada.valorCertificado}
                  </div>
                  <div className="fair-price-range">
                    Rango estimado: {formatCurrency(propiedadSeleccionada.minPrice, 2)}{" "}
                    a {formatCurrency(propiedadSeleccionada.maxPrice, 2)}
                  </div>

                  {propiedadSeleccionada.confidenceScore !== null && (
                    <div className="fair-price-confidence">
                      <div className="confidence-row">
                        <span>Confianza de estimación</span>
                        <span>{propiedadSeleccionada.confidenceScore}%</span>
                      </div>
                      <div className="confidence-bar-bg">
                        <div
                          className="confidence-bar-fill"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(5, propiedadSeleccionada.confidenceScore)
                            )}%`,
                          }}
                        />
                      </div>
                      <small>Modelo {propiedadSeleccionada.modelVersion}</small>
                    </div>
                  )}
                </div>

                <div className="detail-description-block">
                  <h4>Descripción</h4>
                  <p className="prop-description-text">
                    {propiedadSeleccionada.descripcion}
                  </p>
                </div>

                {/* Acciones conectadas a Journey API */}
                <div className="detail-actions-stack">
                  <button
                    type="button"
                    className="btn-contact-owner"
                    onClick={handleContactOwner}
                  >
                    Contactar al propietario
                  </button>

                  {!isInterested ? (
                    <button
                      type="button"
                      className="btn-agendar-visita"
                      onClick={handleMarkInterest}
                      disabled={journeyLoading}
                    >
                      {journeyLoading
                        ? "Registrando interés..."
                        : "Me interesa esta propiedad"}
                    </button>
                  ) : (
                    <div className="detail-actions-row">
                      <button
                        type="button"
                        className="btn-agendar-visita"
                        onClick={async () => {
                          await fetchPropertyJourney(propiedadSeleccionada.id);
                          setShowProgressModal(true);
                        }}
                        disabled={journeyLoading}
                      >
                        Mi progreso ({progressPct}%)
                      </button>
                      <button
                        type="button"
                        className="btn-breakdown"
                        onClick={handleRemoveInterest}
                        disabled={journeyLoading}
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Visor ampliado de galería de fotos */}
        {lightboxOpen && propiedadSeleccionada && (
          <div
            className="inmobi-modal-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxOpen(false);
            }}
          >
            <div className="inmobi-modal-card comprar-lightbox-modal">
              <div className="inmobi-modal-header">
                <div>
                  <span className="inmobi-modal-kicker">
                    GALERÍA · FOTO {activeImgIdx + 1} DE{" "}
                    {propiedadSeleccionada.imagenes.length}
                  </span>
                  <h2 className="inmobi-modal-title">
                    {propiedadSeleccionada.titulo}
                  </h2>
                </div>
                <button
                  type="button"
                  className="inmobi-modal-close"
                  onClick={() => setLightboxOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="lightbox-stage">
                <img
                  src={
                    propiedadSeleccionada.imagenes[activeImgIdx] ||
                    propiedadSeleccionada.imagen
                  }
                  alt={propiedadSeleccionada.titulo}
                />
              </div>

              {propiedadSeleccionada.imagenes.length > 1 && (
                <div className="lightbox-nav-bar">
                  <button
                    type="button"
                    className="btn-clear-filters"
                    onClick={() =>
                      setActiveImgIdx((prev) =>
                        prev === 0
                          ? propiedadSeleccionada.imagenes.length - 1
                          : prev - 1
                      )
                    }
                  >
                    Anterior
                  </button>
                  <div className="lightbox-dots">
                    {propiedadSeleccionada.imagenes.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`lightbox-dot ${
                          i === activeImgIdx ? "active" : ""
                        }`}
                        onClick={() => setActiveImgIdx(i)}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn-clear-filters"
                    onClick={() =>
                      setActiveImgIdx((prev) =>
                        prev === propiedadSeleccionada.imagenes.length - 1
                          ? 0
                          : prev + 1
                      )
                    }
                  >
                    Siguiente
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Calculadora de costo real de compra */}
        {showCostModal && propiedadSeleccionada && (
          <div
            className="inmobi-modal-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowCostModal(false);
            }}
          >
            <div className="inmobi-modal-card comprar-calc-modal">
              <div className="inmobi-modal-header">
                <div>
                  <span className="inmobi-modal-kicker">
                    CALCULADORA DE COSTOS · COMPRA
                  </span>
                  <h2 className="inmobi-modal-title">
                    {propiedadSeleccionada.titulo}
                  </h2>
                  <p className="calc-subtitle">
                    Valor publicado: {propiedadSeleccionada.precio}
                  </p>
                </div>
                <button
                  type="button"
                  className="inmobi-modal-close"
                  onClick={() => setShowCostModal(false)}
                >
                  ✕
                </button>
              </div>

              <div className="inmobi-modal-body">
                <div className="calc-section">
                  <h4>A. Efectivo inicial estimado al cierre</h4>

                  <div className="calc-control-card">
                    <div className="calc-control-top">
                      <span>Enganche ({downPaymentPct}%)</span>
                      <strong>
                        {formatCurrency(costBreakdown.downPayment, 2)}
                      </strong>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="80"
                      step="5"
                      value={downPaymentPct}
                      onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                    />
                  </div>

                  <div className="calc-control-card">
                    <div className="calc-control-top">
                      <span>
                        Escrituración, impuestos y derechos ({notaryPct}%)
                      </span>
                      <strong>
                        {formatCurrency(costBreakdown.notaryAndTaxes, 2)}
                      </strong>
                    </div>
                    <input
                      type="range"
                      min="3"
                      max="9"
                      step="0.5"
                      value={notaryPct}
                      onChange={(e) => setNotaryPct(Number(e.target.value))}
                    />
                  </div>

                  <div className="calc-control-card">
                    <div className="calc-control-top">
                      <span>Avalúo comercial y apertura (MXN)</span>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        value={appraisalFee}
                        onChange={(e) => setAppraisalFee(Number(e.target.value))}
                        className="calc-inline-input"
                      />
                    </div>
                  </div>

                  <div className="calc-summary-highlight">
                    <span>Total efectivo inicial estimado</span>
                    <strong>
                      {formatCurrency(costBreakdown.initialCashNeeded, 2)}
                    </strong>
                  </div>
                </div>

                <div className="calc-section">
                  <h4>B. Simulación de crédito hipotecario</h4>

                  <div className="calc-two-cols">
                    <div className="calc-control-card">
                      <label>Plazo del crédito</label>
                      <select
                        value={loanYears}
                        onChange={(e) => setLoanYears(Number(e.target.value))}
                      >
                        <option value={10}>10 años</option>
                        <option value={15}>15 años</option>
                        <option value={20}>20 años</option>
                      </select>
                    </div>

                    <div className="calc-control-card">
                      <label>Tasa anual estimada (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="25"
                        step="0.1"
                        value={annualRate}
                        onChange={(e) => setAnnualRate(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <div className="calc-summary-highlight secondary">
                    <div>
                      <span>Monto a financiar</span>
                      <small style={{ display: "block", color: "#64748b" }}>
                        {formatCurrency(costBreakdown.loanAmount, 0)}
                      </small>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span>Mensualidad estimada</span>
                      <strong>
                        {formatCurrency(
                          costBreakdown.estimatedMonthlyMortgage,
                          2
                        )}{" "}
                        / mes
                      </strong>
                    </div>
                  </div>

                  <div className="calc-solvency-tip">
                    <strong>Referencia de solvencia:</strong> Ingresos netos
                    mensuales sugeridos de al menos{" "}
                    <strong>
                      {formatCurrency(costBreakdown.recommendedNetIncome, 0)}
                    </strong>{" "}
                    (relación 3:1 frente a la mensualidad estimada).
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Mi progreso (Pasos asignados por el backend en /journey) */}
        {showProgressModal && propiedadSeleccionada && (
          <div
            className="inmobi-modal-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowProgressModal(false);
            }}
          >
            <div className="inmobi-modal-card comprar-calc-modal">
              <div className="inmobi-modal-header">
                <div>
                  <span className="inmobi-modal-kicker">
                    ACOMPAÑAMIENTO DE COMPRA
                  </span>
                  <h2 className="inmobi-modal-title">Mi progreso</h2>
                  <p className="calc-subtitle">
                    {propiedadSeleccionada.titulo}
                  </p>
                </div>
                <button
                  type="button"
                  className="inmobi-modal-close"
                  onClick={() => setShowProgressModal(false)}
                >
                  ✕
                </button>
              </div>

              <div className="inmobi-modal-body">
                <div className="progress-overview-card">
                  <div className="progress-overview-top">
                    <span>
                      {completedStepsCount} de {journeySteps.length} pasos
                      completados
                    </span>
                    <strong>{progressPct}%</strong>
                  </div>
                  <div className="confidence-bar-bg">
                    <div
                      className="confidence-bar-fill"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {journeySteps.length === 0 ? (
                  <p style={{ color: "#64748b", fontSize: "0.9rem" }}>
                    No se encontraron pasos asignados para esta propiedad.
                  </p>
                ) : (
                  <div className="progress-steps-list">
                    {journeySteps.map((stepObj) => {
                      const isUpdating = updatingStepId === stepObj.stepId;
                      return (
                        <button
                          key={stepObj.stepId}
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleToggleStep(stepObj)}
                          className={`progress-step-item ${
                            stepObj.completed ? "done" : ""
                          }`}
                        >
                          <span className="progress-step-circle">
                            {stepObj.completed ? "✓" : ""}
                          </span>
                          <div className="progress-step-texts">
                            <small>Paso {stepObj.stepOrder}</small>
                            <span>{stepObj.title}</span>
                            {stepObj.description && (
                              <p className="progress-step-desc">
                                {stepObj.description}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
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