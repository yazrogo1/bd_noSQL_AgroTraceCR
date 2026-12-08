import { ObjectId } from "mongodb";
import { getDB } from "../config/database.js";
import Shipment from "../models/shipments.model.js";
import Order from "../models/orders.model.js";

const estados = [
    "pending",
    "in_transit",
    "delivered",
    "cancelled"
];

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
            mensaje: "Ya existe un envío para este pedido"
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

// Consultar todos los envíos
export async function listar(req, res) {

    try {

        const filtros = {};

        if (req.query.status) {

            if (!estados.includes(req.query.status)) {
                errorValidacion("Estado de envío inválido");
            }

            filtros.status = req.query.status;
        }

        if (req.query.carrierId) {

            if (!idValido(req.query.carrierId)) {
                errorValidacion("ID de transportista inválido");
            }

            filtros.carrierId = new ObjectId(
                req.query.carrierId
            );
        }

        const envios = await Shipment.listar(filtros);

        return res.json(envios);

    } catch (error) {

        return responderError(res, error);
    }
}

// Buscar envío por ID
export async function buscar(req, res) {

    try {

        const { id } = req.params;

        if (!idValido(id)) {
            errorValidacion("ID de envío inválido");
        }

        const envio = await Shipment.buscar(id);

        if (!envio) {
            errorValidacion("Envío no encontrado", 404);
        }

        return res.json(envio);

    } catch (error) {

        return responderError(res, error);
    }
}

// Buscar envío por pedido
export async function buscarPorPedido(req, res) {

    try {

        const { orderId } = req.params;

        if (!idValido(orderId)) {
            errorValidacion("ID de pedido inválido");
        }

        const envio = await Shipment.buscarPorPedido(
            orderId
        );

        if (!envio) {

            errorValidacion(
                "El pedido no tiene un envío registrado",
                404
            );
        }

        return res.json(envio);

    } catch (error) {

        return responderError(res, error);
    }
}

// Buscar por número de seguimiento
export async function buscarPorTracking(req, res) {

    try {

        const { trackingNumber } = req.params;

        const envio = await Shipment.buscarPorTracking(
            trackingNumber.trim().toUpperCase()
        );

        if (!envio) {
            errorValidacion("Envío no encontrado", 404);
        }

        return res.json(envio);

    } catch (error) {

        return responderError(res, error);
    }
}

// Registrar envío
export async function crear(req, res) {

    try {

        const db = getDB();

        const {
            orderId,
            carrierId,
            estimatedDelivery
        } = req.body;

        if (!idValido(orderId)) {
            errorValidacion("ID de pedido inválido");
        }

        if (!idValido(carrierId)) {
            errorValidacion("ID de transportista inválido");
        }

        // Validar pedido
        const pedido = await Order.buscar(orderId);

        if (!pedido) {
            errorValidacion("Pedido no encontrado", 404);
        }

        if (pedido.status !== "confirmed") {

            errorValidacion(
                "Solo se pueden registrar envíos de pedidos confirmados",
                409
            );
        }

        // Validar transportista
        const transportista = await db.collection("users")
            .findOne({
                _id: new ObjectId(carrierId),
                role: "carrier",
                status: "active"
            });

        if (!transportista) {

            errorValidacion(
                "El transportista no existe o no está activo"
            );
        }

        // Comprobar envío existente
        const envioExistente =
            await Shipment.buscarPorPedido(orderId);

        if (envioExistente) {

            errorValidacion(
                "El pedido ya tiene un envío registrado",
                409
            );
        }

        const fecha = new Date();
        const envioId = new ObjectId();

        // Generar número de seguimiento
        const trackingNumber =
            "AGR-" + envioId.toHexString().toUpperCase();

        const nuevoEnvio = {

            _id: envioId,

            orderId: new ObjectId(orderId),

            carrierId: new ObjectId(carrierId),

            trackingNumber: trackingNumber,

            destination: pedido.deliveryAddress,

            status: "pending",

            trackingHistory: [
                {
                    status: "pending",
                    description: "Envío registrado",
                    date: fecha
                }
            ],

            createdAt: fecha,
            updatedAt: fecha
        };

        // Validar fecha estimada
        if (estimatedDelivery !== undefined) {

            if (typeof estimatedDelivery !== "string") {
                errorValidacion("Fecha estimada inválida");
            }

            const fechaEstimada = new Date(
                estimatedDelivery
            );

            if (
                Number.isNaN(fechaEstimada.getTime()) ||
                fechaEstimada <= fecha
            ) {

                errorValidacion(
                    "La fecha estimada debe ser posterior a la fecha actual"
                );
            }

            nuevoEnvio.estimatedDelivery = fechaEstimada;
        }

        const envio = await Shipment.crear(nuevoEnvio);

        return res.status(201).json({
            mensaje: "Envío registrado correctamente",
            envio: envio
        });

    } catch (error) {

        return responderError(res, error);
    }
}

