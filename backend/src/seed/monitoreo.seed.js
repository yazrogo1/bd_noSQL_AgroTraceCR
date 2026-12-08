// Documentos de prueba de sensors, sensorReadings y qrScans.
// Usa los mismos ObjectId del documento del primer avance para que todos los
// integrantes compartan identificadores al integrar los módulos.
// Uso: npm run seed:monitoreo (requiere MongoDB en ejecución y el archivo .env)

import { Decimal128, ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";

import { connectDB } from "../config/database.js";

import {
    configurarValidaciones,
    configurarOrganizationsFarms,
    configurarCrops,
    configurarLots,
    configurarCertifications,
    configurarSensors,
    configurarSensorReadings,
    configurarQrScans
} from "../config/validations.js";

const oid = hex => new ObjectId(hex);
const fecha = iso => new Date(iso);
const HORA = 3600 * 1000;

export const IDS = {
    productora: oid("6990bcd0560d3f9414000004"),
    certificadora: oid("695bd1f0560d3f9414000001"),
    transportista: oid("69b04000560d3f9414000002"),
    chofer: oid("69b16750560d3f941400000a"),
    restaurante: oid("6a874eb0560d3f9414000008"),
    // Comprador fijo de las pantallas de compras (BUYER_ID en frontend/js/main.js)
    compradora: oid("6b1496021575296108bb8af6"),
    finca: oid("6991d3b8560d3f9414000005"),
    cultivo: oid("6957b340560d3f9414000007"),
    certificacion: oid("6998817c560d3f9414000006"),
    lote: oid("6ae2010c560d3f941400000b"),
    lote2: oid("6b006778560d3f9414000015"),
    sensorTransporte: oid("69b2f818560d3f9414000003"),
    sensorTemperatura: oid("69b6c970560d3f9414000011"),
    sensorHumedad: oid("69b6c970560d3f9414000012"),
    sensorSuelo: oid("69b6c970560d3f9414000013"),
    sensorLuz: oid("69b6c970560d3f9414000014"),
    lecturaEjemplo: oid("6ae34350560d3f941400000e"),
    escaneoEjemplo: oid("6ae54060560d3f9414000010")
};

// Documentos de otros módulos: los que referencian sensores y escaneos, y el
// comprador y el chofer que necesitan las pantallas de compras y los envíos.
// Solo se insertan si no existen, para no sobrescribir datos de otros integrantes.
function documentosReferencia(passwordHash) {

    return {
        users: [
            {
                _id: IDS.productora,
                role: "producer",
                firstName: "Ana",
                middleName: "Lucía",
                firstSurname: "Mora",
                secondSurname: "Vargas",
                idType: "national_id",
                idNumber: "109870654",
                email: "ana.mora@example.com",
                phone: { countryCode: "506", number: "88887777" },
                passwordHash,
                status: "active",
                createdAt: fecha("2026-02-14T18:20:00Z"),
                updatedAt: fecha("2026-02-14T18:20:00Z")
            },
            {
                _id: IDS.chofer,
                role: "carrier",
                firstName: "José",
                middleName: "Pablo",
                firstSurname: "Chaves",
                secondSurname: "Arias",
                idType: "national_id",
                idNumber: "206540321",
                email: "jose.chaves@example.com",
                phone: { countryCode: "506", number: "88104455" },
                passwordHash,
                organizationId: IDS.transportista,
                status: "active",
                createdAt: fecha("2026-03-11T13:00:00Z"),
                updatedAt: fecha("2026-03-11T13:00:00Z")
            },
            {
                _id: IDS.compradora,
                role: "buyer",
                firstName: "Laura",
                firstSurname: "Vargas",
                secondSurname: "Solís",
                idType: "national_id",
                idNumber: "115230487",
                email: "laura.vargas@example.com",
                phone: { countryCode: "506", number: "87012233" },
                passwordHash,
                organizationId: IDS.restaurante,
                status: "active",
                createdAt: fecha("2026-12-05T22:53:54Z"),
                updatedAt: fecha("2026-12-05T22:53:54Z")
            }
        ],

        organizations: [
            {
                _id: IDS.restaurante,
                type: "restaurant",
                legalName: "Sabores del Valle S.A.",
                tradeName: "Sabores del Valle",
                legalId: "3101123456",
                email: "compras.saboresdelvalle@example.com",
                phone: { countryCode: "506", number: "22281234" },
                address: {
                    province: "San José",
                    canton: "Escazú",
                    district: "San Rafael",
                    addressLine: "Frente al parque central, local 4",
                    postalCode: "10203"
                },
                location: {
                    type: "Point",
                    coordinates: [-84.1416, 9.9365]
                },
                createdAt: fecha("2026-08-20T19:00:00Z"),
                updatedAt: fecha("2026-08-20T19:00:00Z")
            },
            {
                _id: IDS.certificadora,
                type: "company",
                legalName: "CertiAgro Costa Rica S.A.",
                tradeName: "CertiAgro",
                legalId: "3101987654",
                email: "certificaciones.certiagro@example.com",
                phone: { countryCode: "506", number: "22905566" },
                createdAt: fecha("2026-01-05T15:00:00Z"),
                updatedAt: fecha("2026-01-05T15:00:00Z")
            },
            {
                _id: IDS.transportista,
                type: "company",
                legalName: "Frío Seguro Logística S.A.",
                tradeName: "Frío Seguro",
                legalId: "3101654321",
                email: "operaciones.frioseguro@example.com",
                phone: { countryCode: "506", number: "24401234" },
                address: {
                    province: "Alajuela",
                    canton: "Alajuela",
                    district: "San José",
                    addressLine: "Bodega 12, Zona Franca Coyol",
                    postalCode: "20108"
                },
                location: {
                    type: "Point",
                    coordinates: [-84.2696, 9.9937]
                },
                createdAt: fecha("2026-03-10T16:00:00Z"),
                updatedAt: fecha("2026-03-10T16:00:00Z")
            }
        ],

        farms: [{
            _id: IDS.finca,
            producerId: IDS.productora,
            name: "Finca La Esperanza",
            address: {
                province: "San José",
                canton: "Dota",
                district: "Santa María",
                addressLine: "200 m norte de la iglesia católica",
                postalCode: "11701"
            },
            location: {
                type: "Point",
                coordinates: [-83.9647, 9.6497]
            },
            areaHectares: 3.5,
            altitudeMeters: 1600,
            createdAt: fecha("2026-02-15T14:10:00Z"),
            updatedAt: fecha("2026-02-15T14:10:00Z")
        }],

        crops: [{
            _id: IDS.cultivo,
            commonName: "Aguacate",
            scientificName: "Persea americana",
            category: "fruit",
            attributeDefinitions: [
                {
                    name: "fruitWeight",
                    dataType: "number",
                    unit: "g",
                    isRequired: false
                },
                {
                    name: "dryMatter",
                    dataType: "number",
                    unit: "percent",
                    isRequired: true
                }
            ],
            createdAt: fecha("2026-01-02T12:00:00Z"),
            updatedAt: fecha("2026-01-02T12:00:00Z")
        }],

        certifications: [{
            _id: IDS.certificacion,
            certifierId: IDS.certificadora,
            farmId: IDS.finca,
            scheme: "organic",
            certificateNumber: "ORG-2026-0042",
            issuedAt: fecha("2026-01-15T00:00:00Z"),
            expiresAt: fecha("2027-01-15T00:00:00Z"),
            documentUrl: "https://example.com/certificates/ORG-2026-0042.pdf",
            createdAt: fecha("2026-02-20T15:45:00Z"),
            updatedAt: fecha("2026-02-20T15:45:00Z")
        }],

        lots: [
            {
                _id: IDS.lote,
                lotCode: "AT-2026-000123",
                qrToken: "q3Zr8KfT0bWm1xYp4LsN7A",
                farmId: IDS.finca,
                cropId: IDS.cultivo,
                variety: "Hass",
                harvestDate: fecha("2026-10-28T13:00:00Z"),
                unit: "kg",
                harvestedQuantity: 500,
                availableQuantity: 380,
                unitPrice: {
                    amount: Decimal128.fromString("1850.00"),
                    currency: "CRC"
                },
                cropAttributes: [
                    { name: "fruitWeight", value: 220, unit: "g" },
                    { name: "dryMatter", value: 23.5, unit: "percent" }
                ],
                certificationIds: [IDS.certificacion],
                status: "listed",
                createdAt: fecha("2026-10-28T14:05:00Z"),
                updatedAt: fecha("2026-10-28T20:00:00Z")
            },
            {
                _id: IDS.lote2,
                lotCode: "AT-2026-000131",
                qrToken: "Lm4Pq9XzR2vT6yWb8NcK1D",
                farmId: IDS.finca,
                cropId: IDS.cultivo,
                variety: "Hass",
                harvestDate: fecha("2026-11-20T13:00:00Z"),
                unit: "kg",
                harvestedQuantity: 420,
                availableQuantity: 300,
                unitPrice: {
                    amount: Decimal128.fromString("1950.00"),
                    currency: "CRC"
                },
                cropAttributes: [
                    { name: "fruitWeight", value: 210, unit: "g" },
                    { name: "dryMatter", value: 24.1, unit: "percent" }
                ],
                certificationIds: [IDS.certificacion],
                status: "listed",
                createdAt: fecha("2026-11-20T15:30:00Z"),
                updatedAt: fecha("2026-11-20T15:30:00Z")
            }
        ]
    };
}

export const SENSORES = [
    {
        _id: IDS.sensorTransporte,
        serialNumber: "FS-TMP-00017",
        kind: "temperature",
        unit: "celsius",
        carrierId: IDS.transportista,
        createdAt: fecha("2026-03-12T17:30:00Z"),
        updatedAt: fecha("2026-03-12T17:30:00Z")
    },
    ...[
        [IDS.sensorTemperatura, "LE-TMP-00001", "temperature", "celsius"],
        [IDS.sensorHumedad, "LE-HUM-00002", "relative_humidity", "percent"],
        [IDS.sensorSuelo, "LE-SOI-00003", "soil_moisture", "percent"],
        [IDS.sensorLuz, "LE-LUX-00004", "light_intensity", "lux"]
    ].map(([_id, serialNumber, kind, unit]) => ({
        _id,
        serialNumber,
        kind,
        unit,
        farmId: IDS.finca,
        createdAt: fecha("2026-03-15T15:00:00Z"),
        updatedAt: fecha("2026-03-15T15:00:00Z")
    }))
];

// Mismo formato que los ObjectId del primer avance: segundos + sufijo fijo + contador.
function idDeterminista(momento, contador) {
    const segundos = Math.floor(momento.getTime() / 1000)
        .toString(16)
        .padStart(8, "0");

    return new ObjectId(
        segundos + "560d3f9414" + contador.toString(16).padStart(6, "0")
    );
}

// Generador con semilla (mulberry32): cada ejecución produce los mismos datos.
function crearAleatorio(semilla) {
    return () => {
        semilla = (semilla + 0x6d2b79f5) | 0;
        let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const redondear = (valor, decimales = 1) =>
    Math.round(valor * 10 ** decimales) / 10 ** decimales;

const acotar = (valor, minimo, maximo) =>
    Math.min(maximo, Math.max(minimo, valor));

function generarLecturas() {

    const aleatorio = crearAleatorio(20261206);
    const lecturas = [];
    let contador = 0x100000;

    const agregar = (sensorId, recordedAt, value) => {
        lecturas.push({
            _id: idDeterminista(recordedAt, contador++),
            recordedAt,
            sensorId,
            value
        });
    };

    // Camión refrigerado durante el envío del 29 de octubre (cada 10 minutos).
    const salida = Date.parse("2026-10-29T12:00:00Z");

    for (let i = 0; i <= 21; i++) {
        const recordedAt = new Date(salida + i * 10 * 60 * 1000);

        if (recordedAt.getTime() === Date.parse("2026-10-29T13:00:00Z")) {
            lecturas.push({
                _id: IDS.lecturaEjemplo,
                recordedAt,
                sensorId: IDS.sensorTransporte,
                value: 6.5
            });
            continue;
        }

        agregar(
            IDS.sensorTransporte,
            recordedAt,
            redondear(6.2 + 0.8 * Math.sin(i / 3) + (aleatorio() - 0.5) * 0.6)
        );
    }

    // Finca La Esperanza (Dota, 1600 m): una lectura por hora durante 8 días.
    const inicio = Date.parse("2026-11-28T00:00:00Z");
    let humedadSuelo = 41;

    for (let h = 0; h < 24 * 8; h++) {

        const recordedAt = new Date(inicio + h * HORA);
        const horaLocal = (recordedAt.getUTCHours() + 18) % 24;
        const dia = Math.floor(h / 24);

        // Ciclo diario: máximo a las 14:00 y mínimo a las 02:00 (hora de Costa Rica).
        const ciclo = Math.sin((2 * Math.PI * (horaLocal - 8)) / 24);

        if (horaLocal === 6 && dia % 2 === 0) {
            humedadSuelo += 7.5;
        }

        humedadSuelo -= 0.11 + 0.1 * Math.max(ciclo, 0);

        const luz = horaLocal >= 6 && horaLocal <= 17
            ? Math.sin((Math.PI * (horaLocal - 5.5)) / 12.5) *
              (65000 + aleatorio() * 25000) *
              (0.55 + aleatorio() * 0.45)
            : 0;

        agregar(
            IDS.sensorTemperatura,
            recordedAt,
            redondear(18 + 5.5 * ciclo + (aleatorio() - 0.5) * 1.2)
        );

        agregar(
            IDS.sensorHumedad,
            recordedAt,
            redondear(acotar(84 - 11 * ciclo + (aleatorio() - 0.5) * 4, 0, 100))
        );

        agregar(
            IDS.sensorSuelo,
            recordedAt,
            redondear(acotar(humedadSuelo, 0, 100))
        );

        agregar(IDS.sensorLuz, recordedAt, Math.round(luz));
    }

    return lecturas;
}

// Puntos de la GAM desde donde se escanean los códigos [longitud, latitud].
const PUNTOS_ESCANEO = [
    [-84.0907, 9.9281],
    [-84.1416, 9.9365],
    [-84.1165, 9.9981],
    [-83.9196, 9.8644],
    [-84.2116, 10.0163],
    [-84.0347, 9.9146]
];

function tipoDispositivo(azar) {
    if (azar < 0.68) return "mobile";
    if (azar < 0.85) return "desktop";
    if (azar < 0.95) return "tablet";
    return "unknown";
}

function generarEscaneos() {

    const aleatorio = crearAleatorio(5060);
    const escaneos = [{
        _id: IDS.escaneoEjemplo,
        scannedAt: fecha("2026-10-31T01:12:00Z"),
        lotId: IDS.lote,
        deviceType: "mobile",
        location: {
            type: "Point",
            coordinates: [-84.1416, 9.9365]
        }
    }];

    const lotes = [
        [IDS.lote, "2026-10-31", 35, 34],
        [IDS.lote2, "2026-11-21", 15, 20]
    ];

    const generados = [];

    for (const [lotId, desde, dias, cantidad] of lotes) {
        for (let i = 0; i < cantidad; i++) {

            // Entre las 07:00 y las 21:59 de Costa Rica (UTC-6).
            const scannedAt = new Date(
                Date.parse(`${desde}T13:00:00Z`) +
                Math.floor(aleatorio() * dias) * 24 * HORA +
                Math.floor(aleatorio() * 15 * 60) * 60 * 1000
            );

            const escaneo = {
                scannedAt,
                lotId,
                deviceType: tipoDispositivo(aleatorio())
            };

            if (aleatorio() < 0.55) {
                const [lng, lat] = PUNTOS_ESCANEO[
                    Math.floor(aleatorio() * PUNTOS_ESCANEO.length)
                ];

                escaneo.location = {
                    type: "Point",
                    coordinates: [
                        redondear(lng + (aleatorio() - 0.5) * 0.02, 4),
                        redondear(lat + (aleatorio() - 0.5) * 0.02, 4)
                    ]
                };
            }

            generados.push(escaneo);
        }
    }

    generados.sort((a, b) => a.scannedAt - b.scannedAt);

    let contador = 0x200000;

    for (const escaneo of generados) {
        escaneos.push({
            _id: idDeterminista(escaneo.scannedAt, contador++),
            ...escaneo
        });
    }

    return escaneos;
}

// Reemplaza solo los documentos del seed: los ObjectId deterministas permiten
// volver a ejecutarlo sin duplicar ni borrar datos creados desde la aplicación.
async function reemplazarSerie(db, nombre, documentos) {

    await db.collection(nombre).deleteMany({
        _id: { $in: documentos.map(d => d._id) }
    });

    await db.collection(nombre).insertMany(documentos);
}

export async function sembrar(db) {

    const passwordHash = await bcrypt.hash("AgroTrace2026", 12);
    const omitidos = [];
    let referencias = 0;

    for (const [nombre, documentos] of Object.entries(
        documentosReferencia(passwordHash)
    )) {
        for (const { _id, ...documento } of documentos) {
            try {
                await db.collection(nombre).updateOne(
                    { _id },
                    { $setOnInsert: documento },
                    { upsert: true }
                );
                referencias++;
            } catch (error) {
                if (error.code !== 11000) throw error;
                omitidos.push(`${nombre} ${_id}`);
            }
        }
    }

    // Los sensores del seed vuelven a su estado inicial en cada ejecución.
    for (const sensor of SENSORES) {
        try {
            await db.collection("sensors").replaceOne(
                { _id: sensor._id },
                sensor,
                { upsert: true }
            );
        } catch (error) {
            if (error.code !== 11000) throw error;
            omitidos.push(`sensors ${sensor._id}`);
        }
    }

    const lecturas = generarLecturas();
    const escaneos = generarEscaneos();

    await reemplazarSerie(db, "sensorReadings", lecturas);
    await reemplazarSerie(db, "qrScans", escaneos);

    return {
        referencias,
        sensores: SENSORES.length,
        lecturas: lecturas.length,
        escaneos: escaneos.length,
        omitidos
    };
}

export async function configurarColecciones() {
    await configurarValidaciones();
    await configurarOrganizationsFarms();
    await configurarCrops();
    await configurarLots();
    await configurarCertifications();
    await configurarSensors();
    await configurarSensorReadings();
    await configurarQrScans();
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    try {
        const db = await connectDB();

        await configurarColecciones();

        const resumen = await sembrar(db);

        console.log("Datos de prueba cargados:", resumen);

        if (resumen.omitidos.length) {
            console.warn(
                "Omitidos por datos únicos repetidos (correo, cédula o número de serie):",
                resumen.omitidos
            );
        }

        process.exit(0);
    } catch (error) {
        console.error("Error al cargar los datos de prueba:", error);
        process.exit(1);
    }
}
