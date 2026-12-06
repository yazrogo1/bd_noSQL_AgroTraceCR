import { ObjectId } from "mongodb";
import { getDB } from "../config/database.js";

const Shipment = {

    async listar(filtros = {}) {

        const db = getDB();

        return await db.collection("shipments")
            .find(filtros)
            .sort({ createdAt: -1 })
            .toArray();
    },

    async buscar(id) {

        const db = getDB();

        return await db.collection("shipments").findOne({
            _id: new ObjectId(id)
        });
    },

    async buscarPorPedido(orderId) {

        const db = getDB();

        return await db.collection("shipments").findOne({
            orderId: new ObjectId(orderId)
        });
    },

    async buscarPorTracking(trackingNumber) {

        const db = getDB();

        return await db.collection("shipments").findOne({
            trackingNumber: trackingNumber
        });
    },

    async crear(datos) {

        const db = getDB();

        const resultado = await db.collection("shipments")
            .insertOne(datos);

        return {
            ...datos,
            _id: resultado.insertedId
        };
    },

    async actualizarEstado(id, estadoActual, nuevoEstado,
        seguimiento) {

        const db = getDB();

        const datos = {
            status: nuevoEstado,
            updatedAt: new Date()
        };

        if (nuevoEstado === "delivered") {
            datos.deliveredAt = seguimiento.date;
        }

        return await db.collection("shipments").updateOne(
            {
                _id: new ObjectId(id),
                status: estadoActual
            },
            {
                $set: datos,

                $push: {
                    trackingHistory: seguimiento
                }
            }
        );
    }
};

export default Shipment;