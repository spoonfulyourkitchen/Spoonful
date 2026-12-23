
export type MagneticField = {
  dirX: number;
  dirY: number;
  reach: number;
  power: number;
};

export type MagneticSensorStatus =
  | "checking"
  | "listening"
  | "unsupported"
  | "denied"
  | "error";

type SensorReading = {
  x: number;
  y: number;
  z: number;
};

type SensorInstance = {
  x: number;
  y: number;
  z: number;
  start: () => void;
  stop: () => void;
  addEventListener: (type: string, listener: () => void) => void;
};

type SensorConstructor = new (options?: { frequency?: number }) => SensorInstance;

type SensorWindow = Window & {
  Magnetometer?: SensorConstructor;
  MagnetometerUncalibrated?: SensorConstructor;
};

const DETECTION_START = 80;
const DETECTION_FULL = 320;
const MIN_TRANSVERSE = 0.5;
const POWER_SMOOTHING = 0.25;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export type MagneticSensorOptions = {
  onField: (field: MagneticField | null) => void;
  onStatus: (status: MagneticSensorStatus) => void;
};

export type MagneticSensor = {
  enable: () => void;
  stop: () => void;
};

export function startMagneticSensor({
  onField,
  onStatus,
}: MagneticSensorOptions): MagneticSensor {
  if (typeof window === "undefined") {
    return { enable: () => {}, stop: () => {} };
  }

  const SensorCtor = (window as SensorWindow).Magnetometer ??
    (window as SensorWindow).MagnetometerUncalibrated;

  let sensor: SensorInstance | null = null;
  let power = 0;
  let detected = false;
  let stopped = false;
  let lastDirX = 1;
  let lastDirY = 0;


  function handleReading() {
    if (!sensor || stopped) return;

    const reading: SensorReading = { x: sensor.x, y: sensor.y, z: sensor.z };
    const magnitude = Math.hypot(reading.x, reading.y, reading.z);
    const rawPower = clamp(
      (magnitude - DETECTION_START) / (DETECTION_FULL - DETECTION_START),
      0,
      1,
    );

    const shapedPower = Math.sqrt(rawPower);
    power += (shapedPower - power) * POWER_SMOOTHING;

    if (rawPower <= 0) {
      if (detected || power > 0.02) {
        detected = false;
        power = 0;
        onField(null);
      }
      return;
    }

    const transverse = Math.hypot(reading.x, reading.y);
    if (transverse > MIN_TRANSVERSE) {
      lastDirX = reading.x / transverse;
      lastDirY = -reading.y / transverse;
    }

    const offAxis = clamp(transverse / Math.max(magnitude, 1), 0, 1);

    detected = true;
    onStatus("listening");
    onField({
      dirX: lastDirX,
      dirY: lastDirY,
      reach: 0.15 + 0.85 * Math.sqrt(offAxis),
      power,
    });
  }

  function handleError() {
    if (stopped) return;
    power = 0;
    detected = false;
    onField(null);
    onStatus("denied");
  }

  function enable() {
    if (stopped) return;
    if (!SensorCtor) {
      onStatus("unsupported");
      return;
    }
    if (sensor) return;

    try {
      sensor = new SensorCtor({ frequency: 30 });
      sensor.addEventListener("reading", handleReading);
      sensor.addEventListener("error", handleError);
      sensor.start();
      onStatus("listening");
    } catch (error) {
      sensor = null;
      const name =
        error && typeof error === "object" && "name" in error
          ? String((error as { name?: string }).name)
          : "";
      onStatus(
        name === "NotAllowedError" || name === "SecurityError"
          ? "denied"
          : "error",
      );
    }
  }

  queueMicrotask(() => {
    if (stopped) return;
    onStatus(SensorCtor ? "checking" : "unsupported");
    enable();
  });

  return {
    enable,
    stop() {
      stopped = true;
      power = 0;
      detected = false;
      onField(null);
      if (sensor) {
        try {
          sensor.stop();
        } catch {
        }
        sensor = null;
      }
    },
  };
}
