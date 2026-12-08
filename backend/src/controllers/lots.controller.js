import { ObjectId, Decimal128 } from "mongodb";
import { randomUUID } from "node:crypto";
import { getDB } from "../config/database.js";
import Lot from "../models/lots.model.js";

import {
    crearControlador,
    errorValidacion
} from "./crud.controller.js";

const campos = [
    "lotCode",
    "farmId",
    "cropId",
    "variety",
    "harvestDate",
    "unit",
    "harvestedQuantity",
    "availableQuantity",
    "unitPrice",
    "cropAttributes",
    "certificationIds",
    "status"
];

async function validar(datos, creando) {

    const db = getDB();

    const obligatorios = [
        "lotCode",
        "farmId",
        "cropId",
        "harvestDate",
        "unit",
        "harvestedQuantity",
        "availableQuantity",
        "unitPrice",
        "status"
    ];

    for (const campo of obligatorios) {
        if (
            datos[campo] === undefined ||
            datos[campo] === null ||
            datos[campo] === ""
        ) {
            errorValidacion(`El campo ${campo} es obligatorio`);
        }
    }

    if (creando) {
        datos.qrToken = randomUUID();
    }

    if (!ObjectId.isValid(datos.farmId)) {
        errorValidacion("ID de finca inválido");
    }

    datos.farmId = new ObjectId(datos.farmId);

    const finca = await db.collection("farms").findOne({
        _id: datos.farmId
    });

    if (!finca) {
        errorValidacion("La finca seleccionada no existe");
    }

    if (!ObjectId.isValid(datos.cropId)) {
        errorValidacion("ID de cultivo inválido");
    }

    datos.cropId = new ObjectId(datos.cropId);

    const cultivo = await db.collection("crops").findOne({
        _id: datos.cropId
    });

    if (!cultivo) {
        errorValidacion("El cultivo seleccionado no existe");
    }

    datos.harvestDate = new Date(datos.harvestDate);

    if (isNaN(datos.harvestDate.getTime())) {
        errorValidacion("Fecha de cosecha inválida");
    }

    datos.harvestedQuantity = Number(datos.harvestedQuantity);
    datos.availableQuantity = Number(datos.availableQuantity);

    if (
        !Number.isFinite(datos.harvestedQuantity) ||
        datos.harvestedQuantity <= 0
    ) {
        errorValidacion("La cantidad cosechada debe ser mayor que cero");
    }

    if (
        !Number.isFinite(datos.availableQuantity) ||
        datos.availableQuantity < 0
    ) {
        errorValidacion("La cantidad disponible no puede ser negativa");
    }

    if (datos.availableQuantity > datos.harvestedQuantity) {
        errorValidacion(
            "La cantidad disponible no puede superar la cosechada"
        );
    }

    const monto = datos.unitPrice?.amount;

    if (
        monto === undefined ||
        monto === null ||
        monto === "" ||
        !Number.isFinite(Number(monto)) ||
        Number(monto) < 0
    ) {
        errorValidacion("Precio inválido");
    }

    try {
        datos.unitPrice = {
            amount: Decimal128.fromString(String(monto)),
            currency: datos.unitPrice.currency || "CRC"
        };
    } catch {
        errorValidacion("Formato de precio inválido");
    }

    datos.cropAttributes = datos.cropAttributes ?? [];

    if (!Array.isArray(datos.cropAttributes)) {
        errorValidacion("Los atributos deben ser un arreglo");
    }

    for (const atributo of datos.cropAttributes) {

        if (!atributo || typeof atributo.name !== "string") {
            errorValidacion("Atributo inválido");
        }

        const definicion = (cultivo.attributeDefinitions ?? [])
            .find(a => a.name === atributo.name);

        if (!definicion) {
            errorValidacion(
                `El atributo ${atributo.name} no pertenece al cultivo`
            );
        }

        if (
            definicion.dataType === "number" &&
            (
                typeof atributo.value !== "number" ||
                !Number.isFinite(atributo.value)
            )
        ) {
            errorValidacion(`${atributo.name} debe ser numérico`);
        }

        if (
            definicion.dataType === "string" &&
            typeof atributo.value !== "string"
        ) {
            errorValidacion(`${atributo.name} debe ser texto`);
        }

        if (
            definicion.dataType === "boolean" &&
            typeof atributo.value !== "boolean"
        ) {
            errorValidacion(`${atributo.name} debe ser verdadero o falso`);
        }

        if (definicion.unit) {
            atributo.unit = definicion.unit;
        }
    }

    for (const definicion of cultivo.attributeDefinitions ?? []) {

        if (
            definicion.isRequired &&
            !datos.cropAttributes.some(
                a => a.name === definicion.name
            )
        ) {
            errorValidacion(
                `El atributo ${definicion.name} es obligatorio`
            );
        }
    }

    datos.certificationIds = datos.certificationIds ?? [];

    if (!Array.isArray(datos.certificationIds)) {
        errorValidacion("Las certificaciones deben ser un arreglo");
    }

    const certificaciones = [];

    for (const id of datos.certificationIds) {

        if (!ObjectId.isValid(id)) {
            errorValidacion("ID de certificación inválido");
        }

        const objectId = new ObjectId(id);

        const certificacion = await db
            .collection("certifications")
            .findOne({
                _id: objectId,
                farmId: datos.farmId
            });

        if (!certificacion) {
            errorValidacion(
                "La certificación no existe o no pertenece a la finca"
            );
        }

        certificaciones.push(objectId);
    }

    datos.certificationIds = certificaciones;
}

export const {
    listar,
    buscar,
    crear,
    actualizar,
    eliminar
} = crearControlador(
    Lot,
    "Lote",
    campos,
    validar
);