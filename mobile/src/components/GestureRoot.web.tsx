import React from 'react';

/** The web build uses DOM touch events and needs no gesture handler root. */
export function GestureRoot({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
