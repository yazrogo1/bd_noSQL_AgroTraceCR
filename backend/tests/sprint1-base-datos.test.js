// Sprint 1: colecciones, validaciones, índices y documentos de prueba
// de sensors, sensorReadings y qrScans.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";

import { conectar, iniciarServidor } from "./helpers.js";
import { sembrar, IDS } from "../src/seed/monitoreo.seed.js";
import {
    RANGOS_POR_UNIDAD,
    TIPOS_DISPOSITIVO
} from "../src/config/monitoreo.js";

const BASE = "AgroTraceCR_test_sprint1";

let servidor;
let client;
let db;

async function infoColeccion(nombre) {
    const [info] = await db.listCollections({ name: nombre }).toArray();
    return info;
}

async function clavesIndices(nombre) {
    return (await db.collection(nombre).indexes()).map(i => i.key);
}

function sensorValido(cambios = {}) {
    return {
        serialNumber: "TEST-0001",
        kind: "temperature",
        unit: "celsius",
        farmId: new ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...cambios
    };
}

const rechazadoPorValidador = error => error.code === 121;

describe("Sprint 1 · Base de datos de sensors, sensorReadings y qrScans", () => {

    before(async () => {
        ({ client, db } = await conectar(BASE));
        await db.dropDatabase();
        servidor = await iniciarServidor(BASE);
    });

    after(async () => {
        await servidor?.detener();
        await db?.dropDatabase();
        await client?.close();
    });

    test("sensors tiene un validador $jsonSchema estricto", async () => {
        const { options } = await infoColeccion("sensors");

        assert.equal(options.validationLevel, "strict");
        assert.equal(options.validationAction, "error");
        assert.deepEqual(
            options.validator.$jsonSchema.required,
            ["serialNumber", "kind", "unit", "createdAt", "updatedAt"]
        );
    });

    test("sensorReadings y qrScans son colecciones de series de tiempo", async () => {
        const lecturas = await infoColeccion("sensorReadings");
        const escaneos = await infoColeccion("qrScans");

        assert.equal(lecturas.type, "timeseries");
        assert.equal(lecturas.options.timeseries.timeField, "recordedAt");
        assert.equal(lecturas.options.timeseries.metaField, "sensorId");
        assert.equal(lecturas.options.timeseries.granularity, "minutes");

        assert.equal(escaneos.type, "timeseries");
        assert.equal(escaneos.options.timeseries.timeField, "scannedAt");
        assert.equal(escaneos.options.timeseries.metaField, "lotId");
        assert.equal(escaneos.options.timeseries.granularity, "seconds");
    });

    test("los índices de las tres colecciones están creados", async () => {
        const indicesSensores = await db.collection("sensors").indexes();
        const porNombre = Object.fromEntries(
            indicesSensores.map(i => [i.name, i])
        );

        assert.equal(porNombre.serialNumber_1.unique, true);
        assert.deepEqual(
            porNombre.farmId_1.partialFilterExpression,
            { farmId: { $exists: true } }
        );
        assert.deepEqual(
            porNombre.carrierId_1.partialFilterExpression,
            { carrierId: { $exists: true } }
        );

        const lecturas = await clavesIndices("sensorReadings");
        assert.deepEqual(
            lecturas.filter(k => k.sensorId || k.recordedAt),
            [{ sensorId: 1, recordedAt: 1 }, { recordedAt: -1 }]
        );

        const escaneos = await clavesIndices("qrScans");
        for (const clave of [
            { lotId: 1, scannedAt: 1 },
            { scannedAt: -1 },
            { deviceType: 1, scannedAt: -1 },
            { location: "2dsphere" }
        ]) {
            assert.ok(
                escaneos.some(k => JSON.stringify(k) === JSON.stringify(clave)),
                `Falta el índice ${JSON.stringify(clave)}`
            );
        }
    });

    test("el validador acepta sensores de finca y de transporte", async () => {
        const sensores = db.collection("sensors");

        await sensores.insertOne(sensorValido());
        await sensores.insertOne(sensorValido({
            serialNumber: "TEST-0002",
            kind: "light_intensity",
            unit: "lux",
            farmId: undefined,
            carrierId: new ObjectId()
        }), { ignoreUndefined: true });

        assert.equal(
            await sensores.countDocuments({ serialNumber: /^TEST-/ }),
            2
        );
    });

    test("el validador rechaza sensores inválidos", async (t) => {
        const casos = {
            "magnitud fuera del catálogo": { kind: "pressure" },
            "unidad que no corresponde a la magnitud": { unit: "lux" },
            "humedad medida en grados": {
                kind: "relative_humidity",
                unit: "celsius"
            },
            "finca y vehículo a la vez": { carrierId: new ObjectId() },
            "sin finca ni vehículo": { farmId: undefined },
            "sin número de serie": { serialNumber: undefined },
            "número de serie en minúsculas": { serialNumber: "test-0009" },
            "campo que no está en el modelo": { status: "active" },
            "farmId como texto": { farmId: "6991d3b8560d3f9414000005" },
            "createdAt como texto": { createdAt: "2026-03-12" }
        };

        for (const [nombre, cambios] of Object.entries(casos)) {
            await t.test(nombre, async () => {
                await assert.rejects(
                    db.collection("sensors").insertOne(
                        sensorValido({ serialNumber: "TEST-0099", ...cambios }),
                        { ignoreUndefined: true }
                    ),
                    rechazadoPorValidador
                );
            });
        }
    });

    test("el índice único impide repetir el número de serie", async () => {
        await assert.rejects(
            db.collection("sensors").insertOne(sensorValido()),
            error => error.code === 11000
        );

        await db.collection("sensors").deleteMany({ serialNumber: /^TEST-/ });
    });

    test("las series de tiempo exigen una fecha válida en el campo de tiempo", async () => {
        await assert.rejects(
            db.collection("sensorReadings").insertOne({
                sensorId: new ObjectId(),
                value: 20
            })
        );

        await assert.rejects(
            db.collection("qrScans").insertOne({
                scannedAt: "2026-10-31",
                lotId: new ObjectId(),
                deviceType: "mobile"
            })
        );
    });

    test("el seed carga los documentos compartidos del primer avance", async () => {
        const resumen = await sembrar(db);

        assert.deepEqual(resumen.omitidos, []);
        assert.equal(await db.collection("sensors").countDocuments(), 5);
        assert.equal(await db.collection("sensorReadings").countDocuments(), 790);
        assert.equal(await db.collection("qrScans").countDocuments(), 55);

        const sensor = await db.collection("sensors").findOne({
            _id: new ObjectId("69b2f818560d3f9414000003")
        });
        assert.equal(sensor.serialNumber, "FS-TMP-00017");
        assert.equal(sensor.kind, "temperature");
        assert.equal(sensor.unit, "celsius");
        assert.ok(sensor.carrierId.equals("69b04000560d3f9414000002"));
        assert.equal(sensor.farmId, undefined);

        const lectura = await db.collection("sensorReadings").findOne({
            _id: new ObjectId("6ae34350560d3f941400000e")
        });
        assert.ok(lectura.sensorId.equals(IDS.sensorTransporte));
        assert.equal(lectura.value, 6.5);
        assert.equal(
            lectura.recordedAt.toISOString(),
            "2026-10-29T13:00:00.000Z"
        );

        const escaneo = await db.collection("qrScans").findOne({
            _id: new ObjectId("6ae54060560d3f9414000010")
        });
        assert.ok(escaneo.lotId.equals("6ae2010c560d3f941400000b"));
        assert.equal(escaneo.deviceType, "mobile");
        assert.deepEqual(escaneo.location.coordinates, [-84.1416, 9.9365]);

        const lote = await db.collection("lots").findOne({ _id: IDS.lote });
        assert.equal(lote.lotCode, "AT-2026-000123");
        assert.ok(await db.collection("farms").findOne({ _id: IDS.finca }));
        assert.ok(
            await db.collection("organizations").findOne({ _id: IDS.transportista })
        );

        // Comprador fijo de las pantallas de compras (BUYER_ID de frontend/js/main.js)
        // y chofer del primer avance, necesario para registrar envíos.
        const compradora = await db.collection("users").findOne({
            _id: new ObjectId("6b1496021575296108bb8af6")
        });
        const chofer = await db.collection("users").findOne({ _id: IDS.chofer });

        assert.equal(compradora.role, "buyer");
        assert.equal(compradora.status, "active");
        assert.ok(compradora.organizationId.equals(IDS.restaurante));
        assert.equal(chofer.role, "carrier");
        assert.ok(chofer.organizationId.equals(IDS.transportista));
    });

    test("toda lectura apunta a un sensor existente y respeta el rango de su unidad", async () => {
        const lecturas = await db.collection("sensorReadings").aggregate([
            {
                $lookup: {
                    from: "sensors",
                    localField: "sensorId",
                    foreignField: "_id",
                    as: "sensor"
                }
            },
            { $unwind: { path: "$sensor", preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    value: 1,
                    unit: "$sensor.unit"
                }
            }
        ]).toArray();

        assert.equal(lecturas.length, 790);

        for (const { value, unit } of lecturas) {
            assert.ok(unit, "Lectura de un sensor inexistente");
            const { min, max } = RANGOS_POR_UNIDAD[unit];
            assert.ok(value >= min && value <= max, `${value} ${unit}`);
        }
    });

    test("todo escaneo apunta a un lote existente y no guarda datos personales", async () => {
        const escaneos = await db.collection("qrScans").find().toArray();
        const lotes = new Set(
            (await db.collection("lots").find({}, { projection: { _id: 1 } }).toArray())
                .map(l => String(l._id))
        );
        const permitidos = ["_id", "scannedAt", "lotId", "deviceType", "location"];

        for (const escaneo of escaneos) {
            assert.ok(lotes.has(String(escaneo.lotId)));
            assert.ok(TIPOS_DISPOSITIVO.includes(escaneo.deviceType));
            assert.deepEqual(
                Object.keys(escaneo).filter(c => !permitidos.includes(c)),
                []
            );

            if (escaneo.location) {
                const [lng, lat] = escaneo.location.coordinates;
                assert.equal(escaneo.location.type, "Point");
                assert.ok(lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90);
            }
        }
    });

    test("el seed se puede ejecutar de nuevo sin duplicar documentos", async () => {
        await sembrar(db);

        assert.equal(await db.collection("sensors").countDocuments(), 5);
        assert.equal(await db.collection("sensorReadings").countDocuments(), 790);
        assert.equal(await db.collection("qrScans").countDocuments(), 55);
        assert.equal(await db.collection("lots").countDocuments(), 2);
    });

    test("reiniciar el servidor conserva colecciones e índices", async () => {
        const antes = await clavesIndices("qrScans");

        await servidor.detener();
        servidor = await iniciarServidor(BASE);

        assert.deepEqual(await clavesIndices("qrScans"), antes);
        assert.equal((await infoColeccion("sensorReadings")).type, "timeseries");
        assert.equal(await db.collection("sensorReadings").countDocuments(), 790);
    });
});
