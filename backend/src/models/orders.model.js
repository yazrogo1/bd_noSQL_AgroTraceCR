import { ObjectId } from "mongodb";
import { getDB } from "../config/database.js";

const Order = {

    async listar(filtros = {}) {

        const db = getDB();

        return await db.collection("orders")
            .find(filtros)
            .sort({ createdAt: -1 })
            .toArray();
    },

    async buscar(id) {

        const db = getDB();

        return await db.collection("orders").findOne({
            _id: new ObjectId(id)
        });
    },

    async crear(datos) {

        const db = getDB();

        const resultado = await db.collection("orders")
            .insertOne(datos);

        return {
            ...datos,
            _id: resultado.insertedId
        };
    },

    async descontarInventario(lote, cantidad) {

        const db = getDB();

        return await db.collection("lots").updateOne(
            {
                _id: lote._id,
                availableQuantity: { $gte: cantidad },
                status: "listed",
                unit: lote.unit,
                "unitPrice.amount": lote.unitPrice.amount,
                "unitPrice.currency": lote.unitPrice.currency
            },
            {
                $inc: {
                    availableQuantity: -cantidad
                },
                $set: {
                    updatedAt: new Date()
                }
            }
        );
    },

    async restaurarInventario(lotId, cantidad) {

        const db = getDB();

        return await db.collection("lots").updateOne(
            {
                _id: lotId
            },
            {
                $inc: {
                    availableQuantity: cantidad
                },
                $set: {
                    updatedAt: new Date()
                }
            }
        );
    },

    async actualizarEstado(id, estadoActual, nuevoEstado) {

    const db = getDB();

    return await db.collection("orders").updateOne(
        {
            _id: new ObjectId(id),
            status: estadoActual
        },
        {
            $set: {
                status: nuevoEstado,
                updatedAt: new Date()
            }
        }
    );
},

async iniciarCancelacion(id) {

    const db = getDB();

    return await db.collection("orders").updateOne(
        {
            _id: new ObjectId(id),
            status: {
                $in: ["pending", "confirmed"]
            }
        },
        {
            $set: {
                status: "cancelled",
                cancelledAt: new Date(),
                inventoryRestored: false,
                updatedAt: new Date()
            }
        }
    );
},

async restaurarInventarioCancelacion(orderId, lotId, cantidad) {

    const db = getDB();

    return await db.collection("lots").updateOne(
        {
            _id: lotId,
            restoredOrderIds: {
                $ne: orderId
            }
        },
        {
            $inc: {
                availableQuantity: cantidad
            },
            $addToSet: {
                restoredOrderIds: orderId
            },
            $set: {
                updatedAt: new Date()
            }
        }
    );
}

};



export default Order;