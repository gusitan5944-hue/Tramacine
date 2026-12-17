import { createCanvasNode } from "@/lib/canvas/canvas-project-domain";
import type { CanvasProject } from "@/stores/canvas/use-canvas-store";
import { CanvasNodeType } from "@/types/canvas";
import type { StudioWork } from "./studio-works";

// Each use produces a new graph. The reference film is a preview, never a generated asset.
export function createStudioTemplate(item: StudioWork, width: number): Partial<CanvasProject> {
    const story = createCanvasNode(CanvasNodeType.Text, { x: 160, y: 220 }, { content: item.prompt, composerContent: item.prompt });
    story.title = "镜头描述";
    const type = item.mode === "video" ? CanvasNodeType.Video : item.mode === "image" ? CanvasNodeType.Image : CanvasNodeType.Text;
    const target = createCanvasNode(
        type,
        { x: 705, y: 220 },
        {
            prompt: item.prompt,
            composerContent: item.prompt,
            ...(item.ratio ? { size: item.ratio } : {}),
            ...(item.mode === "video" && item.seconds ? { seconds: item.seconds } : {}),
        },
    );
    target.title = item.title;
    return {
        title: item.title + " · 副本",
        nodes: [story, target],
        connections: [{ id: story.id + "-out", fromNodeId: story.id, toNodeId: target.id }],
        viewport: { x: 14, y: 24, k: Math.min(0.92, width / 1130) },
    };
}
