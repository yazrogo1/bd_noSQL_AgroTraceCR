import { ObjectId } from "mongodb";
import { getDB } from "../config/database.js";
import Certification from "../models/certifications.model.js";

import {
    crearControlador,
    errorValidacion
} from "./crud.controller.js";

const campos = [
    "certifierId",
    "farmId",
    "scheme",
    "certificateNumber",
    "issuedAt",
    "expiresAt",
    "documentUrl",
    "revokedAt",
    "revocationReason"
];

async function validar(datos, creando) {

    const db = getDB();

    const obligatorios = [
        "certifierId",
        "farmId",
        "scheme",
        "certificateNumber",
        "issuedAt",
        "expiresAt",
        "documentUrl"
    ];

    for (const campo of obligatorios) {
        if (
            typeof datos[campo] !== "string" ||
            !datos[campo].trim()
        ) {
            errorValidacion(`El campo ${campo} es obligatorio`);
        }

        datos[campo] = datos[campo].trim();
    }

    if (!ObjectId.isValid(datos.certifierId)) {
        errorValidacion("ID de certificadora inválido");
    }

    datos.certifierId = new ObjectId(datos.certifierId);

    const certificadora = await db
        .collection("organizations")
        .findOne({
            _id: datos.certifierId
        });

    if (!certificadora) {
        errorValidacion("La entidad certificadora no existe");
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

    datos.issuedAt = new Date(datos.issuedAt);
    datos.expiresAt = new Date(datos.expiresAt);

    if (
        isNaN(datos.issuedAt.getTime()) ||
        isNaN(datos.expiresAt.getTime())
    ) {
        errorValidacion("Las fechas ingresadas no son válidas");
    }

    if (datos.expiresAt <= datos.issuedAt) {
        errorValidacion(
            "La fecha de vencimiento debe ser posterior a la fecha de emisión"
        );
    }

    let documento;

    try {
        documento = new URL(datos.documentUrl);
    } catch {
        errorValidacion("El enlace del documento no es válido");
    }

    if (!["http:", "https:"].includes(documento.protocol)) {
        errorValidacion("El enlace debe utilizar HTTP o HTTPS");
    }

    if (datos.revokedAt) {

        datos.revokedAt = new Date(datos.revokedAt);

        if (isNaN(datos.revokedAt.getTime())) {
            errorValidacion("Fecha de revocación inválida");
        }

        if (datos.revokedAt < datos.issuedAt) {
            errorValidacion(
                "La revocación no puede ser anterior a la emisión"
            );
        }

        if (
            typeof datos.revocationReason !== "string" ||
            !datos.revocationReason.trim()
        ) {
            errorValidacion("Debe indicar el motivo de revocación");
        }

        datos.revocationReason = datos.revocationReason.trim();

    } else {

        if (datos.revocationReason) {
            errorValidacion("Debe indicar la fecha de revocación");
        }

        delete datos.revokedAt;
        delete datos.revocationReason;
    }
}

async function antesEliminar(id) {

    const db = getDB();

    const lote = await db.collection("lots").findOne({
        certificationIds: new ObjectId(id)
    });

    if (lote) {
        errorValidacion(
            "No se puede eliminar una certificación asociada a un lote",
            409
        );
    }
}

export const {
    listar,
    buscar,
    crear,
    actualizar,
    eliminar
} = crearControlador(
    Certification,
    "Certificación",
    campos,
    validar,
    antesEliminar
);