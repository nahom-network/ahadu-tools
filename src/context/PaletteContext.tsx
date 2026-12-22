import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CommandPalette } from '../components/CommandPalette';

interface PaletteContextValue {
  openPalette: () => void;
  closePalette: () => void;
}

const PaletteContext = createContext<PaletteContextValue>({
  openPalette: () => undefined,
  closePalette: () => undefined,
});

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openPalette = useCallback(() => setOpen(true), []);
  const closePalette = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ openPalette, closePalette }), [openPalette, closePalette]);

  return (
    <PaletteContext.Provider value={value}>
      {children}
      <CommandPalette open={open} onClose={closePalette} />
    </PaletteContext.Provider>
  );
}

export function usePalette(): PaletteContextValue {
  return useContext(PaletteContext);
}
