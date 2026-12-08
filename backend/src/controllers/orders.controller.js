import { ObjectId, Decimal128 } from "mongodb";
import { getDB } from "../config/database.js";
import Order from "../models/orders.model.js";

const estados = [
    "pending",
    "confirmed",
    "shipped",
    "delivered",
    "cancelled"
];

function errorValidacion(mensaje, status = 400) {

    const error = new Error(mensaje);
    error.status = status;

    throw error;
}

function idValido(id) {

    return typeof id === "string" &&
        ObjectId.isValid(id);
}

function responderError(res, error) {

    if (!error.status) {
        console.error(error);
    }

    return res.status(error.status || 500).json({
        mensaje: error.status
            ? error.message
            : "Error interno del servidor"
    });
}

// Consultar todos los pedidos
export async function listar(req, res) {

    try {

        const filtros = {};

        if (req.query.status) {

            if (!estados.includes(req.query.status)) {
                errorValidacion("Estado de pedido inválido");
            }

            filtros.status = req.query.status;
        }

        if (req.query.buyerId) {

            if (!idValido(req.query.buyerId)) {
                errorValidacion("ID de comprador inválido");
            }

            filtros.buyerId = new ObjectId(
                req.query.buyerId
            );
        }

        const pedidos = await Order.listar(filtros);

        res.json(pedidos);

    } catch (error) {

        responderError(res, error);
    }
}

// Buscar un pedido por ID
export async function buscar(req, res) {

    try {

        const { id } = req.params;

        if (!idValido(id)) {
            errorValidacion("ID de pedido inválido");
        }

        const pedido = await Order.buscar(id);

        if (!pedido) {
            errorValidacion("Pedido no encontrado", 404);
        }

        res.json(pedido);

    } catch (error) {

        responderError(res, error);
    }
}

// Consultar historial de un comprador
export async function historial(req, res) {

    try {

        const { buyerId } = req.params;

        if (!idValido(buyerId)) {
            errorValidacion("ID de comprador inválido");
        }

        const pedidos = await Order.listar({
            buyerId: new ObjectId(buyerId)
        });

        res.json(pedidos);

    } catch (error) {

        responderError(res, error);
    }
}

