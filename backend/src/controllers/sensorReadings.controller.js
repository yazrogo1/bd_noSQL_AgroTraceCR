import { getDB } from "../config/database.js";
import SensorReading from "../models/sensorReadings.model.js";
import { RANGOS_POR_UNIDAD } from "../config/monitoreo.js";

import {
    convertirFecha,
    convertirId,
    errorValidacion,
    leerLimite,
    rangoFechas,
    responderError
} from "../utils/validacion.js";

const MAXIMO_POR_SOLICITUD = 500;
const MARGEN_RELOJ = 5 * 60 * 1000;
const DIA = 24 * 60 * 60 * 1000;
const RANGO_MAXIMO = { hour: 31 * DIA, day: 366 * DIA };

async function buscarSensor(sensorId, cache) {
    const clave = String(sensorId);

    if (!cache.has(clave)) {
        cache.set(clave, await getDB().collection("sensors").findOne(
            { _id: sensorId },
            { projection: { serialNumber: 1, kind: 1, unit: 1 } }
        ));
    }

    return cache.get(clave);
}

// Las series de tiempo no admiten $jsonSchema: esta función cumple ese papel.
async function validarLectura(cuerpo, cache) {

    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
        errorValidacion("Cada lectura debe ser un objeto");
    }

    const sensorId = convertirId(cuerpo.sensorId, "ID de sensor");
    const sensor = await buscarSensor(sensorId, cache);

    if (!sensor) {
        errorValidacion("El sensor indicado no existe");
    }

    const recordedAt = cuerpo.recordedAt === undefined
        ? new Date()
        : convertirFecha(cuerpo.recordedAt, "Fecha de la lectura");

    if (recordedAt.getTime() > Date.now() + MARGEN_RELOJ) {
        errorValidacion("La fecha de la lectura no puede estar en el futuro");
    }

    if (typeof cuerpo.value !== "number" || !Number.isFinite(cuerpo.value)) {
        errorValidacion("El valor de la lectura debe ser numérico");
    }

    const { min, max } = RANGOS_POR_UNIDAD[sensor.unit];

    if (cuerpo.value < min || cuerpo.value > max) {
        errorValidacion(
            `El valor está fuera del rango del sensor (${min} a ${max} ${sensor.unit})`
        );
    }

    return { recordedAt, sensorId, value: cuerpo.value };
}

async function validarLecturas(cuerpos) {

    const cache = new Map();
    const lecturas = [];

    for (const [indice, cuerpo] of cuerpos.entries()) {
        try {
            lecturas.push(await validarLectura(cuerpo, cache));
        } catch (error) {
            if (error.status && cuerpos.length > 1) {
                error.message = `Lectura ${indice + 1}: ${error.message}`;
            }

            throw error;
        }
    }

    return lecturas;
}

// Un sensor no puede tener dos lecturas en el mismo instante.
async function verificarRepetidas(lecturas, excluirId) {

    const claves = new Set();

    for (const { sensorId, recordedAt } of lecturas) {
        const clave = `${sensorId}|${recordedAt.getTime()}`;

        if (claves.has(clave)) {
            errorValidacion("La solicitud repite una lectura del mismo sensor y fecha", 409);
        }

        claves.add(clave);
    }

    const repetida = await SensorReading.buscarRepetida(lecturas, excluirId);

    if (repetida) {
        errorValidacion(
            `El sensor ya tiene una lectura registrada el ${repetida.recordedAt.toISOString()}`,
            409
        );
    }
}

function filtrosConsulta(query) {
    const filtros = rangoFechas(query, "recordedAt");

    if (query.sensorId !== undefined) {
        filtros.sensorId = convertirId(query.sensorId, "ID de sensor");
    }

    return filtros;
}

// Consultar lecturas (?sensorId=, ?from=, ?to=, ?limit=), de la más reciente a la más antigua
export async function listar(req, res) {
    try {
        res.json(await SensorReading.listar(
            filtrosConsulta(req.query),
            leerLimite(req.query.limit, 100, 1000)
        ));
    } catch (error) {
        responderError(res, error);
    }
}

// Estadísticas por sensor: total, mínimo, máximo, promedio y última lectura
export async function estadisticas(req, res) {
    try {
        res.json(await SensorReading.estadisticas(filtrosConsulta(req.query)));
    } catch (error) {
        responderError(res, error);
    }
}

