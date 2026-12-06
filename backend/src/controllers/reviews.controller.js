import { ObjectId, Int32 } from "mongodb";
import { getDB } from "../config/database.js";
import Review from "../models/reviews.model.js";
import Order from "../models/orders.model.js";

function idValido(id) {

    return typeof id === "string" &&
        ObjectId.isValid(id);
}

function errorValidacion(mensaje, status = 400) {

    const error = new Error(mensaje);
    error.status = status;

    throw error;
}

function responderError(res, error) {

    if (error.code === 11000) {

        return res.status(409).json({
            mensaje: "Ya existe una reseña para este lote y pedido"
        });
    }

    if (!error.status) {
        console.error(error);
    }

    return res.status(error.status || 500).json({
        mensaje: error.status
            ? error.message
            : "Error interno del servidor"
    });
}

function validarCalificacion(rating) {

    if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {

        errorValidacion(
            "La calificación debe ser un número entero entre 1 y 5"
        );
    }
}

function validarComentario(comment) {

    if (
        typeof comment !== "string" ||
        comment.length > 1000
    ) {

        errorValidacion(
            "El comentario debe contener un máximo de 1000 caracteres"
        );
    }
}

// Consultar reseñas
export async function listar(req, res) {

    try {

        const filtros = {};

        const campos = [
            "buyerId",
            "orderId",
            "lotId"
        ];

        for (const campo of campos) {

            if (req.query[campo] !== undefined) {

                if (!idValido(req.query[campo])) {
                    errorValidacion(`${campo} inválido`);
                }

                filtros[campo] = new ObjectId(
                    req.query[campo]
                );
            }
        }

        if (req.query.rating !== undefined) {

            const rating = Number(req.query.rating);

            validarCalificacion(rating);

            filtros.rating = new Int32(rating);
        }

        const resenas = await Review.listar(filtros);

        return res.json(resenas);

    } catch (error) {

        return responderError(res, error);
    }
}

// Buscar reseña por ID
export async function buscar(req, res) {

    try {

        const { id } = req.params;

        if (!idValido(id)) {
            errorValidacion("ID de reseña inválido");
        }

        const resena = await Review.buscar(id);

        if (!resena) {
            errorValidacion("Reseña no encontrada", 404);
        }

        return res.json(resena);

    } catch (error) {

        return responderError(res, error);
    }
}

// Registrar reseña
export async function crear(req, res) {

    try {

        const db = getDB();

        const {
            buyerId,
            orderId,
            lotId,
            rating,
            comment
        } = req.body;

        // Validar identificadores
        if (!idValido(buyerId)) {
            errorValidacion("ID de comprador inválido");
        }

        if (!idValido(orderId)) {
            errorValidacion("ID de pedido inválido");
        }

        if (!idValido(lotId)) {
            errorValidacion("ID de lote inválido");
        }

        validarCalificacion(rating);

        if (comment !== undefined) {
            validarComentario(comment);
        }

        // Validar comprador
        const comprador = await db.collection("users")
            .findOne({
                _id: new ObjectId(buyerId),
                role: "buyer",
                status: "active"
            });

        if (!comprador) {

            errorValidacion(
                "El comprador no existe o no está activo"
            );
        }

        // Validar pedido
        const pedido = await Order.buscar(orderId);

        if (!pedido) {
            errorValidacion("Pedido no encontrado", 404);
        }

        // Comprobar propietario del pedido
        if (!pedido.buyerId.equals(new ObjectId(buyerId))) {

            errorValidacion(
                "El pedido no pertenece al comprador",
                403
            );
        }

        // Comprobar estado del pedido
        if (pedido.status !== "delivered") {

            errorValidacion(
                "Solo se pueden calificar pedidos entregados",
                409
            );
        }

        // Comprobar entrega del envío
        const envio = await db.collection("shipments")
            .findOne({
                orderId: new ObjectId(orderId),
                status: "delivered"
            });

        if (!envio) {

            errorValidacion(
                "El envío del pedido no está entregado",
                409
            );
        }

        // Comprobar existencia del lote
        const lote = await db.collection("lots").findOne({
            _id: new ObjectId(lotId)
        });

        if (!lote) {
            errorValidacion("Lote no encontrado", 404);
        }

        // Comprobar que el lote pertenece al pedido
        const loteComprado = pedido.items.some(
            item => item.lotId.equals(new ObjectId(lotId))
        );

        if (!loteComprado) {

            errorValidacion(
                "El lote no forma parte del pedido",
                409
            );
        }

        // Comprobar reseña existente
        const resenaExistente =
            await db.collection("reviews").findOne({
                buyerId: new ObjectId(buyerId),
                orderId: new ObjectId(orderId),
                lotId: new ObjectId(lotId)
            });

        if (resenaExistente) {

            errorValidacion(
                "Ya existe una reseña para este lote y pedido",
                409
            );
        }

        const fecha = new Date();

        const nuevaResena = {

            buyerId: new ObjectId(buyerId),

            orderId: new ObjectId(orderId),

            lotId: new ObjectId(lotId),

            rating: new Int32(rating),

            createdAt: fecha,

            updatedAt: fecha
        };

        if (comment !== undefined) {
            nuevaResena.comment = comment.trim();
        }

        const resena = await Review.crear(nuevaResena);

        return res.status(201).json({
            mensaje: "Reseña registrada correctamente",
            resena: resena
        });

    } catch (error) {

        return responderError(res, error);
    }
}

