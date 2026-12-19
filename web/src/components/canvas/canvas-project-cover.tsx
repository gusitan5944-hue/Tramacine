import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Workflow, Play, Video } from "lucide-react";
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
import { useUserStore } from "@/stores/use-user-store";
import { canvasCoverCandidates, previousCoverNode } from "@/lib/canvas/project-cover";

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
        return <CanvasWorkspaceVideoThumbnail onFailure={fallback} cover={resolveBackendApiUrl(cover)} coverStorageKey={coverStorageKey} videoUrl={resolveBackendApiUrl(videoUrl)} videoStorageKey={videoStorageKey} />;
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

export function CanvasProjectCover({ project, sample, quiet = false, mosaic = false }: { project: CanvasLibrarySummary; sample?: { title: string; image: string }; quiet?: boolean; mosaic?: boolean }) {
    const target = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    const scope = getActiveUserScope();
    const signedIn = useUserStore((s) => Boolean(s.user));
    const local = useCanvasStore((s) => s.projects.find((p) => p.id === project.id));
    const assets = useAssetStore((s) => s.assets);
    const current = local && (!signedIn || (local.revision === project.revision && local.nodes.length === project.nodeCount)) ? local : null;
    const cover = current ? current.cover : project.cover;
    const selected = cover ? cover.nodeId : previousCoverNode(scope, project.id);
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

    // The page contains only references. Resolve visible cards, using the document
    // only for URL-only imports, missing assets, or a previously pinned node.
    const summary = useMemo(() => (active ? canvasCoverCandidates(current?.nodes ?? project.previewNodes, selected) : []), [active, current, project.previewNodes, selected]);
    const missing = useMemo(() => {
        const ids = new Set<string>();
        for (const node of summary) {
            const id = node.metadata?.assetId;
            if (id && !assets.some((asset) => asset.id === id)) ids.add(id);
        }
        return [...ids];
    }, [summary, assets]);
    const linked = useQuery({
        queryKey: ["canvas-cover-assets", scope, missing],
        enabled: active && signedIn && missing.length > 0,
        queryFn: async () => (await getRemoteAssetsByIds(missing)).assets,
        staleTime: 60_000,
        retry: false,
    });
    const needsDetail =
        project.needsPreviewDetail ||
        (selected && !summary.some((node) => node.id === selected)) ||
        (linked.isFetched && missing.some((id) => !linked.data?.some((asset) => asset.id === id))) ||
        (!summary.length && (!!sample || (!mosaic && !project.previewNodes.length)));
    const detail = useQuery({
        queryKey: ["canvas-cover", scope, project.id, project.revision, project.updatedAt, selected, sample?.title],
        enabled: active && signedIn && !current && Boolean(needsDetail),
        queryFn: async () => {
            const { project: full } = await getRemoteCanvasProject(project.id);
            const media = canvasCoverCandidates(full.nodes, selected);
            const layout = media.length ? [] : full.nodes.filter(({ metadata: m, title }) => m?.content?.trim() || m?.drawingDocument || m?.storyboard || title === sample?.title).slice(0, 8);
            return { media, layout };
        },
        staleTime: Infinity,
        retry: false,
    });
    const nodes = current?.nodes ?? detail.data?.layout ?? project.previewNodes;
    const candidates = !current && detail.data ? detail.data.media : summary;
    const content = useMemo(() => {
        if (!visible) return null;
        const available = linked.data ? [...assets, ...linked.data] : assets;
        const placeholder = <Workflow className="studio-blank size-6 opacity-30" />;
        const render = (node: CanvasNodeData, fallback: ReactNode) => coverSource(node, findCanvasNodeAsset(available, node, project.id), fallback);
        const tiles = candidates.slice(0, 3);
        let automatic: ReactNode;
        if (mosaic && tiles.length > 1 && tiles[0]?.id !== selected) {
            automatic = (
                <div className="canvas-project-mosaic size-full" data-count={tiles.length}>
                    {tiles.map((node) => (
                        <span key={node.id} className="canvas-project-mosaic-cell">
                            {render(node, node.type === CanvasNodeType.Video ? <Video className="size-5 opacity-40" /> : placeholder)}
                            {node.type === CanvasNodeType.Video && (
                                <span className="canvas-project-mosaic-play" aria-hidden>
                                    <Play />
                                </span>
                            )}
                        </span>
                    ))}
                </div>
            );
        } else if (candidates.length) {
            automatic = candidates.reduceRight<ReactNode>((fallback, node) => render(node, fallback), placeholder);
        } else if (sample && nodes.some((n) => n.title === sample.title)) {
            automatic = <img src={sample.image} alt="" className="size-full object-cover" />;
        } else if (!quiet) {
            const layout = nodes.filter(({ metadata: m }) => m?.content?.trim() || m?.drawingDocument || m?.storyboard).slice(0, 8);
            automatic = layout.length ? <ProjectPreview project={{ id: project.id, nodes: layout }} quiet /> : placeholder;
        }
        if (cover?.storageKey) return <CachedResourceImage storageKey={cover.storageKey} variant="thumbnail" alt="" className="size-full object-cover" loadingFallback={null} fallback={automatic ?? placeholder} />;
        return automatic;
    }, [visible, linked.data, assets, project.id, candidates, selected, mosaic, quiet, sample, nodes, cover]);
    return (
        <div ref={target} className="relative size-full min-h-0 min-w-0 overflow-hidden">
            <ProjectPreview project={{ id: project.id, nodes: [] }} quiet>
                {content ? <div className="absolute inset-0 grid grid-cols-1 grid-rows-1 place-items-center overflow-hidden">{content}</div> : null}
            </ProjectPreview>
        </div>
    );
}
