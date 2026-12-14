"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { hashToDataURL } from "@/lib/image";
import type { Media } from "@/lib/types";

/** Thumbnail over its blurred thumbhash; fades in once decoded. */
export function MediaImage({ m, layoutId, className = "", src, priority }: { m: Media; layoutId?: string; className?: string; src?: string; priority?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const placeholder = hashToDataURL(m.thumbhash);
  return (
    <motion.div layoutId={layoutId} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className={`relative overflow-hidden bg-sky-soft ${className}`} style={placeholder ? { backgroundImage: `url(${placeholder})`, backgroundSize: "cover" } : undefined}>
      <img
        ref={(el) => {
          // A cached image can finish before hydration, so onLoad never fires.
          if (el?.complete && el.naturalWidth) setLoaded(true);
        }}
        src={src ?? m.thumb}
        alt=""
        draggable={false}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        className={`size-full object-cover transition-opacity duration-[320ms] ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </motion.div>
  );
}
