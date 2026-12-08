import { Router } from "express";

import {
    listar,
    buscar,
    crear,
    actualizar,
    eliminar
} from "../controllers/certifications.controller.js";

const router = Router();

router.get("/", listar);
router.get("/:id", buscar);
router.post("/", crear);
router.put("/:id", actualizar);
router.delete("/:id", eliminar);

export default router;