// Crear un pedido
export async function crear(req, res) {

    const descuentos = [];
    let guardandoPedido = false;

    try {

        const db = getDB();

        const {
            buyerId,
            items,
            deliveryAddress
        } = req.body;

        // Validar comprador
        if (!idValido(buyerId)) {
            errorValidacion("ID de comprador inválido");
        }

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

        // Validar productos del pedido
        if (!Array.isArray(items) || items.length === 0) {

            errorValidacion(
                "El pedido debe contener al menos un lote"
            );
        }

        // Validar dirección
        const camposDireccion = [
            "province",
            "canton",
            "district",
            "addressLine"
        ];

        for (const campo of camposDireccion) {

            if (
                typeof deliveryAddress?.[campo] !== "string" ||
                !deliveryAddress[campo].trim()
            ) {

                errorValidacion(
                    `El campo ${campo} de la dirección es obligatorio`
                );
            }
        }

        const direccionPedido = {};

        for (const campo of camposDireccion) {
            direccionPedido[campo] =
                deliveryAddress[campo].trim();
        }

        const itemsPedido = [];
        const lotesPedido = [];
        const lotesRegistrados = new Set();

        let totalCentavos = 0;
        let currency = null;

        // Validar lotes y calcular precios
        for (const item of items) {

            if (!item || !idValido(item.lotId)) {
                errorValidacion("ID de lote inválido");
            }

            const lotId = new ObjectId(item.lotId);
            const clave = lotId.toHexString();

            if (lotesRegistrados.has(clave)) {

                errorValidacion(
                    "No se puede repetir un lote en el pedido"
                );
            }

            lotesRegistrados.add(clave);

            const cantidad = item.quantity;

            if (
                typeof cantidad !== "number" ||
                !Number.isFinite(cantidad) ||
                cantidad <= 0
            ) {

                errorValidacion(
                    "La cantidad debe ser un número mayor que cero"
                );
            }

            const lote = await db.collection("lots")
                .findOne({
                    _id: lotId
                });

            if (!lote) {
                errorValidacion("El lote no existe", 404);
            }

            if (lote.status !== "listed") {

                errorValidacion(
                    `El lote ${lote.lotCode} no está disponible`,
                    409
                );
            }

            if (Number(lote.availableQuantity) < cantidad) {

                errorValidacion(
                    `Existencias insuficientes para ${lote.lotCode}`,
                    409
                );
            }

            const precio = Number(
                lote.unitPrice.amount.toString()
            );

            const moneda = lote.unitPrice.currency;

            if (!Number.isFinite(precio) || precio < 0) {
                errorValidacion("Precio del lote inválido");
            }

            if (currency === null) {
                currency = moneda;
            }

            if (currency !== moneda) {

                errorValidacion(
                    "No se permiten diferentes monedas en un pedido"
                );
            }

            // Redondear el subtotal a dos decimales
            const subtotalCentavos = Math.round(
                precio * cantidad * 100
            );

            if (
                !Number.isSafeInteger(subtotalCentavos) ||
                !Number.isSafeInteger(
                    totalCentavos + subtotalCentavos
                )
            ) {
                errorValidacion("Monto del pedido fuera de rango");
            }

            totalCentavos += subtotalCentavos;

            itemsPedido.push({
                lotId: lotId,
                quantity: cantidad,
                unit: lote.unit,

                unitPrice: {
                    amount: lote.unitPrice.amount,
                    currency: moneda
                },

                subtotal: Decimal128.fromString(
                    (subtotalCentavos / 100).toFixed(2)
                )
            });

            lotesPedido.push({
                lote,
                cantidad
            });
        }

        // Descontar inventario
        for (const item of lotesPedido) {

            const resultado = await Order.descontarInventario(
                item.lote,
                item.cantidad
            );

            if (resultado.modifiedCount !== 1) {

                errorValidacion(
                    `El inventario o precio de ${item.lote.lotCode} cambió`,
                    409
                );
            }

            descuentos.push({
                lotId: item.lote._id,
                cantidad: item.cantidad
            });
        }

        // Construir el documento
        const fecha = new Date();

        const nuevoPedido = {

            _id: new ObjectId(),

            buyerId: new ObjectId(buyerId),

            items: itemsPedido,

            total: Decimal128.fromString(
                (totalCentavos / 100).toFixed(2)
            ),

            currency: currency,

            deliveryAddress: direccionPedido,

            status: "pending",

            createdAt: fecha,
            updatedAt: fecha
        };

        // Registrar el pedido
        guardandoPedido = true;

        const pedido = await Order.crear(nuevoPedido);

        return res.status(201).json({
            mensaje: "Pedido creado correctamente",
            pedido: pedido
        });

    } catch (error) {

        // Si el resultado de la inserción es incierto,
        // evitar restaurar inventario automáticamente.
        if (
            guardandoPedido &&
            ![121, 11000].includes(error.code)
        ) {

            console.error(
                "Revisar pedido e inventario manualmente:",
                descuentos,
                error
            );

            return res.status(500).json({
                mensaje: "No se pudo confirmar el resultado del pedido"
            });
        }

        // Restaurar inventario ante un fallo conocido
        let errorRestauracion = false;

        for (const item of descuentos.reverse()) {

            try {

                const resultado = await Order.restaurarInventario(
                    item.lotId,
                    item.cantidad
                );

                if (resultado.matchedCount !== 1) {
                    errorRestauracion = true;
                }

            } catch (errorInventario) {

                errorRestauracion = true;

                console.error(
                    "Error al restaurar inventario:",
                    errorInventario
                );
            }
        }

        if (errorRestauracion) {

            return res.status(500).json({
                mensaje: "Error en la compra. Revisar inventario"
            });
        }

        return responderError(res, error);
    }
}

