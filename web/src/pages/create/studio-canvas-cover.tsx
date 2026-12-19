import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Workflow } from "lucide-react";
import { CachedResourceImage } from "@/components/cached-resource-image";
import { ProjectPreview } from "@/components/canvas/canvas-project-card";
import { CanvasWorkspaceVideoThumbnail } from "@/components/canvas/canvas-workspace-video-thumbnail";
import { canvasNodeVideoPreviewReference, canvasVideoAssetPreviewUrl } from "@/lib/canvas/canvas-media-preview";
import { findCanvasNodeAsset } from "@/lib/canvas/canvas-node-asset";
import { getActiveUserScope } from "@/lib/user-scope";
import { getRemoteAssetsByIds, getRemoteCanvasProject, type CanvasLibrarySummary } from "@/services/api/user-data";
import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useAssetStore, type Asset } from "@/stores/use-asset-store";
import { resolveBackendApiUrl } from "@/stores/use-config-store";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";
import { studioWorks } from "./studio-works";

// 手动封面优先，其次是关联素材。同类优先用图片，再按画布顺序从后往前选。
function studioCoverData(nodes: CanvasNodeData[], coverId: string | null, title: string) {
    const media = nodes.filter(({ type, metadata: m }) => (type === CanvasNodeType.Image || type === CanvasNodeType.Video) && !m?.fileUpload && (m?.assetId || m?.storageKey || m?.content || m?.previewContent || m?.videoPreview));
    const priority = (node: CanvasNodeData) => (node.id === coverId ? 4 : 0) + (node.metadata?.assetId ? 2 : 0) + (node.type === CanvasNodeType.Image ? 1 : 0);
    const candidates = media
        .reverse()
        .sort((a, b) => priority(b) - priority(a))
        .slice(0, 4);
    const sample = !media.length && studioWorks.find((work) => title === work.title + " · 副本" && nodes.some((n) => n.title === work.title));
    const layout = media.length ? [] : nodes.filter(({ metadata: m }) => m?.content?.trim() || m?.storageKey || m?.drawingDocument || m?.storyboard).slice(0, 8);
    return { candidates, sample, layout };
}

function coverSource(node: CanvasNodeData, asset: Asset | undefined, fallback: ReactNode): ReactNode {
    const m = node.metadata;
    if (node.type === CanvasNodeType.Video) {
        const video = asset?.kind === "video" ? asset : undefined;
        const videoUrl = video?.data.url || m?.content || "";
        const videoStorageKey = video?.data.storageKey || m?.storageKey;
        const poster = canvasNodeVideoPreviewReference(node);
        const cover = video?.coverUrl && video.coverUrl !== videoUrl ? video.coverUrl : poster?.src || canvasVideoAssetPreviewUrl(videoUrl);
        if (!videoUrl && !videoStorageKey && !cover && !poster?.storageKey) return fallback;
        const coverStorageKey = cover && cover !== poster?.src ? undefined : poster?.storageKey;
        return <CanvasWorkspaceVideoThumbnail cover={resolveBackendApiUrl(cover)} coverStorageKey={coverStorageKey} videoUrl={resolveBackendApiUrl(videoUrl)} videoStorageKey={videoStorageKey} />;
    }
    const image = asset?.kind === "image" ? asset : undefined;
    const original = image?.data.dataUrl || m?.content;
    const src = image?.coverUrl && image.coverUrl !== original ? image.coverUrl : m?.previewContent || original;
    const storageKey = image?.data.storageKey || m?.storageKey;
    if (!src && !storageKey) return fallback;
    const props = { alt: "", className: "size-full min-h-0 object-cover", loading: "lazy", decoding: "async", loadingFallback: null } as const;
    if (!storageKey && original && original !== src) fallback = <CachedResourceImage {...props} src={resolveBackendApiUrl(original)} fallback={fallback} />;
    return <CachedResourceImage {...props} storageKey={storageKey} src={resolveBackendApiUrl(src || "")} variant="thumbnail" fallback={fallback} />;
}

export function StudioCanvasCover({ project, coverId, signedIn }: { project: CanvasLibrarySummary; coverId: string | null; signedIn: boolean }) {
    const target = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    const scope = getActiveUserScope();
    const local = useCanvasStore((s) => s.projects.find((p) => p.id === project.id));
    const assets = useAssetStore((s) => s.assets);
    const current = local && (!signedIn || (local.revision === project.revision && local.nodes.length === project.nodeCount)) ? local : null;
    const active = visible && project.nodeCount > 0;
    useEffect(() => {
        if (!target.current || typeof IntersectionObserver === "undefined") {
            setVisible(true);
            return;
        }
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setVisible(true);
            observer.disconnect();
        });
        observer.observe(target.current);
        return () => observer.disconnect();
    }, []);

    // 分页摘要只保留前四个媒体节点的存储键。缓存缺失时按需读取，不打开或写回画布。
    const detail = useQuery({
        queryKey: ["studio-cover", scope, project.id, project.revision, project.updatedAt, coverId],
        enabled: active && signedIn && !current,
        queryFn: async () => studioCoverData((await getRemoteCanvasProject(project.id)).project.nodes, coverId, project.title),
        staleTime: Infinity,
        retry: false,
    });
    const { candidates, sample, layout } = useMemo(() => {
        if (!current && detail.data) return detail.data;
        return studioCoverData(active ? (current?.nodes ?? project.previewNodes) : [], coverId, project.title);
    }, [active, current, detail.data, project.previewNodes, project.title, coverId]);
    const missing = useMemo(() => {
        const ids = new Set<string>();
        for (const node of candidates) {
            const id = node.metadata?.assetId;
            if (id && !assets.some((asset) => asset.id === id)) ids.add(id);
        }
        return [...ids];
    }, [candidates, assets]);
    const linked = useQuery({
        queryKey: ["studio-cover-assets", scope, missing],
        enabled: active && signedIn && missing.length > 0,
        queryFn: async () => (await getRemoteAssetsByIds(missing)).assets,
        staleTime: 60_000,
        retry: false,
    });
    const content = useMemo(() => {
        if (!active) return null;
        if (sample) return <img src={sample.image} alt="" className="size-full object-cover" />;
        if (layout.length) return <ProjectPreview project={{ id: project.id, nodes: layout }} quiet />;
        if (!candidates.length) return null;
        const available = linked.data ? [...assets, ...linked.data] : assets;
        // 备用封面只在上一张读取失败时挂载。
        return candidates.reduceRight<ReactNode>((fallback, node) => coverSource(node, findCanvasNodeAsset(available, node, project.id), fallback), <Workflow className="studio-blank" />);
    }, [active, sample, layout, project.id, candidates, assets, linked.data]);
    return (
        <div ref={target} className="relative grid min-h-0 min-w-0 place-items-center overflow-hidden">
            {content ? <div className="absolute inset-0 grid grid-cols-1 grid-rows-1 place-items-center overflow-hidden">{content}</div> : <Workflow className="studio-blank" />}
        </div>
    );
}
