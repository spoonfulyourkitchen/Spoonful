"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { startMagnetic, type MagneticEngine } from "@/lib/magnetic";
import {
  startMagneticSensor,
  type MagneticSensor,
  type MagneticSensorStatus,
} from "@/lib/magnetic-sensor";

type MagneticFieldValue = {
  status: MagneticSensorStatus;
  detected: boolean;
  enable: () => void;
};

const MagneticFieldContext = createContext<MagneticFieldValue | null>(null);

export function MagneticProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<MagneticSensorStatus>("checking");
  const [detected, setDetected] = useState(false);
  const engineRef = useRef<MagneticEngine | null>(null);
  const sensorRef = useRef<MagneticSensor | null>(null);
  const detectedRef = useRef(false);

  useEffect(() => {
    const engine = startMagnetic();
    engineRef.current = engine;

    const sensor = startMagneticSensor({
      onStatus: (next) => setStatus(next),
      onField: (field) => {
        engine.setField(field);
        const nextDetected = Boolean(field);
        if (nextDetected !== detectedRef.current) {
          detectedRef.current = nextDetected;
          setDetected(nextDetected);
        }
      },
    });
    sensorRef.current = sensor;

    return () => {
      sensor.stop();
      engine.stop();
      sensorRef.current = null;
      engineRef.current = null;
    };
  }, []);

  const enable = useCallback(() => {
    sensorRef.current?.enable();
  }, []);

  const value = useMemo<MagneticFieldValue>(
    () => ({ status, detected, enable }),
    [status, detected, enable],
  );

  return (
    <MagneticFieldContext.Provider value={value}>
      {children}
    </MagneticFieldContext.Provider>
  );
}

export function useMagneticField() {
  const context = useContext(MagneticFieldContext);
  if (!context) {
    throw new Error("useMagneticField must be used within a MagneticProvider");
  }
  return context;
}

export default MagneticProvider;
