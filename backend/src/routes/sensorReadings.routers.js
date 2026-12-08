import { Router } from "express";

import {
    listar,
    estadisticas,
    serie,
    buscar,
    crear,
    actualizar,
    eliminar
} from "../controllers/sensorReadings.controller.js";

const router = Router();

// Consultar lecturas
router.get("/", listar);

// Estadísticas por sensor
router.get("/stats", estadisticas);

// Serie por hora o día para gráficos
router.get("/series", serie);

// Buscar lectura por ID
router.get("/:id", buscar);

// Registrar una o varias lecturas
router.post("/", crear);

// Corregir lectura
router.put("/:id", actualizar);

// Eliminar lectura
router.delete("/:id", eliminar);

export default router;
