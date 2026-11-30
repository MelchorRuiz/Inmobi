import { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Principal.css';
import Logo from '../../assets/LogoTipo.png';
import bannerCasa from '../../assets/Inicio.png';
import NavBar from '../../components/NavBar.jsx';
import InicioAdmin from '../PersonaLegalCRUD/InicioAdmin.jsx';
import { UserContext } from '../../context/UserContext.jsx';
import { getMeApi, extractUserProfileFields } from '../../services/authService';

const PREFERENCE_LABELS = {
  rent: 'Rentar inmueble',
  buy: 'Comprar inmueble',
  sell: 'Vender inmueble',
};

const isAdminRole = (user) => {
  const role = String(user?.role || '').trim().toLowerCase();
  return role === 'administrator' || role === 'admin';
};

const getFirstName = (fullName, email) => {
  if (fullName && fullName.trim()) {
    return fullName.trim().split(/\s+/)[0];
  }
  if (email) {
    return email.split('@')[0];
  }
  return 'Usuario';
};

const formatCompactCurrency = (amount) => {
  if (!amount || amount <= 0) return '$0';
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(1)}M`;
  }
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(amount);
};

export default function Principal() {
  const navigate = useNavigate();
  const { user, setUser } = useContext(UserContext);

  const isAdmin = isAdminRole(user);

  const [stats, setStats] = useState({
    activeCount: 0,
    totalValue: 0,
    totalCount: 0,
  });

  useEffect(() => {
    let isMounted = true;

    const loadUserAndSummary = async () => {
      if (!user?.token) return;

      const profile = await getMeApi(user.token);
      if (isMounted && profile) {
        const extracted = extractUserProfileFields({
          ...(profile?.user || {}),
          ...profile,
        });
        setUser({
          ...user,
          id: extracted.id ?? profile.id ?? user.id,
          full_name: extracted.full_name || profile.full_name || user.full_name || '',
          email: extracted.email || profile.email || user.email,
          phone: extracted.phone || profile.phone || user.phone || '',
          birth_date: extracted.birth_date || profile.birth_date || user.birth_date || '',
          preference: extracted.preference || profile.preference || user.preference || '',
          role: extracted.role || profile.role || user.role,
          email_verified: profile.email_verified ?? true,
        });
      }

      if (isAdmin) return;

      try {
        const res = await fetch('http://127.0.0.1:8000/properties/my-properties', {
          method: 'GET',
          headers: { Authorization: `Bearer ${user.token}` },
          credentials: 'include',
        });
        if (res.ok && isMounted) {
          const raw = await res.json();
          const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
          const active = list.filter(
            (p) => String(p.status ?? 'published').toLowerCase() !== 'paused'
          );
          const sum = list.reduce(
            (acc, p) => acc + (Number(p.price ?? p.precio ?? 0) || 0),
            0
          );
          setStats({
            activeCount: active.length,
            totalValue: sum,
            totalCount: list.length,
          });
        }
      } catch {
        // Silencioso si aún no hay propiedades
      }
    };

    loadUserAndSummary();
    return () => {
      isMounted = false;
    };
  }, [user?.token, isAdmin]);

  const displayName = user?.full_name?.trim() || getFirstName('', user?.email);
  const firstName = getFirstName(user?.full_name, user?.email);

  return (
    <div className="principal-page">
      <NavBar />

      {isAdmin ? (
        <InicioAdmin />
      ) : (
        <>
          <section className="principal-hero">
            <div className="hero-welcome-content">
              <span className="welcome-badge">✨ SESIÓN VERIFICADA CON IA</span>
              <h1>
                Hola de nuevo, <span className="highlight-name">{firstName}</span>
              </h1>
              <p className="welcome-subtitle">
                Tu plataforma inmobiliaria descentralizada está lista. Gestiona tus inmuebles, revisa contratos o analiza precios justos en tiempo real.
              </p>

              <div className="quick-stats-row">
                <div className="stat-card">
                  <span className="stat-num">{stats.activeCount}</span>
                  <span className="stat-label">Propiedades activas</span>
                </div>
                <div className="stat-card">
                  <span className="stat-num">{formatCompactCurrency(stats.totalValue)}</span>
                  <span className="stat-label">Valor total tasado</span>
                </div>
                <div className="stat-card">
                  <span className="stat-num">{stats.totalCount}</span>
                  <span className="stat-label">Inmuebles registrados</span>
                </div>
              </div>
            </div>

            <div className="hero-banner-box">
              <img src={bannerCasa} alt="Inmobi Dashboard" className="hero-dashboard-img" />
            </div>
          </section>

          <section className="dashboard-shortcuts-section" style={{ paddingBottom: '10px' }}>
            <h3 className="section-title">Tu Perfil Inmobi</h3>
            <div
              style={{
                background: '#ffffff',
                borderRadius: '14px',
                padding: '20px 24px',
                boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
                border: '1px solid #e2e8f0',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '16px',
                color: '#1e293b',
              }}
            >
              <div>
                <span style={{ fontSize: '12px', color: '#64748b', display: 'block' }}>NOMBRE COMPLETO</span>
                <strong style={{ fontSize: '15px' }}>{displayName}</strong>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: '#64748b', display: 'block' }}>CORREO ELECTRÓNICO</span>
                <strong style={{ fontSize: '15px' }}>{user?.email || 'No disponible'}</strong>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: '#64748b', display: 'block' }}>TELÉFONO</span>
                <strong style={{ fontSize: '15px' }}>{user?.phone || 'Sin teléfono registrado'}</strong>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: '#64748b', display: 'block' }}>INTERÉS PRINCIPAL</span>
                <strong style={{ fontSize: '15px', color: '#3E9B94' }}>
                  {PREFERENCE_LABELS[user?.preference] || 'Explorar mercado'}
                </strong>
              </div>
            </div>
          </section>

          <section className="dashboard-shortcuts-section">
            <h3 className="section-title">Acceso Rápido a Herramientas Inmobi</h3>

            <div className="shortcuts-grid">
              <div className="shortcut-card" onClick={() => navigate('/compra')} style={{ cursor: 'pointer' }}>
                <div className="shortcut-icon" style={{ background: '#e6f4f1', color: '#3E9B94' }}>🔍</div>
                <h4>Explorar Mercado</h4>
                <p>Busca inmuebles sobre el mapa con precios certificados por IA sin especulación.</p>
                <span className="shortcut-link">Ver mapa →</span>
              </div>

              <div className="shortcut-card" onClick={() => navigate('/venta')} style={{ cursor: 'pointer' }}>
                <div className="shortcut-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>🏠</div>
                <h4>Mis Ventas</h4>
                <p>Administra tus propiedades en venta, borradores y solicitudes de compradores.</p>
                <span className="shortcut-link">Gestionar ventas →</span>
              </div>

              <div className="shortcut-card" onClick={() => navigate('/arrendamiento')} style={{ cursor: 'pointer' }}>
                <div className="shortcut-icon" style={{ background: '#fef3c7', color: '#d97706' }}>📝</div>
                <h4>Mis Rentas & Contratos</h4>
                <p>Sigue el estado de tus arrendamientos con índice de renta equilibrada y digital.</p>
                <span className="shortcut-link">Ver rentas →</span>
              </div>

              <div className="shortcut-card" onClick={() => navigate('/mensajes')} style={{ cursor: 'pointer' }}>
                <div className="shortcut-icon" style={{ background: '#fce7f3', color: '#db2777' }}>💬</div>
                <h4>Centro de Mensajes</h4>
                <p>Comunícate directamente con compradores, inquilinos y soporte legal sin intermediarios.</p>
                <span className="shortcut-link">Abrir chat →</span>
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="principal-footer">
        <div className="footer-left-brand">
          <img src={Logo} alt="Logo" style={{ height: '22px' }} />
          <span>Inmobi Platform · Entorno Seguro</span>
        </div>
        <p>© 2026 Inmobi. Todos los derechos reservados.</p>
      </footer>
    </div>
  );
}




