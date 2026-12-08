import { ObjectId } from "mongodb";
import { getDB } from "../config/database.js";

const Review = {

    async listar(filtros = {}) {

        const db = getDB();

        return await db.collection("reviews")
            .find(filtros)
            .sort({ createdAt: -1 })
            .toArray();
    },

    async buscar(id) {

        const db = getDB();

        return await db.collection("reviews").findOne({
            _id: new ObjectId(id)
        });
    },

    async crear(datos) {

        const db = getDB();

        const resultado = await db.collection("reviews")
            .insertOne(datos);

        return {
            ...datos,
            _id: resultado.insertedId
        };
    },

    async actualizar(id, buyerId, datos) {

        const db = getDB();

        return await db.collection("reviews").updateOne(
            {
                _id: new ObjectId(id),
                buyerId: new ObjectId(buyerId)
            },
            {
                $set: datos
            }
        );
    },

    async eliminar(id, buyerId) {

        const db = getDB();

        return await db.collection("reviews").deleteOne({
            _id: new ObjectId(id),
            buyerId: new ObjectId(buyerId)
        });
    },

    async estadisticas(lotId) {

        const db = getDB();

        return await db.collection("reviews").aggregate([
            {
                $match: {
                    lotId: new ObjectId(lotId)
                }
            },
            {
                $group: {
                    _id: "$lotId",

                    promedio: {
                        $avg: "$rating"
                    },

                    totalResenas: {
                        $sum: 1
                    },

                    calificacionMinima: {
                        $min: "$rating"
                    },

                    calificacionMaxima: {
                        $max: "$rating"
                    }
                }
            },
            {
                $project: {
                    _id: 0,
                    lotId: "$_id",

                    promedio: {
                        $round: ["$promedio", 2]
                    },

                    totalResenas: 1,
                    calificacionMinima: 1,
                    calificacionMaxima: 1
                }
            }
        ]).toArray();
    }
};

export default Review;