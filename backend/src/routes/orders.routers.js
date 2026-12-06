import { Router } from "express";

import {
    listar,
    buscar,
    historial,
    crear,
    actualizarEstado,
    cancelar
} from "../controllers/orders.controller.js";

const router = Router();

// Consultar pedidos
router.get("/", listar);

// Historial de compras
router.get("/buyer/:buyerId", historial);

// Buscar pedido por ID
router.get("/:id", buscar);

// Crear pedido
router.post("/", crear);

// Actualizar estado
router.patch("/:id/status", actualizarEstado);

// Cancelar pedido
router.patch("/:id/cancel", cancelar);

export default router;