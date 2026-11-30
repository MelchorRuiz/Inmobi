import { useEffect, useState, useContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import "./InicioAdmin.css";
import { UserContext } from "../../context/UserContext";
import { getLegalStaffListApi } from "../../services/legalStaffService";

const normalizeStaffResponse = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.items)) return raw.items;
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw?.results)) return raw.results;
  return [];
};

const resolveGreetingName = (user) => {
  if (user?.full_name && user.full_name.trim()) {
    return user.full_name.trim().split(/\s+/)[0];
  }
  if (user?.email && user.email.includes("@")) {
    const prefix = user.email.split("@")[0];
    return prefix.charAt(0).toUpperCase() + prefix.slice(1);
  }
  return "Admin";
};

const getInitials = (name) => {
  const clean = String(name || "PL").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
};

export default function InicioAdmin() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext);

  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const raw = await getLegalStaffListApi(user?.token);
        if (active) {
          setStaffList(normalizeStaffResponse(raw));
        }
      } catch {
        if (active) setStaffList([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.token]);

  const greetingName = resolveGreetingName(user);

  const metrics = useMemo(() => {
    const total = staffList.length;
    const specialtiesSet = new Set();
    let withFirm = 0;

    staffList.forEach((item) => {
      const legalBlock = item?.legal_staff || {};
      const spec = String(item?.specialty ?? legalBlock?.specialty ?? "").trim();
      const firm = String(item?.firm_name ?? legalBlock?.firm_name ?? "").trim();
      if (spec) specialtiesSet.add(spec.toLowerCase());
      if (firm) withFirm += 1;
    });

    return {
      total,
      specialtiesCount: specialtiesSet.size,
      withFirm,
    };
  }, [staffList]);

  const recentPreview = staffList.slice(0, 3);

  return (
    <main className="admin-inicio-main">
      <section className="admin-hero-card">
        <div className="admin-hero-top">
          <div>
            <span className="admin-role-badge">
              ⚖️ ROL ADMINISTRADOR · GESTIÓN LEGAL
            </span>
            <h1>
              Bienvenido, <span className="admin-highlight">{greetingName}</span>
            </h1>
            <p className="admin-subtitle">
              Coordina el directorio de abogados y asesores legales de Inmobi,
              revisa sus especialidades y mantén actualizada la información de
              los despachos asociados.
            </p>
          </div>

          <div className="admin-actions-row">
            <button
              type="button"
              className="admin-btn-primary"
              onClick={() => navigate("/personal-legal")}
            >
              + Gestionar Personal Legal
            </button>
          </div>
        </div>

        <div className="admin-stats-grid">
          <div className="admin-stat-card">
            <div className="admin-stat-head">
              <span className="admin-stat-icon">👨‍⚖️</span>
              <span className="admin-stat-label">PERSONAL LEGAL REGISTRADO</span>
            </div>
            <span className="admin-stat-number">
              {loading ? "..." : metrics.total}
            </span>
            <span className="admin-stat-hint">
              Asesores activos en el catálogo
            </span>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-head">
              <span className="admin-stat-icon">📌</span>
              <span className="admin-stat-label">ESPECIALIDADES CUBIERTAS</span>
            </div>
            <span className="admin-stat-number">
              {loading ? "..." : metrics.specialtiesCount}
            </span>
            <span className="admin-stat-hint">
              Áreas jurídicas registradas
            </span>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-head">
              <span className="admin-stat-icon">🏢</span>
              <span className="admin-stat-label">CON DESPACHO ASIGNADO</span>
            </div>
            <span className="admin-stat-number">
              {loading ? "..." : metrics.withFirm}
            </span>
            <span className="admin-stat-hint">
              Vinculados a firma o notaría
            </span>
          </div>
        </div>
      </section>

      <section className="admin-preview-section">
        <div className="admin-section-header">
          <div>
            <h2>Asesores legales recientes</h2>
            <p>Vista rápida de los registros más recientes en el directorio.</p>
          </div>

          <button
            type="button"
            className="admin-link-btn"
            onClick={() => navigate("/personal-legal")}
          >
            Ver directorio completo →
          </button>
        </div>

        {loading ? (
          <div className="admin-empty-box">Cargando asesores...</div>
        ) : recentPreview.length === 0 ? (
          <div className="admin-empty-box">
            <p>Todavía no hay personal legal registrado en el sistema.</p>
            <button
              type="button"
              className="admin-btn-primary"
              onClick={() => navigate("/personal-legal")}
            >
              Registrar primer asesor
            </button>
          </div>
        ) : (
          <div className="admin-preview-grid">
            {recentPreview.map((item, index) => {
              const legalBlock = item?.legal_staff || {};
              const name = item?.full_name || "Asesor legal";
              const spec =
                item?.specialty ?? legalBlock?.specialty ?? "Especialidad legal";
              const firm =
                item?.firm_name ?? legalBlock?.firm_name ?? "Asesoría independiente";
              const cedula = item?.id_number ?? legalBlock?.id_number ?? "—";

              return (
                <article
                  key={item?.user_id ?? item?.id ?? index}
                  className="admin-staff-card"
                  onClick={() => navigate("/personal-legal")}
                >
                  <div className="admin-staff-card-top">
                    <div className="admin-staff-avatar">{getInitials(name)}</div>
                    <span className="admin-staff-cedula">Cédula: {cedula}</span>
                  </div>
                  <h3>{name}</h3>
                  <span className="admin-staff-spec">{spec}</span>
                  <p className="admin-staff-firm">{firm}</p>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}