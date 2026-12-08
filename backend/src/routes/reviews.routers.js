import { Router } from "express";

import {
    listar,
    buscar,
    crear,
    actualizar,
    eliminar,
    estadisticas
} from "../controllers/reviews.controller.js";

const router = Router();

// Consultar reseñas
router.get("/", listar);

// Estadísticas de un lote
router.get("/lot/:lotId/stats", estadisticas);

// Buscar reseña por ID
router.get("/:id", buscar);

// Registrar reseña
router.post("/", crear);

// Actualizar reseña
router.patch("/:id", actualizar);

// Eliminar reseña
router.delete("/:id", eliminar);

export default router;