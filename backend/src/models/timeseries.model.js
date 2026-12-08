import { getDB } from "../config/database.js";

// Operaciones comunes de sensorReadings y qrScans (colecciones de series de tiempo).
export function crearModeloSerie(nombre, campoTiempo) {

    const coleccion = () => getDB().collection(nombre);

    return {
        coleccion,

        async listar(filtros = {}, limite = 100, etapas = []) {
            return await coleccion().aggregate([
                { $match: filtros },
                { $sort: { [campoTiempo]: -1 } },
                { $limit: limite },
                ...etapas
            ]).toArray();
        },

        async buscar(id) {
            return await coleccion().findOne({ _id: id });
        },

        async crear(documentos) {
            return await coleccion().insertMany(documentos);
        },

        // En una serie de tiempo MongoDB solo permite updates que filtren por el
        // metaField, así que editar una medición es reemplazarla: se inserta la
        // versión nueva con el mismo _id (estas colecciones no tienen índice único
        // en _id) y luego se borra la anterior filtrando por todos sus campos.
        // Si algo falla entre ambos pasos queda un duplicado, nunca una pérdida.
        async reemplazar(original, nuevo) {
            await coleccion().insertOne(nuevo);
            await coleccion().deleteOne(original);
        },

        async eliminar(id) {
            return await coleccion().deleteOne({ _id: id });
        }
    };
}
