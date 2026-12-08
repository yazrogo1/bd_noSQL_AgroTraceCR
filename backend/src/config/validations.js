
import { getDB } from "./database.js";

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