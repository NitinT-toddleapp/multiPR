import { writable } from "svelte/store";
import type { Lane } from "../types";

export const currentLane = writable<Lane | null>(null);
