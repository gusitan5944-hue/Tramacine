import { expect, test } from "bun:test";
import { canvasCoverCandidates } from "@/lib/canvas/project-cover";
import type { CanvasNodeData } from "@/types/canvas";

const node = (id: string, type: string, metadata: Record<string, unknown> = {}) => ({ id, type, metadata }) as CanvasNodeData;

test("空节点和未完成的上传不遮挡真实素材，手动选择优先", () => {
    const nodes = [
        node("video", "video", { assetId: "asset" }),
        node("old", "image", { storageKey: "resource:old" }),
        node("new", "image", { storageKey: "resource:new" }),
        node("empty", "video"),
        node("pending", "image", { fileUpload: {}, content: "blob:upload" }),
    ];
    expect(canvasCoverCandidates(nodes).map((n) => n.id)).toEqual(["video", "new", "old"]);
    expect(canvasCoverCandidates(nodes, "old").map((n) => n.id)).toEqual(["old", "video", "new"]);
    expect(nodes[0]?.id).toBe("video");
});

test("封面支持外部图片、视频首帧、资源封面和关联素材", () => {
    const nodes = [
        node("image", "image", { content: "https://example.org/pic" }),
        node("poster", "video", { videoPreview: { storageKey: "resource:poster" } }),
        node("preview", "video", { previewContent: "https://example.org/preview" }),
        node("linked", "image", { assetId: "asset" }),
        node("text", "text", { content: "hello" }),
    ];
    expect(canvasCoverCandidates(nodes).map((n) => n.id)).toEqual(["linked", "image", "preview", "poster"]);
    expect(canvasCoverCandidates([node("empty", "video"), node("loading", "video", { videoPreview: {} })])).toEqual([]);
});
