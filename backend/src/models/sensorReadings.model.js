import { crearModeloSerie } from "./timeseries.model.js";

const ZONA_HORARIA = "America/Costa_Rica";

const base = crearModeloSerie("sensorReadings", "recordedAt");

// Número de serie, magnitud y unidad del sensor de cada lectura.
const datosSensor = (campoLocal = "sensorId") => ({
    $lookup: {
        from: "sensors",
        localField: campoLocal,
        foreignField: "_id",
        pipeline: [{ $project: { serialNumber: 1, kind: 1, unit: 1 } }],
        as: "sensor"
    }
});

const SensorReading = {

    ...base,

    async listar(filtros, limite) {
        return await base.listar(filtros, limite, [
            datosSensor(),
            { $set: { sensor: { $first: "$sensor" } } }
        ]);
    },

    // Las series de tiempo no admiten índices únicos: los duplicados se buscan aquí.
    async buscarRepetida(lecturas, excluirId) {
        const filtro = {
            $or: lecturas.map(({ sensorId, recordedAt }) => ({ sensorId, recordedAt }))
        };

        if (excluirId) {
            filtro._id = { $ne: excluirId };
        }

        return await base.coleccion().findOne(filtro);
    },

    async ultimaFecha(sensorId) {
        const ultima = await base.coleccion().findOne(
            { sensorId },
            { sort: { recordedAt: -1 }, projection: { recordedAt: 1 } }
        );

        return ultima?.recordedAt ?? null;
    },

    async estadisticas(filtros) {
        return await base.coleccion().aggregate([
            { $match: filtros },
            {
                $group: {
                    _id: "$sensorId",
                    totalLecturas: { $sum: 1 },
                    minimo: { $min: "$value" },
                    maximo: { $max: "$value" },
                    promedio: { $avg: "$value" },
                    primeraLectura: { $min: "$recordedAt" },
                    ultimaLectura: { $max: "$recordedAt" },
                    ultimoValor: {
                        $top: { sortBy: { recordedAt: -1 }, output: "$value" }
                    }
                }
            },
            datosSensor("_id"),
            {
                $project: {
                    _id: 0,
                    sensorId: "$_id",
                    sensor: { $first: "$sensor" },
                    totalLecturas: 1,
                    minimo: 1,
                    maximo: 1,
                    promedio: { $round: ["$promedio", 2] },
                    primeraLectura: 1,
                    ultimaLectura: 1,
                    ultimoValor: 1
                }
            },
            { $sort: { "sensor.serialNumber": 1 } }
        ]).toArray();
    },

    // Promedio, mínimo y máximo por hora o por día (hora de Costa Rica).
    async serie(sensorId, desde, hasta, intervalo) {
        return await base.coleccion().aggregate([
            { $match: { sensorId, recordedAt: { $gte: desde, $lte: hasta } } },
            {
                $group: {
                    _id: {
                        $dateTrunc: {
                            date: "$recordedAt",
                            unit: intervalo,
                            timezone: ZONA_HORARIA
                        }
                    },
                    promedio: { $avg: "$value" },
                    minimo: { $min: "$value" },
                    maximo: { $max: "$value" },
                    totalLecturas: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } },
            {
                $project: {
                    _id: 0,
                    periodo: "$_id",
                    promedio: { $round: ["$promedio", 2] },
                    minimo: 1,
                    maximo: 1,
                    totalLecturas: 1
                }
            }
        ]).toArray();
    }
};

export default SensorReading;
