import { useQueryClient } from "@tanstack/react-query";
import { discoverMovie, type discoverPreviewQuery } from "../discover/discover-video";
import { useEffect, useRef, useState } from "react";

let current: (() => void) | undefined;
export function HoverFilm({ src, preview }: { src?: string; preview?: ReturnType<typeof discoverPreviewQuery> }) {
    const client = useQueryClient();
    const previewRef = useRef(preview);
    previewRef.current = preview;
    const [movie, setMovie] = useState("");
    const ref = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const card = ref.current?.closest("article");
        if (!card) return;
        let timer: number | undefined;
        function stop() {
            window.clearTimeout(timer);
            setMovie("");
            if (current === stop) current = undefined;
        }
        function start() {
            if (matchMedia("(prefers-reduced-motion: reduce), (hover:none)").matches) return;
            current?.();
            current = stop;
            timer = window.setTimeout(
                async () => {
                    if (src) {
                        setMovie(src);
                        return;
                    }
                    if (!previewRef.current) return;
                    const detail = await client.fetchQuery(previewRef.current).catch(() => null);
                    if (current === stop) setMovie(discoverMovie(detail));
                },
                src ? 260 : 450,
            );
        }
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) stop();
        });
        observer.observe(card);
        card.addEventListener("pointerenter", start);
        card.addEventListener("pointerleave", stop);
        card.addEventListener("click", stop);
        document.addEventListener("visibilitychange", stop);
        return () => {
            observer.disconnect();
            stop();
            card.removeEventListener("pointerenter", start);
            card.removeEventListener("pointerleave", stop);
            card.removeEventListener("click", stop);
            document.removeEventListener("visibilitychange", stop);
        };
    }, [client, src, preview?.queryKey.join("|")]);
    return (
        <span className="studio-film" aria-hidden ref={ref}>
            {movie && <video muted autoPlay loop playsInline src={movie} onPlaying={(e) => (e.currentTarget.dataset.playing = "true")} onError={() => setMovie("")} />}
        </span>
    );
}
