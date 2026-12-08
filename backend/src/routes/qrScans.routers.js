import { Router } from "express";

import {
    listar,
    estadisticas,
    trazabilidad,
    buscar,
    crear,
    actualizar,
    eliminar
} from "../controllers/qrScans.controller.js";

const router = Router();

// Consultar escaneos
router.get("/", listar);

// Estadísticas de escaneos
router.get("/stats", estadisticas);

// Trazabilidad pública del lote de un código QR
router.get("/trace/:qrToken", trazabilidad);

// Buscar escaneo por ID
router.get("/:id", buscar);

// Registrar escaneo
router.post("/", crear);

// Corregir escaneo
router.put("/:id", actualizar);

// Eliminar escaneo
router.delete("/:id", eliminar);

export default router;
