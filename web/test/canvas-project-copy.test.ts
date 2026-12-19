import { afterEach, expect, test } from "bun:test";

import { duplicateCanvasProject } from "@/services/canvas-project-copy";
import { flushCanvasStorePersistence, useCanvasStore, type CanvasProject } from "@/stores/canvas/use-canvas-store";

const original = useCanvasStore.getState().projects;
afterEach(async () => {
    useCanvasStore.setState({ projects: original });
    await flushCanvasStorePersistence();
});

test("副本保留画布内容和所属项目，独立于源画布的编辑、任务和对话", async () => {
    const { importProject, openProject, renameProject } = useCanvasStore.getState();
    const id = importProject({
        title: "画布",
        projectId: "folder",
        cover: { nodeId: "a" },
        nodes: [
            { id: "a", type: "image", metadata: { taskId: "done", status: "success", storageKey: "resource:image" } },
            { id: "b", type: "video", metadata: { taskId: "active", status: "loading" } },
        ] as CanvasProject["nodes"],
        connections: [{ id: "edge", fromNodeId: "a", toNodeId: "b" }] as CanvasProject["connections"],
        chatSessions: [{ id: "chat", messages: [] }] as CanvasProject["chatSessions"],
        activeChatId: "chat",
        timeline: { version: 2, tracks: [], clips: [], durationMs: 0 },
    });
    const source = openProject(id)!;
    const copyId = await duplicateCanvasProject(id, "画布 · 副本");
    const copy = openProject(copyId)!;
    expect(copyId).not.toBe(id);
    expect(copy).toMatchObject({ title: "画布 · 副本", projectId: "folder", cover: { nodeId: "a" }, activeChatId: null, chatSessions: [] });
    expect(copy.connections).toEqual(source.connections);
    expect(copy.timeline).toEqual({ version: 2, tracks: [], clips: [], durationMs: 0 });
    expect(copy.timeline).not.toBe(source.timeline);
    expect(copy.nodes[0]?.metadata).toMatchObject({ status: "success", storageKey: "resource:image" });
    expect(copy.nodes[0]?.metadata?.taskId).toBeUndefined();
    expect(copy.nodes[1]?.metadata?.taskId).toBeUndefined();
    expect(copy.nodes[1]?.metadata?.status).toBe("idle");
    expect(source.nodes[1]?.metadata?.taskId).toBe("active");
    expect(source.activeChatId).toBe("chat");
    renameProject(copyId, "改名");
    expect(openProject(id)?.title).toBe("画布");
});

test("找不到原画布时不产生空白副本", async () => {
    const before = useCanvasStore.getState().projects;
    await expect(duplicateCanvasProject("missing", "副本")).rejects.toThrow("画布不存在");
    expect(useCanvasStore.getState().projects).toBe(before);
});
