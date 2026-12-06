const API_URL = "http://localhost:3000/api";

async function solicitar(ruta, metodo = "GET", datos) {

    const opciones = {
        method: metodo,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (datos !== undefined) {
        opciones.body = JSON.stringify(datos);
    }

    const respuesta = await fetch(
        `${API_URL}/${ruta}`,
        opciones
    );

    const resultado = await respuesta.json().catch(() => ({}));

    if (!respuesta.ok) {
        throw new Error(
            resultado.mensaje ||
            `Error HTTP ${respuesta.status}`
        );
    }

    return resultado;
}

export const api = {

    comprobarConexion() {
        return solicitar("health");
    },

    listar(modulo) {
        return solicitar(modulo);
    },

    buscar(modulo, id) {
        return solicitar(`${modulo}/${id}`);
    },

    crear(modulo, datos) {
        return solicitar(modulo, "POST", datos);
    },

    actualizar(modulo, id, datos) {
        return solicitar(`${modulo}/${id}`, "PUT", datos);
    },

    eliminar(modulo, id) {
        return solicitar(`${modulo}/${id}`, "DELETE");
    },

    // Funciones para pedidos, envíos y reseñas

    consultar(ruta) {
        return solicitar(ruta);
    },

    modificar(ruta, datos) {
        return solicitar(ruta, "PATCH", datos);
    },

    borrar(ruta) {
        return solicitar(ruta, "DELETE");
    }
};