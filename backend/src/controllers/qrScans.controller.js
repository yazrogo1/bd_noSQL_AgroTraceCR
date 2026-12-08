import { getDB } from "../config/database.js";
import QrScan from "../models/qrScans.model.js";
import { TIPOS_DISPOSITIVO } from "../config/monitoreo.js";

import {
    convertirFecha,
    convertirId,
    errorValidacion,
    leerLimite,
    rangoFechas,
    responderError
} from "../utils/validacion.js";

const MARGEN_RELOJ = 5 * 60 * 1000;
const PATRON_TOKEN = /^[A-Za-z0-9_-]{8,64}$/;

// Respaldo cuando la página no informa el tipo de dispositivo.
function detectarDispositivo(agente = "") {
    if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(agente)) return "tablet";
    if (/Mobi|iPhone|iPod|Android|BlackBerry|Opera Mini|IEMobile/i.test(agente)) return "mobile";
    if (/Windows NT|Macintosh|X11|CrOS/i.test(agente)) return "desktop";
    return "unknown";
}

function validarToken(qrToken) {
    if (typeof qrToken !== "string" || !PATRON_TOKEN.test(qrToken)) {
        errorValidacion("Código QR inválido");
    }
}

async function resolverLote({ lotId, qrToken }) {

    if ((lotId === undefined) === (qrToken === undefined)) {
        errorValidacion("Indique el lote (lotId) o el código QR (qrToken), pero no ambos");
    }

    const lotes = getDB().collection("lots");
    const proyeccion = { projection: { _id: 1 } };

    if (lotId !== undefined) {
        const _id = convertirId(lotId, "ID de lote");

        if (!await lotes.findOne({ _id }, proyeccion)) {
            errorValidacion("El lote indicado no existe");
        }

        return _id;
    }

    validarToken(qrToken);

    const lote = await lotes.findOne({ qrToken }, proyeccion);

    if (!lote) {
        errorValidacion("El código QR no corresponde a ningún lote");
    }

    return lote._id;
}

function validarUbicacion(ubicacion) {
    const coordenadas = ubicacion?.coordinates;

    if (
        ubicacion?.type !== "Point" ||
        !Array.isArray(coordenadas) ||
        coordenadas.length !== 2 ||
        !coordenadas.every(c => typeof c === "number" && Number.isFinite(c))
    ) {
        errorValidacion(
            "La ubicación debe ser un punto GeoJSON: { type: \"Point\", coordinates: [longitud, latitud] }"
        );
    }

    const [longitud, latitud] = coordenadas;

    if (Math.abs(longitud) > 180 || Math.abs(latitud) > 90) {
        errorValidacion("Coordenadas fuera de rango");
    }

    return { type: "Point", coordinates: [longitud, latitud] };
}

// Las series de tiempo no admiten $jsonSchema: esta función cumple ese papel.
// Solo se guardan fecha, lote, tipo de dispositivo y ubicación opcional; nunca IP
// ni datos del usuario (minimización de datos del primer avance).
async function validarEscaneo(cuerpo, agente) {

    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
        errorValidacion("Envíe el escaneo como un objeto");
    }

    const lotId = await resolverLote(cuerpo);

    const scannedAt = cuerpo.scannedAt === undefined
        ? new Date()
        : convertirFecha(cuerpo.scannedAt, "Fecha del escaneo");

    if (scannedAt.getTime() > Date.now() + MARGEN_RELOJ) {
        errorValidacion("La fecha del escaneo no puede estar en el futuro");
    }

    let deviceType = cuerpo.deviceType;

    if (deviceType === undefined) {
        deviceType = detectarDispositivo(agente);
    } else if (!TIPOS_DISPOSITIVO.includes(deviceType)) {
        errorValidacion(
            `Tipo de dispositivo inválido. Use: ${TIPOS_DISPOSITIVO.join(", ")}`
        );
    }

    const escaneo = { scannedAt, lotId, deviceType };

    if (cuerpo.location !== undefined && cuerpo.location !== null) {
        escaneo.location = validarUbicacion(cuerpo.location);
    }

    return escaneo;
}

