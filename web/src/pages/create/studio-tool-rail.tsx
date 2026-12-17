import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// Only fade the portion that can still be scrolled. Account for fractional scroll offsets at non-100% zoom.
export function toolRailEdges(scrollLeft: number, scrollWidth: number, clientWidth: number) {
    const max = Math.max(0, scrollWidth - clientWidth);
    const left = Math.max(0, Math.min(max, scrollLeft));
    const fade = (distance: number) => (distance <= 1 ? 0 : Math.min(distance, 88, clientWidth * 0.12));
    return { left: fade(left), right: fade(max - left) };
}

export function StudioToolRail({ children }: { children: ReactNode }) {
    const track = useRef<HTMLDivElement>(null);
    const drag = useRef<{ id: number; x: number; start: number; moved: boolean } | null>(null);
    const [edges, setEdges] = useState({ left: false, right: false });

    useLayoutEffect(() => {
        const el = track.current!;
        function measure() {
            if (!el.clientWidth) return;
            const { left, right } = toolRailEdges(el.scrollLeft, el.scrollWidth, el.clientWidth);
            el.style.setProperty("--fade-left", left + "px");
            el.style.setProperty("--fade-right", right + "px");
            setEdges((prev) => (prev.left === !!left && prev.right === !!right ? prev : { left: !!left, right: !!right }));
        }
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        el.addEventListener("scroll", measure, { passive: true });
        return () => {
            observer.disconnect();
            el.removeEventListener("scroll", measure);
        };
    }, []);

    function slide(direction: number) {
        const el = track.current;
        if (el) el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    return (
        <div className="studio-tool-rail">
            <div
                className="studio-tools"
                ref={track}
                onFocus={(e) => {
                    if (e.target.matches(":focus-visible")) e.target.scrollIntoView({ block: "nearest", inline: "nearest" });
                }}
                onPointerDown={(e) => {
                    drag.current = e.pointerType === "mouse" && e.button === 0 ? { id: e.pointerId, x: e.clientX, start: e.currentTarget.scrollLeft, moved: false } : null;
                }}
                onPointerMove={(e) => {
                    const state = drag.current;
                    if (!state || state.id !== e.pointerId || !(e.buttons & 1)) return;
                    const dx = e.clientX - state.x;
                    if (!state.moved) {
                        if (Math.abs(dx) < 5) return;
                        state.moved = true;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        e.currentTarget.dataset.dragging = "true";
                    }
                    e.currentTarget.scrollLeft = state.start - dx;
                }}
                onLostPointerCapture={(e) => {
                    delete e.currentTarget.dataset.dragging;
                }}
                onPointerCancel={() => {
                    drag.current = null;
                }}
                onClickCapture={(e) => {
                    if (drag.current?.moved && e.detail > 0) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                    drag.current = null;
                }}
            >
                {children}
            </div>
            <button type="button" className="studio-tools-scroll is-left" disabled={!edges.left} aria-label="返回常用工具" onClick={() => slide(-1)}>
                <ChevronLeft />
            </button>
            <button type="button" className="studio-tools-scroll is-right" disabled={!edges.right} aria-label="查看更多工具" onClick={() => slide(1)}>
                <ChevronRight />
            </button>
        </div>
    );
}
