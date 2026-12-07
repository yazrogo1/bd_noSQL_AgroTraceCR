
import { getDB } from "./database.js";
import {
    PATRON_SERIE,
    TIPOS_SENSOR,
    UNIDADES_POR_TIPO,
    UNIDADES_SENSOR
} from "./monitoreo.js";

export async function configurarValidaciones() {

    const db = getDB();

    const validator = {
        $jsonSchema: {
            bsonType: "object",

            required: [
                "role",
                "firstName",
                "firstSurname",
                "idType",
                "idNumber",
                "email",
                "passwordHash",
                "status",
                "createdAt",
                "updatedAt"
            ],

            properties: {
                role: {
                    enum: [
                        "producer",
                        "buyer",
                        "carrier",
                        "certifier",
                        "admin"
                    ]
                },

                firstName: {
                    bsonType: "string",
                    minLength: 1
                },

                middleName: {
                    bsonType: "string"
                },

                firstSurname: {
                    bsonType: "string",
                    minLength: 1
                },

                secondSurname: {
                    bsonType: "string"
                },

                idType: {
                    bsonType: "string",
                    minLength: 1
                },

                idNumber: {
                    bsonType: "string",
                    minLength: 1
                },

                email: {
                    bsonType: "string",
                    pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
                },

                phone: {
                    bsonType: "object",
                    required: ["countryCode", "number"],
                    properties: {
                        countryCode: {
                            bsonType: "string"
                        },
                        number: {
                            bsonType: "string"
                        }
                    }
                },

                passwordHash: {
                    bsonType: "string"
                },

                organizationId: {
                    bsonType: "objectId"
                },

                status: {
                    enum: [
                        "active",
                        "inactive",
                        "suspended"
                    ]
                },

                createdAt: {
                    bsonType: "date"
                },

                updatedAt: {
                    bsonType: "date"
                }
            }
        }
    };

    const existe = await db.listCollections({
        name: "users"
    }).hasNext();

    if (!existe) {
        await db.createCollection("users", {
            validator,
            validationLevel: "strict",
            validationAction: "error"
        });
    } else {
        await db.command({
            collMod: "users",
            validator,
            validationLevel: "strict",
            validationAction: "error"
        });
    }

    await db.collection("users").createIndex(
        { email: 1 },
        { unique: true }
    );

    await db.collection("users").createIndex(
        { idType: 1, idNumber: 1 },
        { unique: true }
    );

    console.log("Validaciones e índices de users configurados");
}

const texto = {
    bsonType: "string",
    minLength: 1
};

const numero = {
    bsonType: ["double", "int", "long", "decimal"]
};

const correo = {
    bsonType: "string",
    pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
};

const telefono = {
    bsonType: "object",
    required: ["countryCode", "number"],
    properties: {
        countryCode: texto,
        number: texto
    }
};

const direccion = {
    bsonType: "object",
    required: ["province", "canton", "district"],
    properties: {
        province: texto,
        canton: texto,
        district: texto,
        addressLine: texto,
        postalCode: texto
    }
};

const ubicacion = {
    bsonType: "object",
    required: ["type", "coordinates"],
    properties: {
        type: {
            enum: ["Point"]
        },
        coordinates: {
            bsonType: "array",
            minItems: 2,
            maxItems: 2,
            items: [
                {
                    ...numero,
                    minimum: -180,
                    maximum: 180
                },
                {
                    ...numero,
                    minimum: -90,
                    maximum: 90
                }
            ]
        }
    }
};

async function aplicarEsquema(db, nombre, esquema) {

    const validator = {
        $jsonSchema: esquema
    };

    const existe = await db.listCollections({
        name: nombre
    }).hasNext();

    if (existe) {
        await db.command({
            collMod: nombre,
            validator,
            validationLevel: "strict",
            validationAction: "error"
        });
    } else {
        await db.createCollection(nombre, {
            validator,
            validationLevel: "strict",
            validationAction: "error"
        });
    }
}