// Actualizar reseña
export async function actualizar(req, res) {

    try {

        const { id } = req.params;

        const {
            buyerId,
            rating,
            comment
        } = req.body;

        if (!idValido(id)) {
            errorValidacion("ID de reseña inválido");
        }

        if (!idValido(buyerId)) {
            errorValidacion("ID de comprador inválido");
        }

        const resena = await Review.buscar(id);

        if (!resena) {
            errorValidacion("Reseña no encontrada", 404);
        }

        if (!resena.buyerId.equals(new ObjectId(buyerId))) {

            errorValidacion(
                "La reseña no pertenece al comprador",
                403
            );
        }

        if (rating === undefined && comment === undefined) {

            errorValidacion(
                "Debe proporcionar una calificación o comentario"
            );
        }

        const datos = {
            updatedAt: new Date()
        };

        if (rating !== undefined) {

            validarCalificacion(rating);

            datos.rating = new Int32(rating);
        }

        if (comment !== undefined) {

            validarComentario(comment);

            datos.comment = comment.trim();
        }

        const resultado = await Review.actualizar(
            id,
            buyerId,
            datos
        );

        if (resultado.matchedCount !== 1) {

            errorValidacion(
                "No se pudo actualizar la reseña",
                409
            );
        }

        const resenaActualizada = await Review.buscar(id);

        return res.status(200).json({
            mensaje: "Reseña actualizada correctamente",
            resena: resenaActualizada
        });

    } catch (error) {

        return responderError(res, error);
    }
}

// Eliminar reseña
export async function eliminar(req, res) {

    try {

        const { id } = req.params;
        const { buyerId } = req.query;

        if (!idValido(id)) {
            errorValidacion("ID de reseña inválido");
        }

        if (!idValido(buyerId)) {
            errorValidacion("ID de comprador inválido");
        }

        const resena = await Review.buscar(id);

        if (!resena) {
            errorValidacion("Reseña no encontrada", 404);
        }

        if (!resena.buyerId.equals(new ObjectId(buyerId))) {

            errorValidacion(
                "La reseña no pertenece al comprador",
                403
            );
        }

        const resultado = await Review.eliminar(
            id,
            buyerId
        );

        if (resultado.deletedCount !== 1) {

            errorValidacion(
                "No se pudo eliminar la reseña",
                409
            );
        }

        return res.status(200).json({
            mensaje: "Reseña eliminada correctamente"
        });

    } catch (error) {

        return responderError(res, error);
    }
}

// Estadísticas de un lote
export async function estadisticas(req, res) {

    try {

        const db = getDB();
        const { lotId } = req.params;

        if (!idValido(lotId)) {
            errorValidacion("ID de lote inválido");
        }

        const lote = await db.collection("lots").findOne({
            _id: new ObjectId(lotId)
        });

        if (!lote) {
            errorValidacion("Lote no encontrado", 404);
        }

        const resultado = await Review.estadisticas(lotId);

        if (resultado.length === 0) {

            return res.json({
                lotId: lotId,
                promedio: null,
                totalResenas: 0,
                calificacionMinima: null,
                calificacionMaxima: null
            });
        }

        return res.json(resultado[0]);

    } catch (error) {

        return responderError(res, error);
    }
}