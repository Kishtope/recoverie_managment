"use client";

import { createContext, useContext, useMemo, useState } from "react";

type SoftphoneState = { open: boolean; setOpen: (open: boolean) => void };

// Open/close state of the DeepCall softphone dock, so CallButton can pop it open when a call starts.
const SoftphoneContext = createContext<SoftphoneState | null>(null);

/**
 * @component SoftphoneProvider
 * @description Holds whether the floating softphone is expanded; mounted once in the signed-in layout.
 */
export const SoftphoneProvider = ({ children }: { children: React.ReactNode }) => {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <SoftphoneContext.Provider value={value}>{children}</SoftphoneContext.Provider>;
};

// Safe outside the provider (returns a no-op) so CallButton keeps working for roles without a softphone.
export const useSoftphone = (): SoftphoneState => useContext(SoftphoneContext) ?? { open: false, setOpen: () => {} };
