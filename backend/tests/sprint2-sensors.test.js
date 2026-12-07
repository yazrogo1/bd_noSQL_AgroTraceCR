// Sprint 2: API /api/sensors (consultas, registro, edición y eliminación).

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";

import { conectar, iniciarServidor, pedir } from "./helpers.js";
import { sembrar, IDS } from "../src/seed/monitoreo.seed.js";

const BASE = "AgroTraceCR_test_sprint2";

let servidor;
let client;
let db;

const api = (ruta, metodo, cuerpo) => pedir(servidor.url, ruta, metodo, cuerpo);

const sensorFinca = (cambios = {}) => ({
    serialNumber: "LE-TMP-00099",
    kind: "temperature",
    unit: "celsius",
    farmId: String(IDS.finca),
    ...cambios
});

describe("Sprint 2 · API /api/sensors", () => {

    before(async () => {
        ({ client, db } = await conectar(BASE));
        await db.dropDatabase();
        servidor = await iniciarServidor(BASE);
        await sembrar(db);
    });

    after(async () => {
        await servidor?.detener();
        await db?.dropDatabase();
        await client?.close();
    });

    describe("GET", () => {

        test("lista los sensores con su ubicación y última lectura", async () => {
            const { status, body } = await api("sensors");

            assert.equal(status, 200);
            assert.deepEqual(
                body.map(s => s.serialNumber),
                ["FS-TMP-00017", "LE-HUM-00002", "LE-LUX-00004", "LE-SOI-00003", "LE-TMP-00001"]
            );

            const camion = body[0];
            assert.equal(camion.carrier.tradeName, "Frío Seguro");
            assert.equal(camion.farm, undefined);
            assert.deepEqual(camion.lastReading, {
                recordedAt: "2026-10-29T15:30:00.000Z",
                value: camion.lastReading.value
            });

            assert.ok(body.slice(1).every(s => s.farm.name === "Finca La Esperanza"));
        });

        test("filtra por finca, transportista y magnitud", async () => {
            const finca = await api(`sensors?farmId=${IDS.finca}`);
            const camion = await api(`sensors?carrierId=${IDS.transportista}`);
            const temperatura = await api("sensors?kind=temperature");

            assert.equal(finca.body.length, 4);
            assert.equal(camion.body.length, 1);
            assert.deepEqual(
                temperatura.body.map(s => s.serialNumber),
                ["FS-TMP-00017", "LE-TMP-00001"]
            );
        });

        test("rechaza filtros inválidos", async () => {
            assert.equal((await api("sensors?kind=pressure")).status, 400);
            assert.equal((await api("sensors?farmId=abc")).status, 400);
        });

        test("busca un sensor por ID", async () => {
            const { status, body } = await api(`sensors/${IDS.sensorTransporte}`);

            assert.equal(status, 200);
            assert.equal(body.serialNumber, "FS-TMP-00017");
            assert.equal(body.carrierId, String(IDS.transportista));
        });

        test("responde 404 si no existe y 400 si el ID es inválido", async () => {
            assert.equal((await api(`sensors/${new ObjectId()}`)).status, 404);
            assert.equal((await api("sensors/123")).status, 400);
        });
    });

    describe("POST", () => {

        test("registra un sensor y normaliza el número de serie", async () => {
            const { status, body } = await api("sensors", "POST", sensorFinca({
                serialNumber: "  le-tmp-00099 ",
                status: "ignorado"
            }));

            assert.equal(status, 201);

            const guardado = await db.collection("sensors").findOne({
                _id: new ObjectId(body.id)
            });

            assert.equal(guardado.serialNumber, "LE-TMP-00099");
            assert.ok(guardado.farmId.equals(IDS.finca));
            assert.equal(guardado.status, undefined);
            assert.ok(guardado.createdAt instanceof Date);
            assert.deepEqual(guardado.createdAt, guardado.updatedAt);
        });

        test("responde 409 si el número de serie ya existe (sin importar mayúsculas)", async () => {
            const { status, body } = await api("sensors", "POST", sensorFinca({
                serialNumber: "fs-tmp-00017"
            }));

            assert.equal(status, 409);
            assert.equal(body.mensaje, "Ya existe un sensor con ese número de serie");
        });

        test("rechaza datos inválidos con 400", async (t) => {
            const casos = {
                "sin número de serie": { serialNumber: undefined },
                "número de serie con espacios internos": { serialNumber: "LE TMP 1" },
                "magnitud fuera del catálogo": { kind: "pressure" },
                "unidad que no corresponde": { unit: "lux" },
                "sin unidad": { unit: undefined },
                "finca y vehículo a la vez": { carrierId: String(IDS.transportista) },
                "sin finca ni vehículo": { farmId: undefined },
                "finca inexistente": { farmId: String(new ObjectId()) },
                "ID de finca mal formado": { farmId: "finca-1" },
                "transportista inexistente": {
                    farmId: undefined,
                    carrierId: String(new ObjectId())
                }
            };

            for (const [nombre, cambios] of Object.entries(casos)) {
                await t.test(nombre, async () => {
                    const { status, body } = await api(
                        "sensors",
                        "POST",
                        sensorFinca({ serialNumber: "LE-TMP-00100", ...cambios })
                    );

                    assert.equal(status, 400, body.mensaje);
                    assert.ok(body.mensaje);
                });
            }

            assert.equal(
                await db.collection("sensors").countDocuments({ serialNumber: "LE-TMP-00100" }),
                0
            );
        });
    });

    describe("PUT", () => {

        let id;

        before(async () => {
            id = (await db.collection("sensors").findOne({
                serialNumber: "LE-TMP-00099"
            }))._id;
        });

        test("mueve un sensor de la finca a un vehículo y elimina farmId", async () => {
            const { status } = await api(`sensors/${id}`, "PUT", {
                carrierId: String(IDS.transportista),
                farmId: ""
            });

            assert.equal(status, 200);

            const sensor = await db.collection("sensors").findOne({ _id: id });
            assert.ok(sensor.carrierId.equals(IDS.transportista));
            assert.equal(sensor.farmId, undefined);
            assert.ok(sensor.updatedAt > sensor.createdAt);
        });

        test("cambia la unidad de un sensor sin lecturas", async () => {
            const { status } = await api(`sensors/${id}`, "PUT", { unit: "fahrenheit" });

            assert.equal(status, 200);
            assert.equal(
                (await db.collection("sensors").findOne({ _id: id })).unit,
                "fahrenheit"
            );
        });

        test("impide cambiar la unidad de un sensor con lecturas", async () => {
            const { status } = await api(`sensors/${IDS.sensorTemperatura}`, "PUT", {
                unit: "fahrenheit"
            });

            assert.equal(status, 409);
            assert.equal(
                (await db.collection("sensors").findOne({ _id: IDS.sensorTemperatura })).unit,
                "celsius"
            );
        });

        test("rechaza una magnitud incompatible con la unidad actual", async () => {
            const { status } = await api(`sensors/${id}`, "PUT", { kind: "light_intensity" });

            assert.equal(status, 400);
        });

        test("responde 409 al usar el número de serie de otro sensor", async () => {
            const { status } = await api(`sensors/${id}`, "PUT", {
                serialNumber: "LE-HUM-00002"
            });

            assert.equal(status, 409);
        });

        test("responde 404 si el sensor no existe", async () => {
            const { status } = await api(`sensors/${new ObjectId()}`, "PUT", { unit: "celsius" });

            assert.equal(status, 404);
        });
    });

    describe("DELETE", () => {

        test("impide eliminar un sensor con lecturas", async () => {
            const { status } = await api(`sensors/${IDS.sensorTransporte}`, "DELETE");

            assert.equal(status, 409);
            assert.ok(await db.collection("sensors").findOne({ _id: IDS.sensorTransporte }));
        });

        test("elimina un sensor sin lecturas y luego responde 404", async () => {
            const { _id } = await db.collection("sensors").findOne({
                serialNumber: "LE-TMP-00099"
            });

            assert.equal((await api(`sensors/${_id}`, "DELETE")).status, 200);
            assert.equal((await api(`sensors/${_id}`)).status, 404);
            assert.equal((await api(`sensors/${_id}`, "DELETE")).status, 404);
        });
    });
});