export async function configurarOrganizationsFarms() {

    const db = getDB();

    await aplicarEsquema(db, "organizations", {
        bsonType: "object",

        required: [
            "type",
            "legalName",
            "legalId",
            "email",
            "createdAt",
            "updatedAt"
        ],

        properties: {
            type: texto,
            legalName: texto,
            tradeName: texto,
            legalId: texto,
            email: correo,
            phone: telefono,
            address: direccion,
            location: ubicacion,
            createdAt: { bsonType: "date" },
            updatedAt: { bsonType: "date" }
        }
    });

    await aplicarEsquema(db, "farms", {
        bsonType: "object",

        required: [
            "producerId",
            "name",
            "address",
            "location",
            "areaHectares",
            "createdAt",
            "updatedAt"
        ],

        properties: {
            producerId: {
                bsonType: "objectId"
            },

            name: texto,
            address: direccion,
            location: ubicacion,

            areaHectares: {
                ...numero,
                minimum: 0,
                exclusiveMinimum: true
            },

            altitudeMeters: numero,
            createdAt: { bsonType: "date" },
            updatedAt: { bsonType: "date" }
        }
    });

    await db.collection("organizations").createIndex(
        { legalId: 1 },
        { unique: true }
    );

    await db.collection("organizations").createIndex(
        { email: 1 },
        { unique: true }
    );

    await db.collection("organizations").createIndex(
        { location: "2dsphere" }
    );

    await db.collection("farms").createIndex(
        { location: "2dsphere" }
    );

    await db.collection("farms").createIndex(
        { producerId: 1 }
    );

    console.log(
        "Validaciones e índices de organizations y farms configurados"
    );
}

