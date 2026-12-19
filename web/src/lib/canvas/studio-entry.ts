import type { InsertAssetPayload } from "@/components/canvas/asset-picker-modal";
import { getActiveUserScope } from "@/lib/user-scope";
import type { AgentMediaModels } from "@/services/api/agent";

export type StudioGenerationMode = "request_approval" | "auto";
export type StudioEntry = { kind: "agent"; prompt: string; files: File[]; assets: InsertAssetPayload[]; generationMode?: StudioGenerationMode; mediaModels?: AgentMediaModels } | { kind: "director" | "audio" | "script" | "image" | "video" };
// Attachments stay in memory and can only be picked up once by the destination draft.
let pending: { scope: string; canvasId: string; entry: StudioEntry } | null = null;
export function prepareStudioEntry(canvasId: string, entry: StudioEntry) {
    pending = { scope: getActiveUserScope(), canvasId, entry };
}
export function peekStudioEntry(canvasId: string, agent: boolean) {
    if (!pending || pending.scope !== getActiveUserScope() || pending.canvasId !== canvasId || (pending.entry.kind === "agent") !== agent) return;
    return pending.entry;
}
export function takeStudioEntry(canvasId: string, agent: boolean) {
    const entry = peekStudioEntry(canvasId, agent);
    if (entry) pending = null;
    return entry;
}
