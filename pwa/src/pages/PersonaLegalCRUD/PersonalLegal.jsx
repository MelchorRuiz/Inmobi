import { useState, useEffect, useContext, useCallback } from "react";
import "./PersonalLegal.css";
import NavBar from "../../components/NavBar.jsx";
import Logo from "../../assets/LogoTipo.png";
import { UserContext } from "../../context/UserContext.jsx";
import {
  getLegalStaffListApi,
  createLegalStaffApi,
  updateLegalStaffApi,
  deleteLegalStaffApi,
} from "../../services/legalStaffService.js";

const initialForm = {
  full_name: "",
  email: "",
  password: "",
  id_number: "",
  specialty: "",
  firm_name: "",
  phone: "",
};

const resolveStaffId = (item) =>
  item?.user_id ?? item?.id ?? item?.legal_staff_id ?? null;

const getInitials = (name) => {
  const clean = String(name || "PL").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
};

const formatPhoneDisplay = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return phone || "Sin teléfono";
};

export default function PersonalLegal() {
  const { user } = useContext(UserContext);

  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(initialForm);
  const [showPassword, setShowPassword] = useState(false);

  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const list = await getLegalStaffListApi(user?.token);
      setStaffList(Array.isArray(list) ? list : []);
    } catch (err) {
      setErrorMsg(err?.message || "Error al cargar el personal legal.");
    } finally {
      setLoading(false);
    }
  }, [user?.token]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormData(initialForm);
    setShowPassword(false);
    setErrorMsg("");
    setSuccessMsg("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    const id = resolveStaffId(item);
    const legalBlock = item?.legal_staff || {};
    setEditingId(id);
    setFormData({
      full_name: item?.full_name || "",
      email: item?.email || "",
      password: "",
      id_number: String(item?.id_number ?? legalBlock?.id_number ?? ""),
      specialty: String(item?.specialty ?? legalBlock?.specialty ?? ""),
      firm_name: String(item?.firm_name ?? legalBlock?.firm_name ?? ""),
      phone: String(item?.phone ?? legalBlock?.phone ?? "")
        .replace(/\D/g, "")
        .slice(0, 10),
    });
    setShowPassword(false);
    setErrorMsg("");
    setSuccessMsg("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setFormData(initialForm);
    setShowPassword(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "phone") {
      setFormData((prev) => ({
        ...prev,
        phone: value.replace(/\D/g, "").slice(0, 10),
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = () => {
    if (!formData.full_name.trim()) {
      return "El nombre completo es obligatorio.";
    }
    if (!formData.email.trim()) {
      return "El correo electrónico es obligatorio.";
    }
    if (!editingId) {
      if (formData.password.length < 8) {
        return "La contraseña debe tener al menos 8 caracteres.";
      }
    } else if (formData.password && formData.password.length < 8) {
      return "Si deseas cambiar la contraseña, debe tener al menos 8 caracteres.";
    }
    if (!String(formData.id_number).trim()) {
      return "El número de cédula es obligatorio.";
    }
    if (!formData.specialty.trim()) {
      return "La especialidad es obligatoria.";
    }
    if (formData.phone && formData.phone.length !== 10) {
      return "El teléfono es opcional, pero si lo ingresas debe tener 10 dígitos.";
    }
    return "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        full_name: formData.full_name.trim(),
        email: formData.email.trim().toLowerCase(),
        id_number: String(formData.id_number).trim(),
        specialty: formData.specialty.trim(),
        firm_name: formData.firm_name.trim() || null,
        phone: formData.phone.trim() || null,
      };

      if (formData.password) {
        payload.password = formData.password;
      }

      if (editingId != null) {
        await updateLegalStaffApi(editingId, payload, user?.token);
        setSuccessMsg("Personal legal actualizado correctamente.");
      } else {
        await createLegalStaffApi(payload, user?.token);
        setSuccessMsg("Personal legal registrado correctamente.");
      }

      closeModal();
      await fetchStaff();
    } catch (err) {
      setErrorMsg(err?.message || "No se pudo guardar el registro legal.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    const id = resolveStaffId(item);
    if (id == null) return;

    const confirmed = window.confirm(
      `¿Eliminar a "${item?.full_name || "este registro"}" de Personal Legal?`
    );
    if (!confirmed) return;

    setDeletingId(id);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      await deleteLegalStaffApi(id, user?.token);
      setSuccessMsg("Registro de personal legal eliminado.");
      await fetchStaff();
    } catch (err) {
      setErrorMsg(err?.message || "No se pudo eliminar el registro.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredStaff = staffList.filter((item) => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    const legalBlock = item?.legal_staff || {};
    const name = String(item?.full_name || "").toLowerCase();
    const email = String(item?.email || "").toLowerCase();
    const cedula = String(
      item?.id_number ?? legalBlock?.id_number ?? ""
    ).toLowerCase();
    const spec = String(
      item?.specialty ?? legalBlock?.specialty ?? ""
    ).toLowerCase();
    const firm = String(
      item?.firm_name ?? legalBlock?.firm_name ?? ""
    ).toLowerCase();
    return (
      name.includes(term) ||
      email.includes(term) ||
      cedula.includes(term) ||
      spec.includes(term) ||
      firm.includes(term)
    );
  });

  return (
    <div className="legal-page">
      <NavBar />

      <main className="legal-main">
        {/* Tarjeta superior de encabezado */}
        <section className="legal-hero-card">
          <div className="legal-header-row">
            <div>
              <span className="legal-tag">ADMINISTRACIÓN · LEGAL STAFF</span>
              <h1>Personal Legal</h1>
              <p>
                Administra el catálogo de abogados y asesores legales
                registrados en la plataforma Inmobi.
              </p>
            </div>

            <button
              type="button"
              className="legal-btn-primary"
              onClick={openCreateModal}
            >
              <span className="legal-btn-plus">+</span>
              <span>Nuevo Personal Legal</span>
            </button>
          </div>
        </section>

        {errorMsg && !modalOpen && (
          <div className="legal-alert legal-alert-error">
            <span>⚠️ {errorMsg}</span>
            <button
              type="button"
              className="legal-alert-close"
              onClick={() => setErrorMsg("")}
            >
              ✕
            </button>
          </div>
        )}

        {successMsg && (
          <div className="legal-alert legal-alert-success">
            <span>✓ {successMsg}</span>
            <button
              type="button"
              className="legal-alert-close"
              onClick={() => setSuccessMsg("")}
            >
              ✕
            </button>
          </div>
        )}

        {/* Contenedor principal de filtros y tabla */}
        <section className="legal-content-card">
          <div className="legal-toolbar">
            <div className="legal-search-box">
              <span className="legal-search-icon">🔍</span>
              <input
                type="text"
                placeholder="Buscar por nombre, correo, cédula, especialidad o despacho..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="legal-search-input"
              />
              {searchTerm && (
                <button
                  type="button"
                  className="legal-search-clear"
                  onClick={() => setSearchTerm("")}
                  title="Limpiar búsqueda"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="legal-count-badge">
              <span className="legal-count-dot" />
              <span>
                {filteredStaff.length}{" "}
                {filteredStaff.length === 1
                  ? "abogado registrado"
                  : "abogados registrados"}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="legal-empty-state">
              <div className="legal-spinner" />
              <p>Cargando directorio de personal legal...</p>
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="legal-empty-state">
              <div className="legal-empty-icon"></div>
              <h3>No se encontraron registros</h3>
              <p>
                {searchTerm
                  ? "No hay resultados que coincidan con tu búsqueda actual."
                  : "Aún no has registrado abogados o asesores legales en Inmobi."}
              </p>
              <button
                type="button"
                className="legal-btn-primary"
                onClick={openCreateModal}
              >
                + Registrar primer asesor
              </button>
            </div>
          ) : (
            <div className="legal-table-wrap">
              <table className="legal-table">
                <thead>
                  <tr>
                    <th>Abogado / Asesor</th>
                    <th>No. Cédula</th>
                    <th>Especialidad</th>
                    <th>Despacho</th>
                    <th>Teléfono</th>
                    <th className="legal-th-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStaff.map((item, idx) => {
                    const id = resolveStaffId(item) ?? idx;
                    const legalBlock = item?.legal_staff || {};
                    const cedula =
                      item?.id_number ?? legalBlock?.id_number ?? "—";
                    const especialidad =
                      item?.specialty ?? legalBlock?.specialty ?? "—";
                    const despacho =
                      item?.firm_name ?? legalBlock?.firm_name ?? "";
                    const telefono =
                      item?.phone ?? legalBlock?.phone ?? "";

                    return (
                      <tr key={id}>
                        <td>
                          <div className="legal-person-cell">
                            <div className="legal-avatar">
                              {getInitials(item?.full_name)}
                            </div>
                            <div className="legal-person-info">
                              <strong>{item?.full_name || "Sin nombre"}</strong>
                              <span>{item?.email || "Sin correo"}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="legal-cedula-code">{cedula}</span>
                        </td>
                        <td>
                          <span className="legal-spec-pill">{especialidad}</span>
                        </td>
                        <td>
                          {despacho ? (
                            <span className="legal-firm-text">{despacho}</span>
                          ) : (
                            <span className="legal-muted-text">
                              Independiente
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="legal-phone-text">
                            {formatPhoneDisplay(telefono)}
                          </span>
                        </td>
                        <td>
                          <div className="legal-actions-cell">
                            <button
                              type="button"
                              className="legal-btn-edit"
                              onClick={() => openEditModal(item)}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="legal-btn-delete"
                              disabled={deletingId === id}
                              onClick={() => handleDelete(item)}
                            >
                              {deletingId === id ? "..." : "Eliminar"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {modalOpen && (
        <div
          className="legal-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <form onSubmit={handleSubmit} className="legal-modal-card">
            <div className="legal-modal-header">
              <div>
                <span className="legal-modal-kicker">
                  {editingId != null ? "ACTUALIZAR REGISTRO" : "ALTA DE ASESOR"}
                </span>
                <h2>
                  {editingId != null
                    ? "Editar Personal Legal"
                    : "Nuevo Personal Legal"}
                </h2>
              </div>
              <button
                type="button"
                className="legal-modal-close"
                onClick={closeModal}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            {errorMsg && (
              <div className="legal-alert legal-alert-error">
                <span> {errorMsg}</span>
              </div>
            )}

            <div className="legal-form-grid">
              <div className="legal-field legal-field-full">
                <label htmlFor="full_name">Nombre completo *</label>
                <input
                  id="full_name"
                  type="text"
                  name="full_name"
                  placeholder="Ej. Lic. Valeria Reyes Mendoza"
                  value={formData.full_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="legal-field">
                <label htmlFor="email">Correo electrónico *</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  placeholder="correo@despacho.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="legal-field">
                <label htmlFor="id_number">Número de cédula *</label>
                <input
                  id="id_number"
                  type="text"
                  name="id_number"
                  placeholder="Ej. 23142345"
                  value={formData.id_number}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="legal-field legal-field-full">
                <label htmlFor="password">
                  Contraseña (mín. 8 caracteres) *
                  {editingId != null ? " · dejar vacía para mantener" : ""}
                </label>
                <div className="legal-password-wrap">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    placeholder={
                      editingId != null
                        ? "•••••••• (opcional al editar)"
                        : "Mínimo 8 caracteres"
                    }
                    value={formData.password}
                    onChange={handleChange}
                    required={editingId == null}
                  />
                  <button
                    type="button"
                    className="legal-toggle-pass"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? "Ocultar" : "Ver"}
                  </button>
                </div>
              </div>

              <div className="legal-field">
                <label htmlFor="specialty">Especialidad *</label>
                <input
                  id="specialty"
                  type="text"
                  name="specialty"
                  placeholder="Ej. Derecho Inmobiliario y Notarial"
                  value={formData.specialty}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="legal-field">
                <label htmlFor="firm_name">Despacho (opcional)</label>
                <input
                  id="firm_name"
                  type="text"
                  name="firm_name"
                  placeholder="Ej. Mendoza y Asociados"
                  value={formData.firm_name}
                  onChange={handleChange}
                />
              </div>

              <div className="legal-field legal-field-full">
                <label htmlFor="phone">Teléfono (opcional, 10 dígitos)</label>
                <input
                  id="phone"
                  type="tel"
                  name="phone"
                  placeholder="4771234567"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="legal-modal-footer">
              <button
                type="button"
                className="legal-btn-cancel"
                onClick={closeModal}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="legal-btn-primary"
                disabled={submitting}
              >
                {submitting
                  ? "Guardando..."
                  : editingId != null
                    ? "Guardar cambios"
                    : "Registrar asesor"}
              </button>
            </div>
          </form>
        </div>
      )}

      <footer className="legal-admin-footer">
        <div className="legal-footer-brand">
          <img src={Logo} alt="Inmobi" />
          <span>Inmobi Admin · Gestión Legal</span>
        </div>
        <p>© 2026 Inmobi. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}


