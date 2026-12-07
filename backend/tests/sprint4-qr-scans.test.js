// Sprint 4: API /api/qrScans (escaneos de códigos QR y trazabilidad pública).

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";

import { conectar, iniciarServidor, pedir } from "./helpers.js";
import { sembrar, IDS } from "../src/seed/monitoreo.seed.js";

const BASE = "AgroTraceCR_test_sprint4";
const TOKEN = "q3Zr8KfT0bWm1xYp4LsN7A";

const AGENTES = {
    iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    android: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
    ipad: "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    tabletAndroid: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
    windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
    postman: "PostmanRuntime/7.43.0"
};

let servidor;
let client;
let db;

const api = (ruta, metodo, cuerpo, encabezados) =>
    pedir(servidor.url, ruta, metodo, cuerpo, encabezados);
const escaneos = () => db.collection("qrScans");

describe("Sprint 4 · API /api/qrScans", () => {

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

        test("lista los escaneos del más reciente al más antiguo con el código del lote", async () => {
            const { status, body } = await api("qrScans");

            assert.equal(status, 200);
            assert.equal(body.length, 55);
            assert.ok(body.every((e, i, a) => i === 0 || a[i - 1].scannedAt >= e.scannedAt));
            assert.ok(body.every(e => ["AT-2026-000123", "AT-2026-000131"].includes(e.lot.lotCode)));
        });

        test("filtra por lote, tipo de dispositivo y fechas", async () => {
            const lote2 = await api(`qrScans?lotId=${IDS.lote2}`);
            const moviles = await api("qrScans?deviceType=mobile");
            const octubre = await api("qrScans?to=2026-10-31T23:59:59Z");

            assert.equal(lote2.body.length, 20);
            assert.equal(
                moviles.body.length,
                await escaneos().countDocuments({ deviceType: "mobile" })
            );
            assert.ok(octubre.body.some(e => e._id === String(IDS.escaneoEjemplo)));
            assert.ok(octubre.body.every(e => e.scannedAt <= "2026-10-31T23:59:59Z"));
        });

        test("rechaza filtros inválidos", async () => {
            for (const consulta of ["deviceType=watch", "lotId=abc", "limit=0", "from=hoy"]) {
                assert.equal((await api(`qrScans?${consulta}`)).status, 400, consulta);
            }
        });

        test("busca un escaneo por ID", async () => {
            const { status, body } = await api(`qrScans/${IDS.escaneoEjemplo}`);

            assert.equal(status, 200);
            assert.equal(body.deviceType, "mobile");
            assert.deepEqual(body.location.coordinates, [-84.1416, 9.9365]);
            assert.equal((await api(`qrScans/${new ObjectId()}`)).status, 404);
            assert.equal((await api("qrScans/abc")).status, 400);
        });
    });

    describe("GET /stats", () => {

        test("totales por dispositivo, lote y día cuadran entre sí", async () => {
            const { status, body } = await api("qrScans/stats");
            const suma = lista => lista.reduce((t, x) => t + x.totalEscaneos, 0);

            assert.equal(status, 200);
            assert.equal(body.totalEscaneos, 55);
            assert.equal(suma(body.porDispositivo), 55);
            assert.equal(suma(body.porLote), 55);
            assert.equal(suma(body.porDia), 55);
            assert.equal(
                body.conUbicacion,
                await escaneos().countDocuments({ location: { $exists: true } })
            );

            assert.deepEqual(
                body.porLote.map(l => [l.lotCode, l.totalEscaneos]),
                [["AT-2026-000123", 35], ["AT-2026-000131", 20]]
            );
        });

        test("agrupa los días en hora de Costa Rica", async () => {
            const { body } = await api("qrScans/stats");

            // El escaneo de ejemplo (31/10 01:12 UTC) ocurrió el 30/10 en Costa Rica.
            assert.equal(body.porDia[0].dia, "2026-10-30T06:00:00.000Z");
            assert.equal(body.primerEscaneo, "2026-10-31T01:12:00.000Z");
            assert.ok(body.porDia.every((d, i, a) => i === 0 || a[i - 1].dia < d.dia));
        });

        test("filtra las estadísticas por lote", async () => {
            const { body } = await api(`qrScans/stats?lotId=${IDS.lote2}`);

            assert.equal(body.totalEscaneos, 20);
            assert.equal(body.porLote.length, 1);
        });
    });

    describe("GET /trace/:qrToken", () => {

        test("devuelve el origen del lote: cultivo, finca, certificaciones y sensores", async () => {
            const { status, body } = await api(`qrScans/trace/${TOKEN}`);

            assert.equal(status, 200);
            assert.equal(body.lotCode, "AT-2026-000123");
            assert.equal(body.crop.commonName, "Aguacate");
            assert.equal(body.farm.name, "Finca La Esperanza");
            assert.deepEqual(body.farm.producer, { firstName: "Ana", firstSurname: "Mora" });
            assert.equal(body.certifications[0].scheme, "organic");
            assert.equal(body.certifications[0].vigente, true);
            assert.equal(body.farmSensors.length, 4);
            assert.ok(body.farmSensors.every(s => typeof s.lastReading.value === "number"));
            assert.equal(body.totalEscaneos, 35);
        });

        test("no expone precios, token ni datos de contacto", async () => {
            const { body } = await api(`qrScans/trace/${TOKEN}`);
            const texto = JSON.stringify(body);

            for (const campo of ["unitPrice", "qrToken", "email", "phone", "passwordHash", "idNumber"]) {
                assert.ok(!texto.includes(`"${campo}"`), campo);
            }
        });

        test("responde 404 para un código desconocido y 400 si está mal formado", async () => {
            assert.equal((await api("qrScans/trace/codigoQueNoExiste123")).status, 404);
            assert.equal((await api("qrScans/trace/a%20b")).status, 400);
        });
    });

    describe("POST", () => {

        test("registra el escaneo de un código QR y detecta el dispositivo", async () => {
            const { status, body } = await api(
                "qrScans",
                "POST",
                { qrToken: TOKEN },
                { "User-Agent": AGENTES.iphone }
            );

            assert.equal(status, 201);

            const guardado = await escaneos().findOne({ _id: new ObjectId(body.id) });
            assert.ok(guardado.lotId.equals(IDS.lote));
            assert.equal(guardado.deviceType, "mobile");
            assert.deepEqual(
                Object.keys(guardado).sort(),
                ["_id", "deviceType", "lotId", "scannedAt"]
            );
        });

        test("el nuevo escaneo se refleja en la trazabilidad", async () => {
            assert.equal((await api(`qrScans/trace/${TOKEN}`)).body.totalEscaneos, 36);
        });

        test("clasifica el tipo de dispositivo según el navegador", async (t) => {
            const esperado = {
                android: "mobile",
                ipad: "tablet",
                tabletAndroid: "tablet",
                windows: "desktop",
                postman: "unknown"
            };

            for (const [agente, tipo] of Object.entries(esperado)) {
                await t.test(`${agente} → ${tipo}`, async () => {
                    const { body } = await api(
                        "qrScans",
                        "POST",
                        { lotId: String(IDS.lote2) },
                        { "User-Agent": AGENTES[agente] }
                    );

                    const guardado = await escaneos().findOne({ _id: new ObjectId(body.id) });
                    assert.equal(guardado.deviceType, tipo);
                });
            }
        });

        test("guarda la ubicación sin campos extra y descarta datos personales", async () => {
            const { status, body } = await api("qrScans", "POST", {
                lotId: String(IDS.lote),
                deviceType: "tablet",
                location: { type: "Point", coordinates: [-84.05, 9.93], accuracy: 12 },
                ip: "201.0.0.10",
                userId: String(IDS.productora),
                email: "cliente@example.com"
            });

            assert.equal(status, 201);

            const guardado = await escaneos().findOne({ _id: new ObjectId(body.id) });
            assert.equal(guardado.deviceType, "tablet");
            assert.deepEqual(guardado.location, { type: "Point", coordinates: [-84.05, 9.93] });
            assert.equal(guardado.ip, undefined);
            assert.equal(guardado.userId, undefined);
            assert.equal(guardado.email, undefined);
        });

        test("rechaza escaneos inválidos con 400", async (t) => {
            const casos = {
                "lote y código QR a la vez": { lotId: String(IDS.lote), qrToken: TOKEN },
                "sin lote ni código QR": {},
                "lote inexistente": { lotId: String(new ObjectId()) },
                "código QR desconocido": { qrToken: "codigoQueNoExiste123" },
                "tipo de dispositivo desconocido": { lotId: String(IDS.lote), deviceType: "watch" },
                "ubicación que no es un punto": {
                    lotId: String(IDS.lote),
                    location: { type: "Polygon", coordinates: [-84, 9.9] }
                },
                "coordenadas fuera de rango": {
                    lotId: String(IDS.lote),
                    location: { type: "Point", coordinates: [-84, 95] }
                },
                "coordenadas como texto": {
                    lotId: String(IDS.lote),
                    location: { type: "Point", coordinates: ["-84", "9.9"] }
                },
                "fecha futura": {
                    lotId: String(IDS.lote),
                    scannedAt: new Date(Date.now() + 3600000).toISOString()
                },
                "fecha inválida": { lotId: String(IDS.lote), scannedAt: "ayer" }
            };

            const total = await escaneos().countDocuments();

            for (const [nombre, cuerpo] of Object.entries(casos)) {
                await t.test(nombre, async () => {
                    const { status, body } = await api("qrScans", "POST", cuerpo);
                    assert.equal(status, 400, body.mensaje);
                });
            }

            assert.equal(await escaneos().countDocuments(), total);
        });
    });

    describe("PUT", () => {

        let id;

        before(async () => {
            const { body } = await api("qrScans", "POST", {
                lotId: String(IDS.lote2),
                deviceType: "unknown",
                location: { type: "Point", coordinates: [-84.1, 9.95] }
            });

            id = body.id;
        });

        test("corrige el tipo de dispositivo conservando el mismo _id", async () => {
            const total = await escaneos().countDocuments();
            const { status } = await api(`qrScans/${id}`, "PUT", { deviceType: "desktop" });

            assert.equal(status, 200);
            assert.equal((await api(`qrScans/${id}`)).body.deviceType, "desktop");
            assert.equal(await escaneos().countDocuments(), total);
        });

        test("location: null elimina la ubicación", async () => {
            const { status } = await api(`qrScans/${id}`, "PUT", { location: null });

            assert.equal(status, 200);
            assert.equal((await api(`qrScans/${id}`)).body.location, undefined);
            assert.equal(await escaneos().countDocuments({ _id: new ObjectId(id) }), 1);
        });

        test("rechaza cambios inválidos y deja el escaneo intacto", async () => {
            const { status } = await api(`qrScans/${id}`, "PUT", { deviceType: "watch" });

            assert.equal(status, 400);
            assert.equal((await api(`qrScans/${id}`)).body.deviceType, "desktop");
        });

        test("responde 404 si el escaneo no existe", async () => {
            assert.equal(
                (await api(`qrScans/${new ObjectId()}`, "PUT", { deviceType: "mobile" })).status,
                404
            );
        });
    });

    describe("DELETE", () => {

        test("elimina un escaneo y luego responde 404", async () => {
            const { body } = await api("qrScans", "POST", { lotId: String(IDS.lote) });

            assert.equal((await api(`qrScans/${body.id}`, "DELETE")).status, 200);
            assert.equal((await api(`qrScans/${body.id}`)).status, 404);
            assert.equal((await api(`qrScans/${body.id}`, "DELETE")).status, 404);
        });
    });
});
