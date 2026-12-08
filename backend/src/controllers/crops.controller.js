import Crop from "../models/crops.model.js";

import {
    crearControlador,
    errorValidacion
} from "./crud.controller.js";

const campos = [
    "commonName",
    "scientificName",
    "category",
    "attributeDefinitions"
];

async function validar(datos, creando) {

    if (creando || datos.commonName !== undefined) {
        if (
            typeof datos.commonName !== "string" ||
            !datos.commonName.trim()
        ) {
            errorValidacion("El nombre del cultivo es obligatorio");
        }
    }

    if (creando || datos.category !== undefined) {
        if (
            typeof datos.category !== "string" ||
            !datos.category.trim()
        ) {
            errorValidacion("La categoría es obligatoria");
        }
    }
}

export const {
    listar,
    buscar,
    crear,
    actualizar,
    eliminar
} = crearControlador(
    Crop,
    "Cultivo",
    campos,
    validar
);