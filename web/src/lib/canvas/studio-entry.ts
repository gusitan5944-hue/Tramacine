import type { InsertAssetPayload } from "@/components/canvas/asset-picker-modal";
import { getActiveUserScope } from "@/lib/user-scope";

export type StudioEntry = { kind: "agent"; prompt: string; files: File[]; assets: InsertAssetPayload[] } | { kind: "director" | "audio" | "script" | "image" | "video" };
// Attachments stay in memory and can only be picked up once by the destination draft.
let pending: { scope: string; canvasId: string; entry: StudioEntry } | null = null;
export function prepareStudioEntry(canvasId: string, entry: StudioEntry) {
    pending = { scope: getActiveUserScope(), canvasId, entry };
}
export function takeStudioEntry(canvasId: string, agent: boolean) {
    if (!pending || pending.scope !== getActiveUserScope() || pending.canvasId !== canvasId || (pending.entry.kind === "agent") !== agent) return;
    const { entry } = pending;
    pending = null;
    return entry;
}
