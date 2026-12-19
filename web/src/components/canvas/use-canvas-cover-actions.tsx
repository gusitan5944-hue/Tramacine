import { useRef, useState } from "react";
import { App, type MenuProps } from "antd";
import { ImagePlus, Images } from "lucide-react";
import { nanoid } from "nanoid";

import { canvasCoverCandidates, clearPreviousCoverNode } from "@/lib/canvas/project-cover";
import { loadRasterImage } from "@/lib/image-raster";
import { assertCurrentUserSession, captureUserSession, getActiveUserScope, type UserSessionSnapshot } from "@/lib/user-scope";
import { resourceStorageKey, uploadResourceFile } from "@/services/api/resources";
import type { CanvasLibrarySummary } from "@/services/api/user-data";
import { setImageBlob } from "@/services/image-storage";
import { flushCanvasStorePersistence, useCanvasStore, type CanvasProject } from "@/stores/canvas/use-canvas-store";
import { useUserStore } from "@/stores/use-user-store";

const formats = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

async function uploadCover(file: File, session: UserSessionSnapshot, signedIn: boolean) {
    if (!formats.includes(file.type)) throw new Error("请选择 JPG、PNG、WebP、GIF 或 AVIF 图片");
    const url = URL.createObjectURL(file);
    try {
        const image = await loadRasterImage(url, session.signal);
        assertCurrentUserSession(session);
        if (!signedIn) {
            const storageKey = "image:" + session.scope + ":" + nanoid();
            await setImageBlob(storageKey, file);
            return { storageKey };
        }
        const resource = await uploadResourceFile(file, "image", {
            width: image.naturalWidth,
            height: image.naturalHeight,
            expectedUserId: session.scope,
            signal: session.signal,
        });
        return { storageKey: resourceStorageKey(resource.id) };
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function useCanvasCoverActions() {
    const { message } = App.useApp();
    const [saving, setSaving] = useState(false);
    const picker = useRef<HTMLInputElement>(null);
    const target = useRef<{ id: string; session: UserSessionSnapshot } | null>(null);
    const scope = getActiveUserScope();

    async function save(id: string, choice: File | NonNullable<CanvasProject["cover"]>, session: UserSessionSnapshot) {
        if (saving || session.scope !== scope) return;
        const signedIn = Boolean(useUserStore.getState().user);
        setSaving(true);
        const stop = message.loading(choice instanceof File ? "正在上传封面…" : "正在保存封面…", 0);
        try {
            assertCurrentUserSession(session);
            const { loadCanvasProjectForEditing, saveRemoteUserDataNow } = await import("@/services/user-data-sync");
            assertCurrentUserSession(session);
            if (signedIn) await loadCanvasProjectForEditing(id);
            assertCurrentUserSession(session);
            if (!useCanvasStore.getState().openProject(id)) throw new Error("画布不存在或已被删除");
            const cover: CanvasProject["cover"] = choice instanceof File ? await uploadCover(choice, session, signedIn) : choice;
            assertCurrentUserSession(session);
            const store = useCanvasStore.getState();
            const current = store.openProject(id);
            if (!current) throw new Error("画布已被删除");
            if (cover.nodeId && !current.nodes.some((node) => node.id === cover.nodeId)) throw new Error("该素材已从画布中移除，请重新选择");
            store.updateProject(id, { cover });
            if (signedIn) await saveRemoteUserDataNow(id);
            else await flushCanvasStorePersistence();
            assertCurrentUserSession(session);
            clearPreviousCoverNode(session.scope, id);
            message.success(signedIn ? "画布封面已更新" : "本机画布封面已更新");
        } catch (error) {
            if (!session.signal.aborted) message.error(error instanceof Error ? error.message : "封面保存失败，请重试");
        } finally {
            stop();
            setSaving(false);
        }
    }

    function items(project: CanvasLibrarySummary, { showIcons = false } = {}): NonNullable<MenuProps["items"]> {
        const id = project.id;
        const nodes = canvasCoverCandidates(project.previewNodes);
        const actions: NonNullable<MenuProps["items"]> = [
            {
                key: "cover",
                icon: showIcons ? <ImagePlus className="size-3.5" /> : undefined,
                label: "设置封面",
                disabled: saving,
                onClick: () => {
                    const session = captureUserSession();
                    if (scope !== session.scope) return;
                    target.current = { id, session };
                    picker.current?.click();
                },
            },
        ];
        if (nodes.length)
            actions.push({
                key: "cover-node",
                icon: showIcons ? <Images className="size-3.5" /> : undefined,
                label: "从画布选封面",
                disabled: saving,
                children: nodes.map((node, index) => ({
                    key: "node-" + node.id,
                    label: index + 1 + " · " + (node.title || (node.type === "image" ? "图片" : "视频")),
                    onClick: () => void save(id, { nodeId: node.id }, captureUserSession()),
                })),
            });
        return actions;
    }
    const input = (
        <input
            ref={picker}
            type="file"
            hidden
            accept={formats.join(",")}
            aria-label="上传画布封面"
            onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                const selection = target.current;
                target.current = null;
                event.currentTarget.value = "";
                if (selection && file) void save(selection.id, file, selection.session);
            }}
        />
    );
    return { items, input };
}
