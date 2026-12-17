import { catalogIdOf } from "@/lib/inspirations/catalog";
import type { DiscoverCanvasItem } from "@/services/api/discover";
import { studioWorks, type StudioWork } from "./studio-works";

export function featuredSample(work: StudioWork) {
    return { key: catalogIdOf(work), title: work.title, image: work.image, description: work.description, updated: work.publishedAt ?? work.addedAt, work, project: undefined };
}

export function featuredProject(project: DiscoverCanvasItem) {
    return { key: "published:" + project.id, title: project.title, image: project.coverUrl, description: project.description, updated: project.updatedAt, project, work: undefined };
}
export type FeaturedEntry = ReturnType<typeof featuredSample> | ReturnType<typeof featuredProject>;
export const sampleEntries = studioWorks.map(featuredSample);

export function featuredLink(key: string) {
    return "?" + new URLSearchParams({ studio: "featured", work: key }).toString();
}

// Keep the current work in the strip, including direct links outside the first page.
export function recommendationList(entries: FeaturedEntry[], selected: FeaturedEntry) {
    const byId = new Map(entries.map((entry) => [entry.key, entry]));
    if (!byId.has(selected.key)) byId.set(selected.key, selected);
    if (byId.size < 8) {
        for (const entry of sampleEntries) {
            if (!byId.has(entry.key)) byId.set(entry.key, entry);
            if (byId.size === 8) break;
        }
    }
    return [...byId.values()];
}
