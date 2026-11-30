import { API_URL } from '../config/apiConfig';

const getFriendlyAuthError = async (response, context) => {
  try {
    const data = await response.json();
    const detail = typeof data?.detail === 'string' ? data.detail.toLowerCase() : '';

    if (context === 'login') {
      if (
        response.status === 403 ||
        detail.includes('verify') ||
        detail.includes('verif') ||
        detail.includes('unverified')
      ) {
        return 'Tu correo electrónico aún no ha sido verificado. Verifica tu cuenta antes de iniciar sesión.';
      }
      if (response.status === 401 || detail.includes('incorrect') || detail.includes('credentials')) {
        return 'El correo electrónico o la contraseña son incorrectos.';
      }
      return 'No se pudo iniciar sesión en este momento. Inténtalo de nuevo.';
    }

    if (context === 'register') {
      if (
        response.status === 409 ||
        detail.includes('already') ||
        detail.includes('exist') ||
        detail.includes('registered')
      ) {
        return 'Este correo electrónico ya está registrado. Intenta iniciar sesión.';
      }
      if (response.status === 422) {
        return 'Algunos datos no tienen el formato correcto. Revisa tu información e inténtalo de nuevo.';
      }
      return 'No se pudo completar el registro. Verifica tus datos e inténtalo más tarde.';
    }
  } catch {
    // Respuesta sin cuerpo JSON
  }

  return context === 'login'
    ? 'No fue posible iniciar sesión. Inténtalo más tarde.'
    : 'No fue posible crear tu cuenta. Inténtalo más tarde.';
};

export const extractUserProfileFields = (rawData) => {
  if (!rawData || typeof rawData !== 'object') {
    return {
      full_name: '',
      email: '',
      birth_date: '',
      avatar_url: '',
      role: '',
      phone: '',
      preference: 'rent',
      privacy_accepted: false,
    };
  }

  const root = rawData?.user && typeof rawData.user === 'object' ? rawData.user : rawData;
  const endUser =
    root?.end_user && typeof root.end_user === 'object'
      ? root.end_user
      : rawData?.end_user && typeof rawData.end_user === 'object'
        ? rawData.end_user
        : {};

  return {
    id: root?.id ?? root?.user_id ?? rawData?.id ?? rawData?.user_id ?? null,
    full_name: String(root?.full_name || root?.name || '').trim(),
    email: String(root?.email || '').trim().toLowerCase(),
    birth_date: root?.birth_date ? String(root.birth_date).slice(0, 10) : '',
    avatar_url: String(root?.avatar_url || '').trim(),
    email_verified: Boolean(root?.email_verified),
    role: String(root?.role || '').trim(),
    phone: String(endUser?.phone ?? root?.phone ?? '').replace(/\D/g, ''),
    preference:
      endUser?.preference === 'buy' || root?.preference === 'buy' ? 'buy' : 'rent',
    privacy_accepted:
      typeof endUser?.privacy_accepted === 'boolean'
        ? endUser.privacy_accepted
        : typeof root?.privacy_accepted === 'boolean'
          ? root.privacy_accepted
          : false,
  };
};

export const hasIncompleteProfile = (rawData) => {
  if (!rawData) return false;
  const fields = extractUserProfileFields(rawData);
  return !fields.full_name || !fields.phone || !fields.birth_date;
};

export const loginApi = async (email, password) => {
  let response;
  try {
    response = await fetch(`${API_URL}/auth/login/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        client_type: 'web',
      }),
    });
  } catch {
    throw new Error('No hay conexión con el servidor. Verifica tu conexión e inténtalo de nuevo.');
  }

  if (!response.ok) {
    const friendlyMsg = await getFriendlyAuthError(response, 'login');
    throw new Error(friendlyMsg);
  }

  return await response.json();
};

export const getMeApi = async (token) => {
  if (!token) return null;

  try {
    const response = await fetch(`${API_URL}/auth/me/`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      credentials: 'include',
    });

    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
};

export const registerApi = async (userData) => {
  const payload = {
    full_name: String(userData.full_name || '').trim(),
    email: String(userData.email || '').trim().toLowerCase(),
    password: String(userData.password || ''),
    phone: String(userData.phone || '').replace(/\D/g, ''),
    birth_date: String(userData.birth_date || ''),
    preference: String(userData.preference || 'rent'),
    privacy_accepted: Boolean(userData.privacy_accepted),
  };

  let response;
  try {
    response = await fetch(`${API_URL}/end-users/register/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('No hay conexión con el servidor. Verifica tu conexión e inténtalo de nuevo.');
  }

  if (!response.ok) {
    const friendlyMsg = await getFriendlyAuthError(response, 'register');
    throw new Error(friendlyMsg);
  }

  return await response.json();
};

export const logoutApi = async (token, refreshToken = null) => {
  try {
    await fetch(`${API_URL}/auth/logout/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({
        client_type: 'web',
        ...(refreshToken ? { refresh_token: refreshToken } : {}),
      }),
    });
  } catch {
    // Limpieza silenciosa si hay corte de red
  }
};

export const googleLoginApi = async (idToken) => {
  let response;
  try {
    response = await fetch(`${API_URL}/auth/google/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        id_token: idToken,
        client_type: 'web',
      }),
    });
  } catch {
    throw new Error('No hay conexión con el servidor. Verifica tu conexión e inténtalo de nuevo.');
  }

  if (!response.ok) {
    const friendlyMsg = await getFriendlyAuthError(response, 'login');
    throw new Error(friendlyMsg);
  }

  return await response.json();
};