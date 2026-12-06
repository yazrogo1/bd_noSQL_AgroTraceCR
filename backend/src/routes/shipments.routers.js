import { Router } from "express";

import {
    listar,
    buscar,
    buscarPorPedido,
    buscarPorTracking,
    crear,
    actualizarEstado
} from "../controllers/shipments.controller.js";

const router = Router();

// Consultar envíos
router.get("/", listar);

// Buscar envío por pedido
router.get("/order/:orderId", buscarPorPedido);

// Buscar por número de seguimiento
router.get("/tracking/:trackingNumber", buscarPorTracking);

// Buscar envío por ID
router.get("/:id", buscar);

// Registrar envío
router.post("/", crear);

// Actualizar estado
router.patch("/:id/status", actualizarEstado);

export default router;