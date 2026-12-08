import { getDB } from "../config/database.js";
import Sensor from "../models/sensors.model.js";

import {
    PATRON_SERIE,
    TIPOS_SENSOR,
    UNIDADES_POR_TIPO
} from "../config/monitoreo.js";

import {
    convertirId,
    errorValidacion,
    responderError
} from "../utils/validacion.js";

const DUPLICADO = "Ya existe un sensor con ese número de serie";
const patronSerie = new RegExp(PATRON_SERIE);

const presente = valor =>
    valor !== undefined && valor !== null && valor !== "";

async function existe(coleccion, _id) {
    return await getDB()
        .collection(coleccion)
        .findOne({ _id }, { projection: { _id: 1 } }) !== null;
}

// Sin "existente" valida un sensor nuevo; con él, solo los campos enviados.
async function validar(cuerpo, existente = null) {

    const datos = {};
    const quitar = [];

    if (!existente || cuerpo.serialNumber !== undefined) {
        const serie = typeof cuerpo.serialNumber === "string"
            ? cuerpo.serialNumber.trim().toUpperCase()
            : "";

        if (!patronSerie.test(serie)) {
            errorValidacion(
                "Número de serie inválido: use de 3 a 40 letras, números o guiones"
            );
        }

        datos.serialNumber = serie;
    }

    if (!existente || cuerpo.kind !== undefined) {
        if (!TIPOS_SENSOR.includes(cuerpo.kind)) {
            errorValidacion(
                `Magnitud inválida. Use: ${TIPOS_SENSOR.join(", ")}`
            );
        }

        datos.kind = cuerpo.kind;
    }

    if (!existente || cuerpo.unit !== undefined) {
        datos.unit = cuerpo.unit;
    }

    const kind = datos.kind ?? existente.kind;
    const unit = "unit" in datos ? datos.unit : existente.unit;

    if (!UNIDADES_POR_TIPO[kind].includes(unit)) {
        errorValidacion(
            `La unidad no corresponde a la magnitud ${kind}. ` +
            `Use: ${UNIDADES_POR_TIPO[kind].join(", ")}`
        );
    }

    if (
        existente &&
        (kind !== existente.kind || unit !== existente.unit) &&
        await Sensor.tieneLecturas(existente._id)
    ) {
        errorValidacion(
            "No se puede cambiar la magnitud ni la unidad de un sensor con lecturas registradas",
            409
        );
    }

    if (
        !existente ||
        cuerpo.farmId !== undefined ||
        cuerpo.carrierId !== undefined
    ) {
        const enFinca = presente(cuerpo.farmId);

        if (enFinca === presente(cuerpo.carrierId)) {
            errorValidacion(
                "Indique una finca (farmId) o un vehículo de transporte (carrierId), pero no ambos"
            );
        }

        if (enFinca) {
            datos.farmId = convertirId(cuerpo.farmId, "ID de finca");

            if (!await existe("farms", datos.farmId)) {
                errorValidacion("La finca seleccionada no existe");
            }

            quitar.push("carrierId");
        } else {
            datos.carrierId = convertirId(cuerpo.carrierId, "ID de transportista");

            if (!await existe("organizations", datos.carrierId)) {
                errorValidacion("La organización de transporte seleccionada no existe");
            }

            quitar.push("farmId");
        }
    }

    return { datos, quitar };
}

// Consultar sensores (?farmId=, ?carrierId=, ?kind=)
export async function listar(req, res) {
    try {
        const filtros = {};

        if (req.query.farmId !== undefined) {
            filtros.farmId = convertirId(req.query.farmId, "ID de finca");
        }

        if (req.query.carrierId !== undefined) {
            filtros.carrierId = convertirId(
                req.query.carrierId,
                "ID de transportista"
            );
        }

        if (req.query.kind !== undefined) {
            if (!TIPOS_SENSOR.includes(req.query.kind)) {
                errorValidacion("Magnitud inválida");
            }

            filtros.kind = req.query.kind;
        }

        res.json(await Sensor.listar(filtros));
    } catch (error) {
        responderError(res, error);
    }
}

// Buscar sensor por ID
export async function buscar(req, res) {
    try {
        const sensor = await Sensor.buscar(
            convertirId(req.params.id, "ID de sensor")
        );

        if (!sensor) {
            errorValidacion("Sensor no encontrado", 404);
        }

        res.json(sensor);
    } catch (error) {
        responderError(res, error);
    }
}

// Registrar sensor
export async function crear(req, res) {
    try {
        const { datos } = await validar(req.body ?? {});

        datos.createdAt = new Date();
        datos.updatedAt = datos.createdAt;

        const resultado = await Sensor.crear(datos);

        res.status(201).json({
            mensaje: "Sensor registrado correctamente",
            id: resultado.insertedId
        });
    } catch (error) {
        responderError(res, error, DUPLICADO);
    }
}

// Actualizar sensor (al cambiar de finca a vehículo se elimina el campo anterior)
export async function actualizar(req, res) {
    try {
        const id = convertirId(req.params.id, "ID de sensor");
        const existente = await Sensor.buscarDocumento(id);

        if (!existente) {
            errorValidacion("Sensor no encontrado", 404);
        }

        const { datos, quitar } = await validar(req.body ?? {}, existente);

        datos.updatedAt = new Date();

        const resultado = await Sensor.actualizar(id, datos, quitar);

        if (!resultado.matchedCount) {
            errorValidacion("Sensor no encontrado", 404);
        }

        res.json({ mensaje: "Sensor actualizado correctamente" });
    } catch (error) {
        responderError(res, error, DUPLICADO);
    }
}

// Eliminar sensor (no se permite si ya tiene lecturas)
export async function eliminar(req, res) {
    try {
        const id = convertirId(req.params.id, "ID de sensor");

        if (await Sensor.tieneLecturas(id)) {
            errorValidacion(
                "El sensor tiene lecturas registradas y no se puede eliminar",
                409
            );
        }

        const resultado = await Sensor.eliminar(id);

        if (!resultado.deletedCount) {
            errorValidacion("Sensor no encontrado", 404);
        }

        res.json({ mensaje: "Sensor eliminado correctamente" });
    } catch (error) {
        responderError(res, error);
    }
}
