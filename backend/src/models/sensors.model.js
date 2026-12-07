import { getDB } from "../config/database.js";

const coleccion = () => getDB().collection("sensors");

// Nombre de la finca u organización donde está instalado y su última lectura.
const detalle = [
    {
        $lookup: {
            from: "farms",
            localField: "farmId",
            foreignField: "_id",
            pipeline: [{ $project: { name: 1 } }],
            as: "farm"
        }
    },
    {
        $lookup: {
            from: "organizations",
            localField: "carrierId",
            foreignField: "_id",
            pipeline: [{ $project: { legalName: 1, tradeName: 1 } }],
            as: "carrier"
        }
    },
    {
        $lookup: {
            from: "sensorReadings",
            localField: "_id",
            foreignField: "sensorId",
            pipeline: [
                { $sort: { recordedAt: -1 } },
                { $limit: 1 },
                { $project: { _id: 0, recordedAt: 1, value: 1 } }
            ],
            as: "lastReading"
        }
    },
    {
        $set: {
            farm: { $first: "$farm" },
            carrier: { $first: "$carrier" },
            lastReading: { $first: "$lastReading" }
        }
    }
];

const Sensor = {

    async listar(filtros = {}) {
        return await coleccion().aggregate([
            { $match: filtros },
            { $sort: { serialNumber: 1 } },
            ...detalle
        ]).toArray();
    },

    async buscar(id) {
        const [sensor] = await coleccion().aggregate([
            { $match: { _id: id } },
            ...detalle
        ]).toArray();

        return sensor ?? null;
    },

    async buscarDocumento(id) {
        return await coleccion().findOne({ _id: id });
    },

    async crear(datos) {
        return await coleccion().insertOne(datos);
    },

    async actualizar(id, cambios, quitar = []) {
        const operacion = { $set: cambios };

        if (quitar.length) {
            operacion.$unset = Object.fromEntries(quitar.map(c => [c, ""]));
        }

        return await coleccion().updateOne({ _id: id }, operacion);
    },

    async eliminar(id) {
        return await coleccion().deleteOne({ _id: id });
    },

    async tieneLecturas(id) {
        const lectura = await getDB().collection("sensorReadings").findOne(
            { sensorId: id },
            { projection: { _id: 1 } }
        );

        return lectura !== null;
    }
};

export default Sensor;