// Actualizar estado y seguimiento
export async function actualizarEstado(req, res) {

    try {

        const { id } = req.params;

        const {
            status,
            location,
            description
        } = req.body;

        if (!idValido(id)) {
            errorValidacion("ID de envío inválido");
        }

        if (!["in_transit", "delivered"].includes(status)) {

            errorValidacion(
                "El nuevo estado debe ser in_transit o delivered"
            );
        }

        const envio = await Shipment.buscar(id);

        if (!envio) {
            errorValidacion("Envío no encontrado", 404);
        }

        const transiciones = {
            pending: ["in_transit"],
            in_transit: ["delivered"],
            delivered: [],
            cancelled: []
        };

        // Permitir reintentos del mismo estado
        if (
            envio.status !== status &&
            !transiciones[envio.status]?.includes(status)
        ) {

            errorValidacion(
                `No se puede cambiar de ${envio.status} a ${status}`,
                409
            );
        }

        const pedido = await Order.buscar(
            envio.orderId.toString()
        );

        if (!pedido) {
            errorValidacion("Pedido asociado no encontrado", 404);
        }

        const estadoPedidoAnterior =
            status === "in_transit"
                ? "confirmed"
                : "shipped";

        const estadoPedidoNuevo =
            status === "in_transit"
                ? "shipped"
                : "delivered";

        if (
            ![estadoPedidoAnterior, estadoPedidoNuevo]
                .includes(pedido.status)
        ) {

            errorValidacion(
                "El estado del pedido no permite esta operación",
                409
            );
        }

        // Construir registro de seguimiento
        const seguimiento = {
            status: status,
            date: new Date()
        };

        if (location !== undefined) {

            if (
                typeof location !== "string" ||
                !location.trim()
            ) {
                errorValidacion("Ubicación inválida");
            }

            seguimiento.location = location.trim();
        }

        if (description !== undefined) {

            if (
                typeof description !== "string" ||
                !description.trim()
            ) {
                errorValidacion("Descripción inválida");
            }

            seguimiento.description = description.trim();
        }

        // Actualizar pedido asociado
        if (pedido.status === estadoPedidoAnterior) {

            const resultado = await Order.actualizarEstado(
                pedido._id.toString(),
                estadoPedidoAnterior,
                estadoPedidoNuevo
            );

            if (resultado.modifiedCount !== 1) {

                const pedidoActual = await Order.buscar(
                    pedido._id.toString()
                );

                if (pedidoActual?.status !== estadoPedidoNuevo) {

                    errorValidacion(
                        "El estado del pedido cambió durante la operación",
                        409
                    );
                }
            }
        }

        // Actualizar envío e historial
        if (envio.status !== status) {

            const resultado = await Shipment.actualizarEstado(
                id,
                envio.status,
                status,
                seguimiento
            );

            if (resultado.modifiedCount !== 1) {

                const envioActual = await Shipment.buscar(id);

                if (envioActual?.status !== status) {

                    errorValidacion(
                        "El estado del envío cambió durante la operación",
                        409
                    );
                }
            }
        }

        const envioActualizado = await Shipment.buscar(id);

        const pedidoActualizado = await Order.buscar(
            envio.orderId.toString()
        );

        return res.status(200).json({
            mensaje: "Estado del envío actualizado correctamente",
            envio: envioActualizado,
            pedido: pedidoActualizado
        });

    } catch (error) {

        return responderError(res, error);
    }
}