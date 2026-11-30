import { useState, useEffect, useContext, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./Perfil.css";
import Logo from "../../assets/LogoTipo.png";
import NavBar from "../../components/NavBar.jsx";
import { UserContext } from "../../context/UserContext.jsx";
import {
  extractUserProfileFields,
  hasIncompleteProfile,
  getMeApi,
} from "../../services/authService";
import { uploadPropertyFileApi } from "../../services/propertyService";

const API_BASE_URL = "http://127.0.0.1:8000";
const PHOTOS_STORAGE_KEY = "inmobi_user_photos_v1";
const INVALID_URL_VALUES = new Set(["", "string", "null", "undefined", "none"]);

const isValidPhotoUrl = (val) => {
  if (!val || typeof val !== "string") return false;
  const clean = val.trim();
  if (!clean || INVALID_URL_VALUES.has(clean.toLowerCase())) return false;
  return (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("blob:") ||
    clean.startsWith("data:image/") ||
    clean.startsWith("/")
  );
};

const getUserPhotoKey = (u) => {
  const key = String(u?.email || u?.user_id || u?.id || "")
    .trim()
    .toLowerCase();
  return key || null;
};

const readStoredPhotoForUser = (u) => {
  const key = getUserPhotoKey(u);
  if (!key) return "";
  try {
    const map = JSON.parse(localStorage.getItem(PHOTOS_STORAGE_KEY) || "{}");
    const saved = map[key] || "";
    return isValidPhotoUrl(saved) ? saved : "";
  } catch {
    return "";
  }
};

const writeStoredPhotoForUser = (u, photoUrl) => {
  const key = getUserPhotoKey(u);
  if (!key) return;
  try {
    const map = JSON.parse(localStorage.getItem(PHOTOS_STORAGE_KEY) || "{}");
    if (isValidPhotoUrl(photoUrl) && !photoUrl.startsWith("blob:")) {
      map[key] = photoUrl.trim();
    } else if (!photoUrl) {
      delete map[key];
    }
    localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignorar error de almacenamiento
  }
};

const getInitials = (fullName, email) => {
  const source = (fullName || email || "IN").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const resolveMediaUrl = (rawUrl) => {
  if (!isValidPhotoUrl(rawUrl)) return "";
  const clean = rawUrl.trim();
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("blob:") ||
    clean.startsWith("data:")
  ) {
    return clean;
  }
  return `${API_BASE_URL}${clean.startsWith("/") ? clean : `/${clean}`}`;
};

export default function Perfil() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setUser } = useContext(UserContext);
  const fileInputRef = useRef(null);

  const needsCompletion =
    Boolean(location.state?.needsCompletion) || hasIncompleteProfile(user);

  const googleCandidate =
    user?.google_photo_url ||
    user?.googlePicture ||
    (user?.auth_provider === "google" ? user?.picture || user?.photoURL || "" : "");
  const googlePhotoUrl = isValidPhotoUrl(googleCandidate)
    ? googleCandidate.trim()
    : "";

  const [formData, setFormData] = useState({
    full_name: "",
    birth_date: "",
    phone: "",
    privacy_accepted: false,
    preference: "rent",
  });

  const [photoPreview, setPhotoPreview] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!user) return;
    const extracted = extractUserProfileFields(user);
    setFormData({
      full_name: extracted.full_name,
      birth_date: extracted.birth_date,
      phone: extracted.phone,
      privacy_accepted: extracted.privacy_accepted,
      preference: extracted.preference,
    });

    const candidates = [
      extracted.avatar_url,
      user.photo_url,
      user.picture,
      readStoredPhotoForUser(user),
    ];
    const validCurrent = candidates.find((c) => isValidPhotoUrl(c)) || "";
    setPhotoPreview(validCurrent);
  }, [user]);

  useEffect(() => {
    return () => {
      if (selectedFile?.previewUrl) {
        URL.revokeObjectURL(selectedFile.previewUrl);
      }
    };
  }, [selectedFile]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;

    if (selectedFile?.previewUrl) {
      URL.revokeObjectURL(selectedFile.previewUrl);
    }

    const previewUrl = URL.createObjectURL(file);
    setSelectedFile({ file, previewUrl });
    setPhotoPreview(previewUrl);
    setErrorMsg("");
    setSuccessMsg("");
  };

  const handleUseGooglePhoto = () => {
    if (!googlePhotoUrl) return;
    if (selectedFile?.previewUrl) {
      URL.revokeObjectURL(selectedFile.previewUrl);
    }
    setSelectedFile(null);
    setPhotoPreview(googlePhotoUrl);
    setErrorMsg("");
    setSuccessMsg(
      "Se seleccionó la foto de tu cuenta de Google. Guarda cambios para aplicarla."
    );
  };

  const handleRemovePhoto = () => {
    if (selectedFile?.previewUrl) {
      URL.revokeObjectURL(selectedFile.previewUrl);
    }
    setSelectedFile(null);
    setPhotoPreview("");
    setErrorMsg("");
    setSuccessMsg("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      if (!formData.privacy_accepted) {
        throw new Error(
          "Debes aceptar el aviso de privacidad para guardar tu perfil."
        );
      }

      let finalAvatarUrl =
        isValidPhotoUrl(photoPreview) && !photoPreview.startsWith("blob:")
          ? photoPreview.trim()
          : "";

      if (selectedFile?.file) {
        try {
          const uploadRes = await uploadPropertyFileApi(
            selectedFile.file,
            user?.token
          );
          const uploadedPath =
            uploadRes?.avatar_url ||
            uploadRes?.url ||
            uploadRes?.file_url ||
            uploadRes?.path ||
            uploadRes?.data?.url ||
            uploadRes?.data?.path;
          if (isValidPhotoUrl(uploadedPath)) {
            finalAvatarUrl = resolveMediaUrl(uploadedPath);
          }
        } catch {
          // Si no hay endpoint de subida, convertir a dataURL persistente
        }

        if (!finalAvatarUrl) {
          finalAvatarUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.readAsDataURL(selectedFile.file);
          });
        }
      }

      const cleanPhone = String(formData.phone || "").replace(/\D/g, "");
      const cleanBirthDate = formData.birth_date || null;

      const apiPayload = {
        full_name: formData.full_name.trim(),
        birth_date: cleanBirthDate,
        phone: cleanPhone,
        privacy_accepted: Boolean(formData.privacy_accepted),
        preference: formData.preference === "buy" ? "buy" : "rent",
        end_user: {
          phone: cleanPhone,
          privacy_accepted: Boolean(formData.privacy_accepted),
          preference: formData.preference === "buy" ? "buy" : "rent",
        },
      };

      let serverUser = {};

      if (user?.token) {
        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`,
        };

        const res = await fetch(`${API_BASE_URL}/users/me`, {
          method: "PUT",
          headers,
          body: JSON.stringify(apiPayload),
        });

        if (res.ok) {
          serverUser = await res.json().catch(() => ({}));
          const freshMe = await getMeApi(user.token);
          if (freshMe && typeof freshMe === "object") {
            serverUser = { ...serverUser, ...freshMe };
          }
        } else if (res.status === 400 || res.status === 422) {
          const errData = await res.json().catch(() => null);
          throw new Error(
            errData?.detail || "Revisa los datos ingresados en tu perfil."
          );
        }
      }

      const extractedServer = extractUserProfileFields(serverUser);
      const serverAvatar = isValidPhotoUrl(extractedServer.avatar_url)
        ? extractedServer.avatar_url.trim()
        : "";
      const resolvedAvatar = finalAvatarUrl || serverAvatar || "";

      const mergedUser = {
        ...(user || {}),
        ...(serverUser?.user && typeof serverUser.user === "object"
          ? serverUser.user
          : serverUser),
        full_name: extractedServer.full_name || apiPayload.full_name,
        birth_date: extractedServer.birth_date || formData.birth_date,
        phone: extractedServer.phone || cleanPhone,
        privacy_accepted:
          extractedServer.privacy_accepted || Boolean(formData.privacy_accepted),
        preference: extractedServer.preference || apiPayload.preference,
        end_user: {
          ...(user?.end_user || {}),
          ...(serverUser?.end_user || {}),
          phone: extractedServer.phone || cleanPhone,
          privacy_accepted:
            extractedServer.privacy_accepted || Boolean(formData.privacy_accepted),
          preference: extractedServer.preference || apiPayload.preference,
        },
        avatar_url: resolvedAvatar,
        photo_url: resolvedAvatar,
      };

      writeStoredPhotoForUser(mergedUser, resolvedAvatar);
      setUser(mergedUser);

      if (selectedFile?.previewUrl) {
        URL.revokeObjectURL(selectedFile.previewUrl);
      }
      setSelectedFile(null);
      setPhotoPreview(resolvedAvatar);
      setSuccessMsg("Tu perfil y foto se guardaron correctamente.");

      if (!hasIncompleteProfile(mergedUser) && location.state?.needsCompletion) {
        navigate("/principal", { replace: true });
      }
    } catch (err) {
      setErrorMsg(err.message || "No se pudo actualizar el perfil.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="perfil-page">
      <NavBar />

      <main className="perfil-main-container">
        <div className="perfil-header-row">
          <div>
            <span className="section-mini-tag">CUENTA INMOBI</span>
            <h1>Mi perfil</h1>
            <p>
              Actualiza tus datos personales, preferencia inmobiliaria y fotografía de perfil.
            </p>
          </div>

          {!needsCompletion && (
            <button
              type="button"
              className="perfil-btn-back"
              onClick={() => navigate("/principal")}
            >
              ← Volver al panel
            </button>
          )}
        </div>

        {needsCompletion && (
          <div className="perfil-alert perfil-alert-success">
            Completa los datos faltantes de tu perfil para continuar usando la plataforma.
          </div>
        )}

        {errorMsg && (
          <div className="perfil-alert perfil-alert-error">{errorMsg}</div>
        )}
        {successMsg && (
          <div className="perfil-alert perfil-alert-success">{successMsg}</div>
        )}

        <form onSubmit={handleSubmit} className="perfil-card-grid">
          <aside className="perfil-photo-card">
            <div className="perfil-avatar-preview-wrap">
              {isValidPhotoUrl(photoPreview) ? (
                <img
                  src={photoPreview}
                  alt={formData.full_name || "Foto de perfil"}
                  className="perfil-avatar-img"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="perfil-avatar-initials">
                  {getInitials(formData.full_name, user?.email)}
                </div>
              )}
            </div>

            <h3>{formData.full_name || "Usuario Inmobi"}</h3>
            <p className="perfil-email-sub">{user?.email || "Cuenta activa"}</p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />

            <div className="perfil-photo-actions">
              <button
                type="button"
                className="perfil-btn-primary"
                onClick={() => fileInputRef.current?.click()}
              >
                Subir foto propia
              </button>

              {googlePhotoUrl && (
                <button
                  type="button"
                  className="perfil-btn-google"
                  onClick={handleUseGooglePhoto}
                >
                  Usar foto de Google
                </button>
              )}

              {isValidPhotoUrl(photoPreview) && (
                <button
                  type="button"
                  className="perfil-btn-ghost"
                  onClick={handleRemovePhoto}
                >
                  Quitar foto (usar iniciales)
                </button>
              )}
            </div>

            <small className="perfil-photo-hint">
              {googlePhotoUrl
                ? "Detectamos la foto vinculada a tu cuenta de Google. Puedes usarla o subir una imagen propia."
                : "Sube una foto en formato JPG, PNG o WEBP, o mantén tus iniciales."}
            </small>
          </aside>

          <section className="perfil-form-card">
            <h2>Información del perfil</h2>

            <div className="perfil-form-grid">
              <div className="perfil-field perfil-col-span-2">
                <label htmlFor="full_name">Nombre completo</label>
                <input
                  id="full_name"
                  type="text"
                  name="full_name"
                  placeholder="Tu nombre completo"
                  value={formData.full_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="perfil-field">
                <label htmlFor="birth_date">Fecha de nacimiento</label>
                <input
                  id="birth_date"
                  type="date"
                  name="birth_date"
                  value={formData.birth_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="perfil-field">
                <label htmlFor="phone">Teléfono</label>
                <input
                  id="phone"
                  type="tel"
                  name="phone"
                  placeholder="477 000 0000"
                  value={formData.phone}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="perfil-field perfil-col-span-2">
                <label htmlFor="preference">Preferencia principal</label>
                <select
                  id="preference"
                  name="preference"
                  value={formData.preference}
                  onChange={handleChange}
                >
                  <option value="rent">Rentar (rent)</option>
                  <option value="buy">Comprar (buy)</option>
                </select>
              </div>

              <div className="perfil-field perfil-col-span-2">
                <label className="perfil-checkbox-row">
                  <input
                    type="checkbox"
                    name="privacy_accepted"
                    checked={formData.privacy_accepted}
                    onChange={handleChange}
                    required
                  />
                  <span>Acepto el aviso de privacidad y tratamiento de datos</span>
                </label>
              </div>
            </div>

            <div className="perfil-footer-actions">
              <button
                type="submit"
                className="perfil-btn-primary"
                disabled={saving}
              >
                {saving ? "Guardando cambios..." : "Guardar perfil"}
              </button>
            </div>
          </section>
        </form>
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