export async function actualizarEstado(req, res) {

    try {

        const { id } = req.params;
        const { status } = req.body;

        // Validar identificador
        if (!idValido(id)) {
            errorValidacion("ID de pedido inválido");
        }

        // Validar estado recibido
        if (!estados.includes(status)) {
            errorValidacion("Estado de pedido inválido");
        }

        // Buscar pedido
        const pedido = await Order.buscar(id);

        if (!pedido) {
            errorValidacion("Pedido no encontrado", 404);
        }

        // La cancelación tiene su propio endpoint
        if (status === "cancelled") {

            errorValidacion(
                "Utilice la ruta de cancelación del pedido"
            );
        }

        // Los estados de envío se gestionarán
        // desde el módulo shipments
        if (["shipped", "delivered"].includes(status)) {

            errorValidacion(
                "Este estado debe actualizarse desde el módulo de envíos"
            );
        }

        // Transiciones permitidas en esta etapa
        const transiciones = {
            pending: ["confirmed"],
            confirmed: [],
            shipped: [],
            delivered: [],
            cancelled: []
        };

        if (!transiciones[pedido.status]?.includes(status)) {

            errorValidacion(
                `No se puede cambiar el estado de ${pedido.status} a ${status}`,
                409
            );
        }

        // Actualizar estado
        const resultado = await Order.actualizarEstado(
            id,
            pedido.status,
            status
        );

        if (resultado.modifiedCount !== 1) {

            errorValidacion(
                "El estado del pedido cambió durante la operación",
                409
            );
        }

        const pedidoActualizado = await Order.buscar(id);

        return res.status(200).json({
            mensaje: "Estado del pedido actualizado correctamente",
            pedido: pedidoActualizado
        });

    } catch (error) {

        return responderError(res, error);
    }
}

export async function cancelar(req, res) {

    try {

        const { id } = req.params;

        // Validar identificador
        if (!idValido(id)) {
            errorValidacion("ID de pedido inválido");
        }

        const db = getDB();

        // Buscar pedido
        let pedido = await Order.buscar(id);

        if (!pedido) {
            errorValidacion("Pedido no encontrado", 404);
        }

        // Verificar si existe un envío asociado
        const envioExistente = await db.collection("shipments")
            .findOne({
                orderId: pedido._id,
                status: {
                    $in: [
                        "pending",
                        "in_transit",
                        "delivered"
                    ]
                }
            });

        if (envioExistente) {

            errorValidacion(
                "El pedido tiene un envío registrado y no puede cancelarse",
                409
            );
        }

        // Validar estados que permiten cancelación
        if (
            !["pending", "confirmed", "cancelled"]
                .includes(pedido.status)
        ) {

            errorValidacion(
                "El pedido ya fue enviado o entregado y no puede cancelarse",
                409
            );
        }

        // Comprobar si ya se completó la cancelación
        if (
            pedido.status === "cancelled" &&
            pedido.inventoryRestored === true
        ) {

            return res.status(200).json({
                mensaje: "El pedido ya se encuentra cancelado",
                pedido: pedido
            });
        }

        // Registrar la cancelación
        if (pedido.status !== "cancelled") {

            const resultado = await Order.iniciarCancelacion(id);

            if (resultado.modifiedCount !== 1) {

                errorValidacion(
                    "El estado del pedido cambió durante la operación",
                    409
                );
            }

            pedido = await Order.buscar(id);
        }

        // Restaurar el inventario de cada lote
        for (const item of pedido.items) {

            const resultado =
                await Order.restaurarInventarioCancelacion(
                    pedido._id,
                    item.lotId,
                    item.quantity
                );

            // Comprobar si el lote ya fue restaurado
            if (resultado.modifiedCount !== 1) {

                const loteRestaurado =
                    await db.collection("lots").findOne({
                        _id: item.lotId,
                        restoredOrderIds: pedido._id
                    });

                if (!loteRestaurado) {

                    throw new Error(
                        `No se pudo restaurar el lote ${item.lotId}`
                    );
                }
            }
        }

        // Marcar la restauración como completada
        await db.collection("orders").updateOne(
            {
                _id: pedido._id,
                status: "cancelled"
            },
            {
                $set: {
                    inventoryRestored: true,
                    updatedAt: new Date()
                }
            }
        );

        const pedidoCancelado = await Order.buscar(id);

        return res.status(200).json({
            mensaje: "Pedido cancelado e inventario restaurado correctamente",
            pedido: pedidoCancelado
        });

    } catch (error) {

        return responderError(res, error);
    }
}

