import { API_URL } from "../config/apiConfig";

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
        .map(
          (err) =>
            `${Array.isArray(err.loc) ? err.loc.join(".") : "campo"}: ${err.msg}`
        )
        .join(", ");
    }
    if (typeof data?.message === "string") return data.message;
  } catch {
    // Respuesta sin cuerpo JSON
  }
  return fallback;
};

export const updateMyProfileApi = async (profileData, token) => {
  const payload = {
    full_name: String(profileData.full_name || "").trim(),
    birth_date: String(profileData.birth_date || "").slice(0, 10),
    phone: String(profileData.phone || "").replace(/\D/g, ""),
    privacy_accepted: Boolean(profileData.privacy_accepted),
    preference: profileData.preference === "buy" ? "buy" : "rent",
  };

  const response = await fetch(`${API_URL}/end-users/me/`, {
    method: "PATCH",
    headers: buildAuthHeaders(token, true),
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo actualizar tu perfil.")
    );
  }

  return await response.json();
};