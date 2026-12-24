import { createContext, useContext, type ReactNode } from 'react';
import type { PieceSetId } from '../game/types';

export type UiSkin = 'default' | 'chesscom';

export interface UiSkinState {
  skin: UiSkin;
  pieceSet: PieceSetId;
}

const UiSkinContext = createContext<UiSkinState>({
  skin: 'default',
  pieceSet: 'maestro',
});

export function UiSkinProvider({
  skin,
  pieceSet = 'maestro',
  children,
}: {
  skin: UiSkin;
  pieceSet?: PieceSetId;
  children: ReactNode;
}) {
  return <UiSkinContext.Provider value={{ skin, pieceSet }}>{children}</UiSkinContext.Provider>;
}

export function useUiSkin(): UiSkin {
  return useContext(UiSkinContext).skin;
}

export function useUiSkinState(): UiSkinState {
  return useContext(UiSkinContext);
}