// Serie agregada por hora o por día para graficar un sensor
export async function serie(req, res) {
    try {
        if (req.query.sensorId === undefined) {
            errorValidacion("Indique el sensor (sensorId)");
        }

        const sensorId = convertirId(req.query.sensorId, "ID de sensor");
        const sensor = await buscarSensor(sensorId, new Map());

        if (!sensor) {
            errorValidacion("Sensor no encontrado", 404);
        }

        const intervalo = req.query.interval ?? "hour";

        if (!RANGO_MAXIMO[intervalo]) {
            errorValidacion("Intervalo inválido. Use: hour, day");
        }

        // Sin fechas se muestran los 7 días previos a la última lectura del sensor.
        let hasta = new Date();

        if (req.query.to !== undefined) {
            hasta = convertirFecha(req.query.to, "Fecha final");
        } else if (req.query.from === undefined) {
            hasta = await SensorReading.ultimaFecha(sensorId) ?? hasta;
        }

        const desde = req.query.from !== undefined
            ? convertirFecha(req.query.from, "Fecha inicial")
            : new Date(hasta.getTime() - 7 * DIA);

        if (desde > hasta) {
            errorValidacion("La fecha inicial no puede ser posterior a la final");
        }

        if (hasta - desde > RANGO_MAXIMO[intervalo]) {
            errorValidacion(
                intervalo === "hour"
                    ? "Por hora se pueden consultar como máximo 31 días"
                    : "Por día se pueden consultar como máximo 366 días"
            );
        }

        res.json({
            sensor,
            intervalo,
            desde,
            hasta,
            puntos: await SensorReading.serie(sensorId, desde, hasta, intervalo)
        });
    } catch (error) {
        responderError(res, error);
    }
}

// Buscar lectura por ID
export async function buscar(req, res) {
    try {
        const lectura = await SensorReading.buscar(
            convertirId(req.params.id, "ID de lectura")
        );

        if (!lectura) {
            errorValidacion("Lectura no encontrada", 404);
        }

        res.json(lectura);
    } catch (error) {
        responderError(res, error);
    }
}

// Registrar una lectura (objeto) o varias de un dispositivo (arreglo)
export async function crear(req, res) {
    try {
        const varias = Array.isArray(req.body);
        const cuerpos = varias ? req.body : [req.body];

        if (cuerpos.length === 0 || cuerpos.length > MAXIMO_POR_SOLICITUD) {
            errorValidacion(
                `Envíe entre 1 y ${MAXIMO_POR_SOLICITUD} lecturas por solicitud`
            );
        }

        const lecturas = await validarLecturas(cuerpos);

        await verificarRepetidas(lecturas);

        const { insertedIds } = await SensorReading.crear(lecturas);
        const ids = Object.values(insertedIds);

        res.status(201).json(varias
            ? { mensaje: `${ids.length} lecturas registradas correctamente`, ids }
            : { mensaje: "Lectura registrada correctamente", id: ids[0] });
    } catch (error) {
        responderError(res, error);
    }
}

// Corregir una lectura: se valida el resultado completo y se reemplaza
export async function actualizar(req, res) {
    try {
        const original = await SensorReading.buscar(
            convertirId(req.params.id, "ID de lectura")
        );

        if (!original) {
            errorValidacion("Lectura no encontrada", 404);
        }

        const cuerpo = req.body ?? {};

        if (typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
            errorValidacion("Envíe los cambios de la lectura como un objeto");
        }

        const [lectura] = await validarLecturas([{
            sensorId: cuerpo.sensorId !== undefined
                ? cuerpo.sensorId
                : String(original.sensorId),
            recordedAt: cuerpo.recordedAt !== undefined
                ? cuerpo.recordedAt
                : original.recordedAt.toISOString(),
            value: cuerpo.value !== undefined ? cuerpo.value : original.value
        }]);

        await verificarRepetidas([lectura], original._id);

        await SensorReading.reemplazar(original, { _id: original._id, ...lectura });

        res.json({ mensaje: "Lectura actualizada correctamente" });
    } catch (error) {
        responderError(res, error);
    }
}

// Eliminar lectura
export async function eliminar(req, res) {
    try {
        const resultado = await SensorReading.eliminar(
            convertirId(req.params.id, "ID de lectura")
        );

        if (!resultado.deletedCount) {
            errorValidacion("Lectura no encontrada", 404);
        }

        res.json({ mensaje: "Lectura eliminada correctamente" });
    } catch (error) {
        responderError(res, error);
    }
}
