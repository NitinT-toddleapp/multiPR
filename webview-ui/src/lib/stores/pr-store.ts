import { writable } from "svelte/store";
import type { ReviewResult, ScanResult, PrInfo } from "../types";

export const reviewResult = writable<ReviewResult | null>(null);
export const scanResult = writable<ScanResult | null>(null);
export const prInfo = writable<PrInfo | null>(null);
