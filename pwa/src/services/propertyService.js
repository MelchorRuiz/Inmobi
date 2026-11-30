import { API_URL, DEFAULT_PROPERTY_IMAGE } from "../config/apiConfig";

const buildAuthHeaders = (token, isJson = true) => {
  const headers = {};
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

const getFriendlyServiceError = async (response, fallback) => {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail
        .map((err) => `${Array.isArray(err.loc) ? err.loc.join(".") : "campo"}: ${err.msg}`)
        .join(", ");
    }
    if (typeof data?.message === "string") return data.message;
  } catch {
    // Respuesta sin cuerpo JSON
  }
  return fallback;
};

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

const resolveMediaUrl = (rawUrl) => {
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
  return `${API_URL}${normalizedPath}`;
};

export const extractPropertyImages = (prop) => {
  if (!prop || typeof prop !== "object") return [DEFAULT_PROPERTY_IMAGE];

  const candidates = [];
  if (Array.isArray(prop.images)) {
    prop.images.forEach((img) => {
      const url =
        typeof img === "string"
          ? img
          : img?.file_url || img?.url || img?.image_url || img?.path;
      const resolved = resolveMediaUrl(url);
      if (resolved && !candidates.includes(resolved)) {
        candidates.push(resolved);
      }
    });
  }

  const singleFields = [
    prop.image_url,
    prop.imagen,
    prop.primary_image,
    prop.cover_url,
  ];
  singleFields.forEach((raw) => {
    const resolved = resolveMediaUrl(raw);
    if (resolved && !candidates.includes(resolved)) {
      candidates.push(resolved);
    }
  });

  return candidates.length > 0 ? candidates : [DEFAULT_PROPERTY_IMAGE];
};

export const formatPropertyLocation = (prop) => {
  if (!prop || typeof prop !== "object") return "León, Guanajuato";

  const parts = [
    prop.street_address,
    prop.neighborhood,
    prop.city,
    prop.state_province,
  ]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);

  return parts.length > 0 ? parts.join(", ") : "León, Guanajuato";
};

export const getMyPropertiesApi = async (token) => {
  const response = await fetch(`${API_URL}/properties/my-properties`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudieron cargar tus propiedades.")
    );
  }

  return extractList(await response.json());
};

export const createPropertyApi = async (propertyPayload, token) => {
  const response = await fetch(`${API_URL}/properties/`, {
    method: "POST",
    headers: buildAuthHeaders(token, true),
    credentials: "include",
    body: JSON.stringify(propertyPayload),
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo crear la propiedad.")
    );
  }

  return await response.json();
};

export const updatePropertyApi = async (propertyId, propertyPayload, token) => {
  const response = await fetch(`${API_URL}/properties/${propertyId}`, {
    method: "PUT",
    headers: buildAuthHeaders(token, true),
    credentials: "include",
    body: JSON.stringify(propertyPayload),
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo actualizar la propiedad.")
    );
  }

  return await response.json();
};

export const deletePropertyApi = async (propertyId, token, listingStatus = "cancelled") => {
  const query = listingStatus ? `?listing_status=${encodeURIComponent(listingStatus)}` : "";
  const response = await fetch(`${API_URL}/properties/${propertyId}${query}`, {
    method: "DELETE",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo dar de baja la propiedad.")
    );
  }

  if (response.status === 204) {
    return { ok: true };
  }

  try {
    return await response.json();
  } catch {
    return { ok: true };
  }
};

export const reactivatePropertyApi = async (propertyId, token) => {
  const response = await fetch(`${API_URL}/properties/${propertyId}/reactivate`, {
    method: "POST",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo reactivar la propiedad.")
    );
  }

  return await response.json();
};

export const getAmenitiesApi = async (token = null) => {
  const response = await fetch(`${API_URL}/amenities/`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudieron cargar las amenidades.")
    );
  }

  return extractList(await response.json());
};

export const uploadPropertyFileApi = async (file, token) => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_URL}/files/upload/`, {
    method: "POST",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "Error al subir el archivo.")
    );
  }

  const rawText = await response.text();
  try {
    return JSON.parse(rawText);
  } catch {
    return { url: rawText.replace(/^"+|"+$/g, "") };
  }
};

export const getPropertyByIdApi = async (propertyId, token = null) => {
  if (!propertyId) return null;

  const response = await fetch(`${API_URL}/properties/${propertyId}`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    return null;
  }

  return await response.json();
};

export const getAllPropertiesApi = async (token = null) => {
  const response = await fetch(`${API_URL}/properties/`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    return [];
  }

  return extractList(await response.json());
};