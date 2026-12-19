import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

export function canvasCoverCandidates(nodes: CanvasNodeData[], selected?: string) {
    const media = nodes.filter(
        ({ type, metadata: m }) =>
            (type === CanvasNodeType.Image || type === CanvasNodeType.Video) && !m?.fileUpload && (m?.assetId || m?.storageKey || m?.content?.trim() || m?.previewContent?.trim() || m?.videoPreview?.storageKey || m?.videoPreview?.content?.trim()),
    );
    const score = (node: CanvasNodeData) => (node.id === selected ? 4 : 0) + (node.metadata?.assetId ? 2 : 0) + (node.type === CanvasNodeType.Image ? 1 : 0);
    return media
        .reverse()
        .sort((a, b) => score(b) - score(a))
        .slice(0, 4);
}

export function previousCoverNode(scope: string, projectId: string) {
    try {
        return localStorage.getItem("studio.cover." + scope + "." + projectId) || undefined;
    } catch {
        return undefined;
    }
}

export function clearPreviousCoverNode(scope: string, projectId: string) {
    try {
        localStorage.removeItem("studio.cover." + scope + "." + projectId);
    } catch {
        // Browser storage may be disabled. The synced cover still takes precedence.
    }
}
