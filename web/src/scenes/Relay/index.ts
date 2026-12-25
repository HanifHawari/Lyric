import type { SceneDef } from "../types";
import { Main } from "./Main";
import { RELAY_PALETTE } from "./RelayView";
import { Sub } from "./Sub";

export const relay: SceneDef = {
  id: "relay",
  name: "Relay",
  Main,
  Sub,
  palette: { main: RELAY_PALETTE, sub: RELAY_PALETTE },
};
