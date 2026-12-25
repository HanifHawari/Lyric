import type { SceneDef } from "../types";
import { FLY_PALETTE } from "./colors";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const flyType: SceneDef = {
  id: "fly-type",
  name: "FlyType",
  Main,
  Sub,
  palette: { main: FLY_PALETTE, sub: FLY_PALETTE },
  long: true, // user's favorite: stays for two blocks
};
