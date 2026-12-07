// Sprint 3: API /api/sensorReadings (serie de tiempo de lecturas).

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";

import { conectar, iniciarServidor, pedir } from "./helpers.js";
import { sembrar, IDS } from "../src/seed/monitoreo.seed.js";

const BASE = "AgroTraceCR_test_sprint3";

let servidor;
let client;
let db;

const api = (ruta, metodo, cuerpo) => pedir(servidor.url, ruta, metodo, cuerpo);
const lecturas = () => db.collection("sensorReadings");
const minutosAtras = minutos => new Date(Date.now() - minutos * 60000).toISOString();

describe("Sprint 3 · API /api/sensorReadings", () => {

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

        test("lista las lecturas de un sensor de la más reciente a la más antigua", async () => {
            const { status, body } = await api(
                `sensorReadings?sensorId=${IDS.sensorTemperatura}&limit=5`
            );

            assert.equal(status, 200);
            assert.equal(body.length, 5);
            assert.equal(body[0].recordedAt, "2026-12-05T23:00:00.000Z");
            assert.equal(body[4].recordedAt, "2026-12-05T19:00:00.000Z");
            assert.ok(body.every(l => l.sensor.serialNumber === "LE-TMP-00001"));
        });

        test("aplica un límite de 100 lecturas por defecto", async () => {
            assert.equal((await api("sensorReadings")).body.length, 100);
        });

        test("filtra por rango de fechas (inclusivo)", async () => {
            const { body } = await api(
                `sensorReadings?sensorId=${IDS.sensorTransporte}` +
                "&from=2026-10-29T13:00:00Z&to=2026-10-29T14:00:00Z"
            );

            assert.equal(body.length, 7);
            assert.ok(body.some(l => l._id === String(IDS.lecturaEjemplo)));
        });

        test("rechaza parámetros inválidos", async () => {
            for (const consulta of [
                "limit=0",
                "limit=1001",
                "from=ayer",
                "from=2026-12-01&to=2026-11-01",
                "sensorId=abc"
            ]) {
                assert.equal((await api(`sensorReadings?${consulta}`)).status, 400, consulta);
            }
        });

        test("busca una lectura por ID", async () => {
            const { status, body } = await api(`sensorReadings/${IDS.lecturaEjemplo}`);

            assert.equal(status, 200);
            assert.equal(body.value, 6.5);
            assert.equal(body.sensorId, String(IDS.sensorTransporte));
            assert.equal((await api(`sensorReadings/${new ObjectId()}`)).status, 404);
            assert.equal((await api("sensorReadings/xyz")).status, 400);
        });
    });

    describe("GET /stats", () => {

        test("calcula total, mínimo, máximo, promedio y última lectura por sensor", async () => {
            const { status, body } = await api("sensorReadings/stats");

            assert.equal(status, 200);
            assert.equal(body.length, 5);

            const camion = body.find(s => s.sensor.serialNumber === "FS-TMP-00017");
            assert.equal(camion.totalLecturas, 22);
            assert.equal(camion.primeraLectura, "2026-10-29T12:00:00.000Z");
            assert.equal(camion.ultimaLectura, "2026-10-29T15:30:00.000Z");

            const ultima = await lecturas().findOne(
                { sensorId: IDS.sensorTransporte },
                { sort: { recordedAt: -1 } }
            );
            assert.equal(camion.ultimoValor, ultima.value);
        });

        test("coincide con los valores calculados directamente", async () => {
            const valores = (await lecturas()
                .find({ sensorId: IDS.sensorHumedad })
                .toArray()).map(l => l.value);

            const { body: [humedad] } = await api(
                `sensorReadings/stats?sensorId=${IDS.sensorHumedad}`
            );
            const promedio = valores.reduce((a, b) => a + b, 0) / valores.length;

            assert.equal(humedad.totalLecturas, valores.length);
            assert.equal(humedad.minimo, Math.min(...valores));
            assert.equal(humedad.maximo, Math.max(...valores));
            assert.ok(Math.abs(humedad.promedio - promedio) <= 0.005);
        });

        test("respeta el rango de fechas", async () => {
            const { body } = await api(
                `sensorReadings/stats?sensorId=${IDS.sensorLuz}` +
                "&from=2026-12-01T00:00:00Z&to=2026-12-01T23:59:59Z"
            );

            assert.equal(body.length, 1);
            assert.equal(body[0].totalLecturas, 24);
        });
    });

    describe("GET /series", () => {

        test("sin fechas devuelve los 7 días previos a la última lectura, por hora", async () => {
            const { status, body } = await api(
                `sensorReadings/series?sensorId=${IDS.sensorTemperatura}`
            );

            assert.equal(status, 200);
            assert.equal(body.intervalo, "hour");
            assert.equal(body.hasta, "2026-12-05T23:00:00.000Z");
            assert.equal(body.desde, "2026-11-28T23:00:00.000Z");
            assert.equal(body.puntos.length, 7 * 24 + 1);
            assert.ok(body.puntos.every((p, i, a) => i === 0 || a[i - 1].periodo < p.periodo));
        });

        test("agrupa por día en hora de Costa Rica", async () => {
            const { body } = await api(
                `sensorReadings/series?sensorId=${IDS.sensorTemperatura}&interval=day` +
                "&from=2026-11-28T06:00:00Z&to=2026-12-06T05:59:59Z"
            );

            assert.equal(body.puntos.length, 8);
            assert.equal(body.puntos[0].periodo, "2026-11-28T06:00:00.000Z");
            assert.equal(body.puntos[7].totalLecturas, 18);
            assert.equal(body.puntos.reduce((t, p) => t + p.totalLecturas, 0), 186);
            assert.ok(body.puntos.every(p => p.minimo <= p.promedio && p.promedio <= p.maximo));
        });

        test("valida sensor, intervalo y rango", async () => {
            const sensor = `sensorId=${IDS.sensorTemperatura}`;

            assert.equal((await api("sensorReadings/series")).status, 400);
            assert.equal((await api(`sensorReadings/series?sensorId=${new ObjectId()}`)).status, 404);
            assert.equal((await api(`sensorReadings/series?${sensor}&interval=minute`)).status, 400);
            assert.equal(
                (await api(`sensorReadings/series?${sensor}&from=2026-01-01&to=2026-03-01`)).status,
                400
            );
            assert.equal(
                (await api(`sensorReadings/series?${sensor}&from=2026-03-01&to=2026-01-01&interval=day`)).status,
                400
            );
        });
    });

    describe("POST", () => {

        test("registra una lectura y usa la hora actual si no se indica", async () => {
            const antes = Date.now();
            const { status, body } = await api("sensorReadings", "POST", {
                sensorId: String(IDS.sensorTransporte),
                value: 4.2
            });

            assert.equal(status, 201);

            const guardada = await lecturas().findOne({ _id: new ObjectId(body.id) });
            assert.equal(guardada.value, 4.2);
            assert.ok(guardada.sensorId.equals(IDS.sensorTransporte));
            assert.ok(guardada.recordedAt.getTime() >= antes - 1000);
        });

        test("la última lectura se refleja en /api/sensors", async () => {
            const { body } = await api(`sensors/${IDS.sensorTransporte}`);

            assert.equal(body.lastReading.value, 4.2);
        });

        test("registra varias lecturas de un dispositivo en una sola solicitud", async () => {
            const { status, body } = await api("sensorReadings", "POST", [
                { sensorId: String(IDS.sensorSuelo), recordedAt: minutosAtras(30), value: 40.5 },
                { sensorId: String(IDS.sensorSuelo), recordedAt: minutosAtras(20), value: 40.1 },
                { sensorId: String(IDS.sensorLuz), recordedAt: minutosAtras(20), value: 52000 }
            ]);

            assert.equal(status, 201);
            assert.equal(body.ids.length, 3);
            assert.equal(
                await lecturas().countDocuments({ _id: { $in: body.ids.map(id => new ObjectId(id)) } }),
                3
            );
        });

        test("rechaza lecturas inválidas con 400", async (t) => {
            const valida = {
                sensorId: String(IDS.sensorHumedad),
                recordedAt: minutosAtras(5),
                value: 80
            };

            const casos = {
                "sin sensor": { sensorId: undefined },
                "sensor inexistente": { sensorId: String(new ObjectId()) },
                "valor como texto": { value: "80" },
                "sin valor": { value: undefined },
                "humedad mayor a 100 %": { value: 120 },
                "fecha futura": { recordedAt: new Date(Date.now() + 3600000).toISOString() },
                "fecha inválida": { recordedAt: "ayer" }
            };

            const total = await lecturas().countDocuments();

            for (const [nombre, cambios] of Object.entries(casos)) {
                await t.test(nombre, async () => {
                    const { status, body } = await api(
                        "sensorReadings",
                        "POST",
                        { ...valida, ...cambios }
                    );

                    assert.equal(status, 400, body.mensaje);
                });
            }

            await t.test("luz negativa y temperatura sobre 85 °C", async () => {
                const luz = await api("sensorReadings", "POST", {
                    sensorId: String(IDS.sensorLuz), value: -5
                });
                const calor = await api("sensorReadings", "POST", {
                    sensorId: String(IDS.sensorTemperatura), value: 90
                });

                assert.equal(luz.status, 400);
                assert.equal(calor.status, 400);
            });

            assert.equal(await lecturas().countDocuments(), total);
        });

        test("un lote con una lectura inválida no guarda ninguna", async () => {
            const total = await lecturas().countDocuments();

            const { status, body } = await api("sensorReadings", "POST", [
                { sensorId: String(IDS.sensorSuelo), value: 39 },
                { sensorId: String(IDS.sensorSuelo), value: 140 }
            ]);

            assert.equal(status, 400);
            assert.match(body.mensaje, /^Lectura 2:/);
            assert.equal(await lecturas().countDocuments(), total);
        });

        test("limita la cantidad de lecturas por solicitud", async () => {
            const muchas = Array.from({ length: 501 }, (_, i) => ({
                sensorId: String(IDS.sensorSuelo),
                recordedAt: minutosAtras(600 + i),
                value: 40
            }));

            assert.equal((await api("sensorReadings", "POST", [])).status, 400);
            assert.equal((await api("sensorReadings", "POST", muchas)).status, 400);
        });

        test("responde 409 si el sensor ya tiene una lectura en ese instante", async () => {
            const existente = await api("sensorReadings", "POST", {
                sensorId: String(IDS.sensorTransporte),
                recordedAt: "2026-10-29T13:00:00Z",
                value: 6.9
            });

            const instante = minutosAtras(90);
            const repetidaEnLote = await api("sensorReadings", "POST", [
                { sensorId: String(IDS.sensorSuelo), recordedAt: instante, value: 41 },
                { sensorId: String(IDS.sensorSuelo), recordedAt: instante, value: 42 }
            ]);

            assert.equal(existente.status, 409);
            assert.equal(repetidaEnLote.status, 409);
        });
    });

    describe("PUT", () => {

        let id;

        before(async () => {
            const { body } = await api("sensorReadings", "POST", {
                sensorId: String(IDS.sensorHumedad),
                recordedAt: minutosAtras(10),
                value: 81.4
            });

            id = body.id;
        });

        test("corrige el valor conservando el mismo _id", async () => {
            const total = await lecturas().countDocuments();
            const { status } = await api(`sensorReadings/${id}`, "PUT", { value: 79.9 });

            assert.equal(status, 200);
            assert.equal((await api(`sensorReadings/${id}`)).body.value, 79.9);
            assert.equal(await lecturas().countDocuments(), total);
            assert.equal(await lecturas().countDocuments({ _id: new ObjectId(id) }), 1);
        });

        test("guardar sin cambios no duplica la lectura", async () => {
            const { status } = await api(`sensorReadings/${id}`, "PUT", {});

            assert.equal(status, 200);
            assert.equal(await lecturas().countDocuments({ _id: new ObjectId(id) }), 1);
        });

        test("rechaza un valor fuera de rango y deja la lectura intacta", async () => {
            const { status } = await api(`sensorReadings/${id}`, "PUT", { value: 101 });

            assert.equal(status, 400);
            assert.equal((await api(`sensorReadings/${id}`)).body.value, 79.9);
        });

        test("responde 409 si la nueva fecha choca con otra lectura del sensor", async () => {
            const { status } = await api(`sensorReadings/${id}`, "PUT", {
                recordedAt: "2026-12-01T12:00:00Z"
            });

            assert.equal(status, 409);
            assert.equal(await lecturas().countDocuments({ _id: new ObjectId(id) }), 1);
        });

        test("responde 404 si la lectura no existe", async () => {
            assert.equal(
                (await api(`sensorReadings/${new ObjectId()}`, "PUT", { value: 50 })).status,
                404
            );
        });
    });

    describe("DELETE", () => {

        test("elimina una lectura y luego responde 404", async () => {
            const { body } = await api("sensorReadings", "POST", {
                sensorId: String(IDS.sensorSuelo),
                recordedAt: minutosAtras(3),
                value: 38.2
            });

            assert.equal((await api(`sensorReadings/${body.id}`, "DELETE")).status, 200);
            assert.equal((await api(`sensorReadings/${body.id}`)).status, 404);
            assert.equal((await api(`sensorReadings/${body.id}`, "DELETE")).status, 404);
        });
    });
});
