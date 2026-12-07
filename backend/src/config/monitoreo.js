// Catálogos de sensors, sensorReadings y qrScans (documento del primer avance).

// Cada magnitud solo admite las unidades que le corresponden.
export const UNIDADES_POR_TIPO = {
    temperature: ["celsius", "fahrenheit"],
    relative_humidity: ["percent"],
    soil_moisture: ["percent"],
    light_intensity: ["lux"]
};

export const TIPOS_SENSOR = Object.keys(UNIDADES_POR_TIPO);

export const UNIDADES_SENSOR = ["celsius", "fahrenheit", "percent", "lux"];

// Rango físico aceptado por unidad: un valor fuera de él es una falla del dispositivo.
export const RANGOS_POR_UNIDAD = {
    celsius: { min: -40, max: 85 },
    fahrenheit: { min: -40, max: 185 },
    percent: { min: 0, max: 100 },
    lux: { min: 0, max: 200000 }
};

// Número de serie en mayúsculas para que el índice único no dependa de mayúsculas/minúsculas.
export const PATRON_SERIE = "^[A-Z0-9][A-Z0-9-]{2,39}$";

export const TIPOS_DISPOSITIVO = ["mobile", "tablet", "desktop", "unknown"];
