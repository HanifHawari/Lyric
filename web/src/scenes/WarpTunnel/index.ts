import type { SceneDef } from "../types";
import { TUNNEL_MAIN, TUNNEL_SUB } from "./colors";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const warpTunnel: SceneDef = {
  id: "warp-tunnel",
  name: "WarpTunnel",
  Main,
  Sub,
  palette: { main: TUNNEL_MAIN, sub: TUNNEL_SUB },
};
