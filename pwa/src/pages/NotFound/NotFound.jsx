import React from "react";
import { Link } from "react-router-dom";

const NotFound = () => {
    return (
        <div className="container text-center mt-5 text-light">
            <h1 className="text-danger font-monospace display-3 fw-bold">404 Not Found</h1>
            <p className="lead mt-3 text-secondary">La ruta solicitada no existe en el mundo Inmobi.</p>
            <Link to="/" className="btn btn-outline-info mt-3 font-monospace px-4">
                Regresar al Inicio
            </Link>
        </div>
    );
};

export default NotFound; // <--- Asegúrate de que tenga el "export default"