import React, { useContext } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { UserContext } from "../context/UserContext";
import { hasIncompleteProfile } from "../services/authService";

import Inicio from "../pages/Inicio/Inicio";
import Login from "../pages/Login/Login";
import Register from "../pages/Register/Register";
import Principal from "../pages/Principal/Principal";
import PersonalLegal from "../pages/PersonaLegalCRUD/PersonalLegal";
import Compra from "../pages/Compra/Comprar";
import Renta from "../pages/Renta/Rentar";
import Venta from "../pages/Venta/Ventas";
import Arrendamiento from "../pages/Arrendamiento/Arrendar";
import Mensajes from "../pages/Mensajes/Mensajes";
import Perfil from "../pages/Perfil/Perfil";

const isAdminRole = (user) => {
    const role = String(user?.role || "").trim().toLowerCase();
    return role === "administrator" || role === "admin";
};

function ProtectedRoute({ children, allowIncompleteProfile = false, adminOnly = false }) {
    const { user } = useContext(UserContext);
    const location = useLocation();
    const isAuthenticated = Boolean(user?.token || user?.email);

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    const isAdmin = isAdminRole(user);

    if (adminOnly && !isAdmin) {
        return <Navigate to="/principal" replace />;
    }

    const isIncomplete = !isAdmin && hasIncompleteProfile(user);

    if (isIncomplete && !allowIncompleteProfile && location.pathname !== "/perfil") {
        return (
            <Navigate
                to="/perfil"
                replace
                state={{ needsCompletion: true }}
            />
        );
    }

    return children;
}

const AppRouter = () => {
    return (
        <BrowserRouter>
            <Routes>
                {/* Ruta inicial de presentación */}
                <Route path="/" element={<Inicio />} />

                {/* Autenticación */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Completar / actualizar perfil */}
                <Route
                    path="/perfil"
                    element={
                        <ProtectedRoute allowIncompleteProfile>
                            <Perfil />
                        </ProtectedRoute>
                    }
                />

                {/* Pantalla principal post-login y sus módulos */}
                <Route path="/principal" element={<ProtectedRoute><Principal /></ProtectedRoute>} />
                <Route
                    path="/personal-legal"
                    element={
                        <ProtectedRoute adminOnly>
                            <PersonalLegal />
                        </ProtectedRoute>
                    }
                />
                <Route path="/compra" element={<ProtectedRoute><Compra /></ProtectedRoute>} />
                <Route path="/renta" element={<ProtectedRoute><Renta /></ProtectedRoute>} />
                <Route path="/venta" element={<ProtectedRoute><Venta /></ProtectedRoute>} />
                <Route path="/arrendamiento" element={<ProtectedRoute><Arrendamiento /></ProtectedRoute>} />
                <Route path="/mensajes" element={<ProtectedRoute><Mensajes /></ProtectedRoute>} />

                {/* Redirección por defecto */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
};

export default AppRouter;