function filtrosConsulta(query) {
    const filtros = rangoFechas(query, "scannedAt");

    if (query.lotId !== undefined) {
        filtros.lotId = convertirId(query.lotId, "ID de lote");
    }

    if (query.deviceType !== undefined) {
        if (!TIPOS_DISPOSITIVO.includes(query.deviceType)) {
            errorValidacion("Tipo de dispositivo inválido");
        }

        filtros.deviceType = query.deviceType;
    }

    return filtros;
}

// Consultar escaneos (?lotId=, ?deviceType=, ?from=, ?to=, ?limit=)
export async function listar(req, res) {
    try {
        res.json(await QrScan.listar(
            filtrosConsulta(req.query),
            leerLimite(req.query.limit, 100, 1000)
        ));
    } catch (error) {
        responderError(res, error);
    }
}

// Estadísticas: totales, por tipo de dispositivo, por lote y por día
export async function estadisticas(req, res) {
    try {
        res.json(await QrScan.estadisticas(filtrosConsulta(req.query)));
    } catch (error) {
        responderError(res, error);
    }
}

// Trazabilidad pública del lote al que pertenece un código QR
export async function trazabilidad(req, res) {
    try {
        validarToken(req.params.qrToken);

        const lote = await QrScan.trazabilidad(req.params.qrToken);

        if (!lote) {
            errorValidacion("El código QR no corresponde a ningún lote", 404);
        }

        res.json(lote);
    } catch (error) {
        responderError(res, error);
    }
}

// Buscar escaneo por ID
export async function buscar(req, res) {
    try {
        const escaneo = await QrScan.buscar(
            convertirId(req.params.id, "ID de escaneo")
        );

        if (!escaneo) {
            errorValidacion("Escaneo no encontrado", 404);
        }

        res.json(escaneo);
    } catch (error) {
        responderError(res, error);
    }
}

// Registrar escaneo (por lotId o por el qrToken impreso en el código)
export async function crear(req, res) {
    try {
        const escaneo = await validarEscaneo(req.body, req.get("user-agent"));
        const { insertedIds } = await QrScan.crear([escaneo]);

        res.status(201).json({
            mensaje: "Escaneo registrado correctamente",
            id: insertedIds[0]
        });
    } catch (error) {
        responderError(res, error);
    }
}

// Corregir escaneo (location: null elimina la ubicación)
export async function actualizar(req, res) {
    try {
        const original = await QrScan.buscar(
            convertirId(req.params.id, "ID de escaneo")
        );

        if (!original) {
            errorValidacion("Escaneo no encontrado", 404);
        }

        const cuerpo = req.body ?? {};

        if (typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
            errorValidacion("Envíe los cambios del escaneo como un objeto");
        }

        const actual = (campo, valor) =>
            cuerpo[campo] !== undefined ? cuerpo[campo] : valor;

        const escaneo = await validarEscaneo({
            lotId: actual("lotId", String(original.lotId)),
            scannedAt: actual("scannedAt", original.scannedAt.toISOString()),
            deviceType: actual("deviceType", original.deviceType),
            location: actual("location", original.location)
        });

        await QrScan.reemplazar(original, { _id: original._id, ...escaneo });

        res.json({ mensaje: "Escaneo actualizado correctamente" });
    } catch (error) {
        responderError(res, error);
    }
}

// Eliminar escaneo
export async function eliminar(req, res) {
    try {
        const resultado = await QrScan.eliminar(
            convertirId(req.params.id, "ID de escaneo")
        );

        if (!resultado.deletedCount) {
            errorValidacion("Escaneo no encontrado", 404);
        }

        res.json({ mensaje: "Escaneo eliminado correctamente" });
    } catch (error) {
        responderError(res, error);
    }
}