export async function configurarCrops() {

    const db = getDB();

    await aplicarEsquema(db, "crops", {
        bsonType: "object",

        required: [
            "commonName",
            "category",
            "attributeDefinitions",
            "createdAt",
            "updatedAt"
        ],

        properties: {
            commonName: texto,
            scientificName: texto,
            category: texto,

            attributeDefinitions: {
                bsonType: "array",
                items: {
                    bsonType: "object",
                    required: [
                        "name",
                        "dataType",
                        "isRequired"
                    ],
                    properties: {
                        name: texto,
                        dataType: texto,
                        unit: texto,
                        isRequired: {
                            bsonType: "bool"
                        }
                    }
                }
            },

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    });

    await db.collection("crops").createIndex(
        { commonName: 1 }
    );

    await db.collection("crops").createIndex(
        { category: 1 }
    );

    console.log("Validaciones e índices de crops configurados");
}

export async function configurarLots() {

    const db = getDB();

    await aplicarEsquema(db, "lots", {
        bsonType: "object",

        required: [
            "lotCode",
            "qrToken",
            "farmId",
            "cropId",
            "harvestDate",
            "unit",
            "harvestedQuantity",
            "availableQuantity",
            "unitPrice",
            "cropAttributes",
            "certificationIds",
            "status",
            "createdAt",
            "updatedAt"
        ],

        properties: {

            lotCode: texto,
            qrToken: texto,

            farmId: {
                bsonType: "objectId"
            },

            cropId: {
                bsonType: "objectId"
            },

            variety: texto,

            harvestDate: {
                bsonType: "date"
            },

            unit: texto,

            harvestedQuantity: {
                ...numero,
                minimum: 0,
                exclusiveMinimum: true
            },

            availableQuantity: {
                ...numero,
                minimum: 0
            },

            unitPrice: {
                bsonType: "object",

                required: ["amount", "currency"],

                properties: {
                    amount: {
                        bsonType: "decimal",
                        minimum: 0
                    },

                    currency: texto
                }
            },

            cropAttributes: {
                bsonType: "array",

                items: {
                    bsonType: "object",

                    required: ["name", "value"],

                    properties: {
                        name: texto,

                        value: {
                            bsonType: [
                                "string",
                                "double",
                                "int",
                                "long",
                                "decimal",
                                "bool"
                            ]
                        },

                        unit: texto
                    }
                }
            },

            certificationIds: {
                bsonType: "array",

                items: {
                    bsonType: "objectId"
                }
            },

            status: texto,

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    });

    await db.collection("lots").createIndex(
        { lotCode: 1 },
        { unique: true }
    );

    await db.collection("lots").createIndex(
        { qrToken: 1 },
        { unique: true }
    );

    await db.collection("lots").createIndex(
        { farmId: 1 }
    );

    await db.collection("lots").createIndex(
        { cropId: 1 }
    );

    await db.collection("lots").createIndex(
        { status: 1 }
    );

    await db.collection("lots").createIndex(
        { harvestDate: 1 }
    );

    console.log("Validaciones e índices de lots configurados");
}

export async function configurarCertifications() {

    const db = getDB();

    await aplicarEsquema(db, "certifications", {
        bsonType: "object",

        required: [
            "certifierId",
            "farmId",
            "scheme",
            "certificateNumber",
            "issuedAt",
            "expiresAt",
            "documentUrl",
            "createdAt",
            "updatedAt"
        ],

        properties: {

            certifierId: {
                bsonType: "objectId"
            },

            farmId: {
                bsonType: "objectId"
            },

            scheme: texto,

            certificateNumber: texto,

            issuedAt: {
                bsonType: "date"
            },

            expiresAt: {
                bsonType: "date"
            },

            revokedAt: {
                bsonType: "date"
            },

            revocationReason: texto,

            documentUrl: texto,

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    });

    await db.collection("certifications").createIndex(
        { certifierId: 1 }
    );

    await db.collection("certifications").createIndex(
        { farmId: 1 }
    );

    await db.collection("certifications").createIndex(
        { certifierId: 1, certificateNumber: 1 },
        { unique: true }
    );

    await db.collection("certifications").createIndex(
        { scheme: 1 }
    );

    await db.collection("certifications").createIndex(
        { expiresAt: 1 }
    );

    console.log(
        "Validaciones e índices de certifications configurados"
    );
}


export async function configurarOrders() {

    const db = getDB();

    await aplicarEsquema(db, "orders", {
        bsonType: "object",

        required: [
            "buyerId",
            "items",
            "total",
            "currency",
            "deliveryAddress",
            "status",
            "createdAt",
            "updatedAt"
        ],

        properties: {

            buyerId: {
                bsonType: "objectId"
            },

            items: {
                bsonType: "array",
                minItems: 1,

                items: {
                    bsonType: "object",

                    required: [
                        "lotId",
                        "quantity",
                        "unit",
                        "unitPrice",
                        "subtotal"
                    ],

                    properties: {

                        lotId: {
                            bsonType: "objectId"
                        },

                        quantity: {
                            ...numero,
                            minimum: 0,
                            exclusiveMinimum: true
                        },

                        unit: texto,

                        unitPrice: {
                            bsonType: "object",

                            required: [
                                "amount",
                                "currency"
                            ],

                            properties: {
                                amount: {
                                    bsonType: "decimal",
                                    minimum: 0
                                },

                                currency: texto
                            }
                        },

                        subtotal: {
                            bsonType: "decimal",
                            minimum: 0
                        }
                    }
                }
            },

            total: {
                bsonType: "decimal",
                minimum: 0
            },

            currency: texto,

            deliveryAddress: direccion,

            status: {
                enum: [
                    "pending",
                    "confirmed",
                    "shipped",
                    "delivered",
                    "cancelled"
                ]
            },

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    });

    await db.collection("orders").createIndex(
        { buyerId: 1, createdAt: -1 }
    );

    await db.collection("orders").createIndex(
        { status: 1 }
    );

    await db.collection("orders").createIndex(
        { "items.lotId": 1 }
    );

    await db.collection("orders").createIndex(
        { createdAt: -1 }
    );

    console.log(
        "Validaciones e índices de orders configurados"
    );
}

export async function configurarShipments() {

    const db = getDB();

    await aplicarEsquema(db, "shipments", {
        bsonType: "object",

        required: [
            "orderId",
            "carrierId",
            "trackingNumber",
            "destination",
            "status",
            "trackingHistory",
            "createdAt",
            "updatedAt"
        ],

        properties: {

            orderId: {
                bsonType: "objectId"
            },

            carrierId: {
                bsonType: "objectId"
            },

            trackingNumber: texto,

            destination: direccion,

            status: {
                enum: [
                    "pending",
                    "in_transit",
                    "delivered",
                    "cancelled"
                ]
            },

            trackingHistory: {
                bsonType: "array",
                minItems: 1,

                items: {
                    bsonType: "object",

                    required: [
                        "status",
                        "date"
                    ],

                    properties: {

                        status: {
                            enum: [
                                "pending",
                                "in_transit",
                                "delivered",
                                "cancelled"
                            ]
                        },

                        location: texto,

                        description: texto,

                        date: {
                            bsonType: "date"
                        }
                    }
                }
            },

            estimatedDelivery: {
                bsonType: "date"
            },

            deliveredAt: {
                bsonType: "date"
            },

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    });

    await db.collection("shipments").createIndex(
    { orderId: 1 },
    { unique: true }
);

    await db.collection("shipments").createIndex(
        { trackingNumber: 1 },
        { unique: true }
    );

    await db.collection("shipments").createIndex(
        { carrierId: 1, status: 1 }
    );

    await db.collection("shipments").createIndex(
        { status: 1 }
    );

    console.log(
        "Validaciones e índices de shipments configurados"
    );
}

export async function configurarReviews() {

    const db = getDB();

    await aplicarEsquema(db, "reviews", {
        bsonType: "object",

        required: [
            "buyerId",
            "orderId",
            "lotId",
            "rating",
            "createdAt",
            "updatedAt"
        ],

        properties: {

            buyerId: {
                bsonType: "objectId"
            },

            orderId: {
                bsonType: "objectId"
            },

            lotId: {
                bsonType: "objectId"
            },

            rating: {
                bsonType: "int",
                minimum: 1,
                maximum: 5
            },

            comment: {
                bsonType: "string",
                maxLength: 1000
            },

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        }
    });

    await db.collection("reviews").createIndex(
        { lotId: 1, createdAt: -1 }
    );

    await db.collection("reviews").createIndex(
        { buyerId: 1, createdAt: -1 }
    );

    await db.collection("reviews").createIndex(
        { orderId: 1 }
    );

    await db.collection("reviews").createIndex(
        { buyerId: 1, orderId: 1, lotId: 1 },
        { unique: true }
    );

    await db.collection("reviews").createIndex(
        { lotId: 1, rating: 1 }
    );

    console.log(
        "Validaciones e índices de reviews configurados"
    );
}

// Integrante 4: sensors, sensorReadings y qrScans

export async function configurarSensors() {

    const db = getDB();

    await aplicarEsquema(db, "sensors", {
        bsonType: "object",

        required: [
            "serialNumber",
            "kind",
            "unit",
            "createdAt",
            "updatedAt"
        ],

        // Rechaza campos que no están en el modelo (_id debe listarse).
        additionalProperties: false,

        properties: {
            _id: {
                bsonType: "objectId"
            },

            serialNumber: {
                bsonType: "string",
                pattern: PATRON_SERIE
            },

            kind: {
                enum: TIPOS_SENSOR
            },

            unit: {
                enum: UNIDADES_SENSOR
            },

            farmId: {
                bsonType: "objectId"
            },

            carrierId: {
                bsonType: "objectId"
            },

            createdAt: {
                bsonType: "date"
            },

            updatedAt: {
                bsonType: "date"
            }
        },

        // Instalado en una finca o en un vehículo de transporte, nunca en ambos.
        oneOf: [
            {
                required: ["farmId"],
                not: { required: ["carrierId"] }
            },
            {
                required: ["carrierId"],
                not: { required: ["farmId"] }
            }
        ],

        // La unidad debe corresponder a la magnitud que mide el sensor.
        anyOf: Object.entries(UNIDADES_POR_TIPO).map(
            ([tipo, unidades]) => ({
                properties: {
                    kind: { enum: [tipo] },
                    unit: { enum: unidades }
                }
            })
        )
    });

    await db.collection("sensors").createIndex(
        { serialNumber: 1 },
        { unique: true }
    );

    await db.collection("sensors").createIndex(
        { farmId: 1 },
        { partialFilterExpression: { farmId: { $exists: true } } }
    );

    await db.collection("sensors").createIndex(
        { carrierId: 1 },
        { partialFilterExpression: { carrierId: { $exists: true } } }
    );

    console.log("Validaciones e índices de sensors configurados");
}

// MongoDB rechaza 'validator' en colecciones de series de tiempo (create y
// collMod), por eso sensorReadings y qrScans se validan en la API.
async function aplicarSerieTiempo(db, nombre, timeseries) {

    const [coleccion] = await db.listCollections({
        name: nombre
    }).toArray();

    if (!coleccion) {
        await db.createCollection(nombre, { timeseries });
        return;
    }

    if (coleccion.type !== "timeseries") {
        console.warn(
            `La colección ${nombre} existe pero no es de series de tiempo; ` +
            "elimínela para que el servidor la vuelva a crear"
        );
    }
}

export async function configurarSensorReadings() {

    const db = getDB();

    await aplicarSerieTiempo(db, "sensorReadings", {
        timeField: "recordedAt",
        metaField: "sensorId",
        granularity: "minutes"
    });

    // Lecturas de un sensor en un rango de fechas.
    await db.collection("sensorReadings").createIndex(
        { sensorId: 1, recordedAt: 1 }
    );

    // Últimas lecturas de todos los sensores.
    await db.collection("sensorReadings").createIndex(
        { recordedAt: -1 }
    );

    console.log("Serie de tiempo e índices de sensorReadings configurados");
}

export async function configurarQrScans() {

    const db = getDB();

    await aplicarSerieTiempo(db, "qrScans", {
        timeField: "scannedAt",
        metaField: "lotId",
        granularity: "seconds"
    });

    // Escaneos de un lote en un rango de fechas.
    await db.collection("qrScans").createIndex(
        { lotId: 1, scannedAt: 1 }
    );

    // Escaneos recientes de todos los lotes.
    await db.collection("qrScans").createIndex(
        { scannedAt: -1 }
    );

    // Estadísticas por tipo de dispositivo.
    await db.collection("qrScans").createIndex(
        { deviceType: 1, scannedAt: -1 }
    );

    // Ubicación opcional del escaneo (GeoJSON).
    await db.collection("qrScans").createIndex(
        { location: "2dsphere" }
    );

    console.log("Serie de tiempo e índices de qrScans configurados");
}