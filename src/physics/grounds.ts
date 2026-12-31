import type { StadiumId } from '../core/contracts';

/** Water behind the goal: from `edge` (z) backwards, `half` metres to each side, with its surface at `level`. */
export interface Water { readonly edge: number; readonly half: number; readonly level: number }

/** Grounds whose floor is not grass everywhere. The same numbers as the dock in src/stadium/themes/harbor.ts. */
export const WATER: Partial<Record<StadiumId, Water>> = { harbor: { edge: -9.7, half: 6.4, level: -0.8 } };
