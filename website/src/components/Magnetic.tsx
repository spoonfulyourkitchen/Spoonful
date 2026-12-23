"use client";

import {
  createElement,
  type ComponentPropsWithoutRef,
  type ElementType,
} from "react";

type MagneticOwnProps = {
  as?: ElementType;
  strength?: number;
  radius?: number;
  max?: number;
};

export type MagneticProps<T extends ElementType = "div"> = MagneticOwnProps &
  Omit<ComponentPropsWithoutRef<T>, keyof MagneticOwnProps>;

export function Magnetic<T extends ElementType = "div">({
  as,
  strength = 0.34,
  radius = 90,
  max = 26,
  ...rest
}: MagneticProps<T>) {
  const Tag = (as ?? "div") as ElementType;

  return createElement(Tag, {
    "data-magnetic": "",
    "data-magnetic-strength": strength,
    "data-magnetic-radius": radius,
    "data-magnetic-max": max,
    ...rest,
  });
}

export default Magnetic;
