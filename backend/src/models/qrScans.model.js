import { getDB } from "../config/database.js";
import { crearModeloSerie } from "./timeseries.model.js";

const ZONA_HORARIA = "America/Costa_Rica";

const base = crearModeloSerie("qrScans", "scannedAt");

// Código del lote escaneado.
const datosLote = (campoLocal = "lotId") => ({
    $lookup: {
        from: "lots",
        localField: campoLocal,
        foreignField: "_id",
        pipeline: [{ $project: { lotCode: 1 } }],
        as: "lot"
    }
});

const QrScan = {

    ...base,

    async listar(filtros, limite) {
        return await base.listar(filtros, limite, [
            datosLote(),
            { $set: { lot: { $first: "$lot" } } }
        ]);
    },

    async estadisticas(filtros) {
        const [resultado] = await base.coleccion().aggregate([
            { $match: filtros },
            {
                $facet: {
                    resumen: [
                        {
                            $group: {
                                _id: null,
                                totalEscaneos: { $sum: 1 },
                                conUbicacion: {
                                    $sum: { $cond: [{ $ifNull: ["$location", false] }, 1, 0] }
                                },
                                primerEscaneo: { $min: "$scannedAt" },
                                ultimoEscaneo: { $max: "$scannedAt" }
                            }
                        },
                        { $project: { _id: 0 } }
                    ],
                    porDispositivo: [
                        { $group: { _id: "$deviceType", totalEscaneos: { $sum: 1 } } },
                        { $sort: { totalEscaneos: -1, _id: 1 } },
                        { $project: { _id: 0, deviceType: "$_id", totalEscaneos: 1 } }
                    ],
                    porLote: [
                        {
                            $group: {
                                _id: "$lotId",
                                totalEscaneos: { $sum: 1 },
                                ultimoEscaneo: { $max: "$scannedAt" }
                            }
                        },
                        { $sort: { totalEscaneos: -1, _id: 1 } },
                        datosLote("_id"),
                        {
                            $project: {
                                _id: 0,
                                lotId: "$_id",
                                lotCode: { $first: "$lot.lotCode" },
                                totalEscaneos: 1,
                                ultimoEscaneo: 1
                            }
                        }
                    ],
                    porDia: [
                        {
                            $group: {
                                _id: {
                                    $dateTrunc: {
                                        date: "$scannedAt",
                                        unit: "day",
                                        timezone: ZONA_HORARIA
                                    }
                                },
                                totalEscaneos: { $sum: 1 }
                            }
                        },
                        { $sort: { _id: 1 } },
                        { $project: { _id: 0, dia: "$_id", totalEscaneos: 1 } }
                    ]
                }
            }
        ]).toArray();

        return {
            totalEscaneos: 0,
            conUbicacion: 0,
            primerEscaneo: null,
            ultimoEscaneo: null,
            ...resultado.resumen[0],
            porDispositivo: resultado.porDispositivo,
            porLote: resultado.porLote,
            porDia: resultado.porDia
        };
    },

    // Origen del lote para la página pública del código QR. Solo expone datos
    // de trazabilidad: ni precios ni datos de contacto del productor.
    async trazabilidad(qrToken) {
        const [lote] = await getDB().collection("lots").aggregate([
            { $match: { qrToken } },
            {
                $lookup: {
                    from: "crops",
                    localField: "cropId",
                    foreignField: "_id",
                    pipeline: [
                        { $project: { commonName: 1, scientificName: 1, category: 1 } }
                    ],
                    as: "crop"
                }
            },
            {
                $lookup: {
                    from: "farms",
                    localField: "farmId",
                    foreignField: "_id",
                    pipeline: [
                        {
                            $lookup: {
                                from: "users",
                                localField: "producerId",
                                foreignField: "_id",
                                pipeline: [
                                    { $project: { _id: 0, firstName: 1, firstSurname: 1 } }
                                ],
                                as: "producer"
                            }
                        },
                        {
                            $project: {
                                name: 1,
                                "address.province": 1,
                                "address.canton": 1,
                                "address.district": 1,
                                location: 1,
                                areaHectares: 1,
                                altitudeMeters: 1,
                                producer: { $first: "$producer" }
                            }
                        }
                    ],
                    as: "farm"
                }
            },
            {
                $lookup: {
                    from: "certifications",
                    localField: "certificationIds",
                    foreignField: "_id",
                    pipeline: [
                        {
                            $project: {
                                scheme: 1,
                                certificateNumber: 1,
                                issuedAt: 1,
                                expiresAt: 1,
                                vigente: {
                                    $and: [
                                        { $not: [{ $ifNull: ["$revokedAt", false] }] },
                                        { $gt: ["$expiresAt", "$$NOW"] }
                                    ]
                                }
                            }
                        }
                    ],
                    as: "certifications"
                }
            },
            {
                $lookup: {
                    from: "sensors",
                    localField: "farmId",
                    foreignField: "farmId",
                    pipeline: [
                        { $sort: { serialNumber: 1 } },
                        {
                            $lookup: {
                                from: "sensorReadings",
                                localField: "_id",
                                foreignField: "sensorId",
                                pipeline: [
                                    { $sort: { recordedAt: -1 } },
                                    { $limit: 1 },
                                    { $project: { _id: 0, recordedAt: 1, value: 1 } }
                                ],
                                as: "lastReading"
                            }
                        },
                        {
                            $project: {
                                serialNumber: 1,
                                kind: 1,
                                unit: 1,
                                lastReading: { $first: "$lastReading" }
                            }
                        }
                    ],
                    as: "farmSensors"
                }
            },
            {
                $lookup: {
                    from: "qrScans",
                    localField: "_id",
                    foreignField: "lotId",
                    pipeline: [{ $count: "total" }],
                    as: "escaneos"
                }
            },
            {
                $project: {
                    lotCode: 1,
                    variety: 1,
                    harvestDate: 1,
                    cropAttributes: 1,
                    status: 1,
                    crop: { $first: "$crop" },
                    farm: { $first: "$farm" },
                    certifications: 1,
                    farmSensors: 1,
                    totalEscaneos: { $ifNull: [{ $first: "$escaneos.total" }, 0] }
                }
            }
        ]).toArray();

        return lote ?? null;
    }
};

export default QrScan;
