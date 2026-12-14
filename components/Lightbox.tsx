"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useMotionValue, useTransform, animate } from "motion/react";
import type { FeedPost, Media } from "@/lib/types";
import { hashToDataURL } from "@/lib/image";
import Link from "next/link";
import { IconClose } from "./icons";

function useViewport() {
  const [vp, setVp] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const set = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);
  return vp;
}

/** Full-screen viewer. The opened photo morphs out of its card; swipe sideways to browse, pull down to close. */
export function Lightbox({ post, index, onClose, linkFor }: { post: Pick<FeedPost, "media">; index: number; onClose: (index: number) => void; linkFor?: (index: number) => string }) {
  const vp = useViewport();
  const scroller = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(index);
  const y = useMotionValue(0);
  const backdrop = useTransform(y, [0, 320], [1, 0]);
  const scale = useTransform(y, [0, 320], [1, 0.82]);

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = index * scroller.current.clientWidth;
  }, [index]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose(current);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [current, onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[60]">
      <motion.div className="absolute inset-0 bg-[#1f1b17]" style={{ opacity: backdrop }} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.32 } }} exit={{ opacity: 0, transition: { duration: 0.2 } }} />
      <motion.div
        className="absolute inset-0"
        style={{ y, scale }}
        drag="y"
        dragDirectionLock
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.05, bottom: 0.9 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 700) onClose(current);
          else animate(y, 0, { type: "spring", stiffness: 500, damping: 40 });
        }}
      >
        <div
          ref={scroller}
          className="no-scrollbar flex size-full snap-x snap-mandatory overflow-x-auto overscroll-contain"
          onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        >
          {post.media.map((m, i) => (
            <div key={m.id} className="flex h-full w-full shrink-0 snap-center items-center justify-center">
              <Slide m={m} vp={vp} shared={i === current} active={i === current} />
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button aria-label="Close" onClick={() => onClose(current)} className="pointer-events-auto flex size-12 items-center justify-center rounded-full border-2 border-mat bg-on-mat/50 text-mat">
          <IconClose className="size-5" />
        </button>
        {linkFor && (
          // From the gallery: jump to the moment this photo belongs to (caption, hearts, comments).
          <Link href={linkFor(current)} className="t-label pointer-events-auto flex h-12 items-center rounded-full border-2 border-mat bg-on-mat/50 px-4 text-mat">
            See the moment
          </Link>
        )}
      </motion.div>

      {/* Dots only while they fit; a whole gallery chapter can hold dozens of photos. */}
      {post.media.length > 1 && post.media.length <= 12 && (
        <motion.div className="pb-safe absolute inset-x-0 bottom-6 flex justify-center gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {post.media.map((m, i) => (
            <motion.span key={m.id} className="h-1.5 rounded-full bg-white" animate={{ width: i === current ? 18 : 6, opacity: i === current ? 1 : 0.4 }} />
          ))}
        </motion.div>
      )}
    </div>,
    document.body,
  );
}

function Slide({ m, vp, shared, active }: { m: Media; vp: { w: number; h: number }; shared: boolean; active: boolean }) {
  const ratio = m.width / m.height;
  const w = Math.min(vp.w, vp.h * ratio);
  const h = w / ratio;
  const [full, setFull] = useState(false);
  const placeholder = hashToDataURL(m.thumbhash);
  return (
    <motion.div
      layoutId={shared ? `m-${m.id}` : undefined}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden"
      style={{ width: w, height: h, borderRadius: 0, backgroundImage: placeholder ? `url(${placeholder})` : undefined, backgroundSize: "cover" }}
    >
      {m.kind === "video" ? (
        <video src={m.full} poster={m.thumb} controls playsInline autoPlay={active} className="size-full object-cover" />
      ) : (
        <>
          <img src={m.thumb} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
          <img src={m.full} alt="" draggable={false} onLoad={() => setFull(true)} className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${full ? "opacity-100" : "opacity-0"}`} />
        </>
      )}
    </motion.div>
  );
}
