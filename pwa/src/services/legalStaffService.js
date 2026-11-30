import { API_URL } from "../config/apiConfig";

const buildHeaders = (token) => ({
  "Content-Type": "application/json",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

const parseErrorDetail = async (res, fallbackMessage) => {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail.map((d) => d?.msg || JSON.stringify(d)).join(", ");
    }
  } catch {
    // Respuesta sin cuerpo JSON
  }
  return fallbackMessage;
};

export const getLegalStaffListApi = async (token) => {
  const res = await fetch(`${API_URL}/legal-staff/`, {
    method: "GET",
    headers: buildHeaders(token),
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, "No se pudo obtener la lista de personal legal.")
    );
  }

  const data = await res.json();
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

export const getLegalStaffByIdApi = async (userId, token) => {
  const res = await fetch(`${API_URL}/legal-staff/${userId}/`, {
    method: "GET",
    headers: buildHeaders(token),
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, "No se pudo consultar el registro legal.")
    );
  }

  return await res.json();
};

export const createLegalStaffApi = async (payload, token) => {
  const res = await fetch(`${API_URL}/legal-staff/`, {
    method: "POST",
    headers: buildHeaders(token),
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, "No se pudo registrar el personal legal.")
    );
  }

  return await res.json();
};

export const updateLegalStaffApi = async (userId, payload, token) => {
  const res = await fetch(`${API_URL}/legal-staff/${userId}/`, {
    method: "PATCH",
    headers: buildHeaders(token),
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorDetail(res, "No se pudo actualizar el personal legal.")
    );
  }

  return await res.json();
};

export const deleteLegalStaffApi = async (userId, token) => {
  const res = await fetch(`${API_URL}/legal-staff/${userId}/`, {
    method: "DELETE",
    headers: buildHeaders(token),
    credentials: "include",
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(
      await parseErrorDetail(res, "No se pudo eliminar el registro legal.")
    );
  }

  return true;
};