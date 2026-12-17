import { getPublicDiscoverCanvas, type DiscoverCanvasItem, type PublicDiscoverCanvasDetail } from "@/services/api/discover";
import { resolveBackendApiUrl } from "@/stores/use-config-store";

// The list exposes only a still. Reuse one preview response between the hover and the dialog.
export function discoverPreviewQuery(item: Pick<DiscoverCanvasItem, "id" | "updatedAt">, userId?: string) {
    return {
        queryKey: ["discover-preview", userId, item.id, item.updatedAt],
        queryFn: ({ signal }: { signal: AbortSignal }) => getPublicDiscoverCanvas(item.id, signal),
        staleTime: 60000,
        gcTime: 90000,
        retry: false,
    };
}
export function discoverMovie(detail?: PublicDiscoverCanvasDetail | null) {
    const nodes = detail?.project?.nodes;
    if (!nodes) return "";
    for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (n.type !== "video") continue;
        const src = n.metadata?.content || n.metadata?.previewContent;
        if (src?.startsWith("/api/public/discover/canvases/")) return resolveBackendApiUrl(src);
    }
    return "";
}
