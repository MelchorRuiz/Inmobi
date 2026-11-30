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
  }
  return fallback;
};

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.chats)) return data.chats;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

export const getChatsApi = async (token) => {
  const response = await fetch(`${API_URL}/chats/`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(
        response,
        "No se pudieron cargar las conversaciones."
      )
    );
  }

  return extractList(await response.json());
};

export const createOrGetChatApi = async (payload, token) => {
  const response = await fetch(`${API_URL}/chats/`, {
    method: "POST",
    headers: buildAuthHeaders(token, true),
    credentials: "include",
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(
        response,
        "No se pudo iniciar la conversación."
      )
    );
  }

  return await response.json();
};

export const getChatDetailApi = async (chatId, token) => {
  const response = await fetch(`${API_URL}/chats/${chatId}/`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo cargar la conversación.")
    );
  }

  return await response.json();
};

export const sendChatMessageApi = async (chatId, content, token) => {
  const response = await fetch(`${API_URL}/chats/${chatId}/messages/`, {
    method: "POST",
    headers: buildAuthHeaders(token, true),
    credentials: "include",
    body: JSON.stringify({
      content,
      message: content,
    }),
  });

  if (!response.ok) {
    throw new Error(
      await getFriendlyServiceError(response, "No se pudo enviar el mensaje.")
    );
  }

  return await response.json();
};

export const getOwnedPropertyIdsApi = async (token) => {
  const response = await fetch(`${API_URL}/properties/my-properties`, {
    method: "GET",
    headers: buildAuthHeaders(token, false),
    credentials: "include",
  });

  if (!response.ok) {
    return [];
  }

  return extractList(await response.json());
};