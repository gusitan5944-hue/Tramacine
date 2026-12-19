import { resetGenerationTaskMetadata } from "@/lib/canvas/canvas-task-state";
import { assertCurrentUserSession, captureUserSession } from "@/lib/user-scope";
import { flushCanvasStorePersistence, useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useUserStore } from "@/stores/use-user-store";
import { loadCanvasProjectForEditing, saveRemoteUserDataNow } from "./user-data-sync";

export async function duplicateCanvasProject(id: string, title: string) {
    const session = captureUserSession();
    const signedIn = Boolean(useUserStore.getState().user);
    if (signedIn) await loadCanvasProjectForEditing(id);
    assertCurrentUserSession(session);
    const source = useCanvasStore.getState().openProject(id);
    if (!source) throw new Error("画布不存在或已被删除");

    // 节点 ID 在画布内有效，保留它们以维持连线、封面和时间线引用。任务和对话仍归原画布。
    const copy = structuredClone({ ...source, title, createdAt: undefined, chatSessions: [], activeChatId: null });
    for (const node of copy.nodes) {
        if (!node.metadata) continue;
        const metadata = node.metadata;
        if (metadata.fileUpload) throw new Error("请等待画布素材上传完成后再创建副本");
        if (metadata.taskId || metadata.taskClientOperationId || metadata.status === "loading") {
            node.metadata = resetGenerationTaskMetadata(metadata, metadata.content || metadata.storageKey ? "success" : "idle");
        }
        delete node.metadata.generationEffectKeys;
        delete node.metadata.generationBatches;
        delete node.metadata.agentGenerationContinuation;
        if (metadata.drawingId && !metadata.drawingDocument) {
            const { loadCanvasDrawing } = await import("@/lib/canvas/canvas-drawing-storage");
            assertCurrentUserSession(session);
            const drawing = await loadCanvasDrawing(id, metadata.drawingId, { hydrateImages: false });
            if (drawing) node.metadata.drawingDocument = drawing;
        }
    }
    assertCurrentUserSession(session);
    const copyId = useCanvasStore.getState().importProject(copy);
    if (signedIn) await saveRemoteUserDataNow(copyId);
    else await flushCanvasStorePersistence();
    assertCurrentUserSession(session);
    return copyId;
}
