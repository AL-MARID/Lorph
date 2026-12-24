import React, { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Play, X as XIcon, ExternalLink } from "lucide-react";
import { cn } from "../lib/utils";
import { useLanguage } from "../i18n/LanguageContext";

type AnimationStyle =
  | "from-bottom"
  | "from-center"
  | "from-top"
  | "from-left"
  | "from-right"
  | "fade"
  | "top-in-bottom-out"
  | "left-in-right-out";

interface HeroVideoProps {
  animationStyle?: AnimationStyle;
  videoSrc: string;
  thumbnailSrc: string;
  thumbnailAlt?: string;
  className?: string;
}

const animationVariants = {
  "from-bottom": {
    initial: { y: "100%", opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: "100%", opacity: 0 },
  },
  "from-center": {
    initial: { scale: 0.5, opacity: 0 },
    animate: { scale: 1, opacity: 1 },
    exit: { scale: 0.5, opacity: 0 },
  },
  "from-top": {
    initial: { y: "-100%", opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: "-100%", opacity: 0 },
  },
  "from-left": {
    initial: { x: "-100%", opacity: 0 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "-100%", opacity: 0 },
  },
  "from-right": {
    initial: { x: "100%", opacity: 0 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "100%", opacity: 0 },
  },
  fade: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  },
  "top-in-bottom-out": {
    initial: { y: "-100%", opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: "100%", opacity: 0 },
  },
  "left-in-right-out": {
    initial: { x: "-100%", opacity: 0 },
    animate: { x: 0, opacity: 1 },
    exit: { x: "100%", opacity: 0 },
  },
};

export function HeroVideoDialog({
  animationStyle = "from-center",
  videoSrc,
  thumbnailSrc,
  thumbnailAlt,
  className,
}: HeroVideoProps) {
  const { dir, t } = useLanguage();
  const resolvedAlt = thumbnailAlt || t.markdown.videoThumbnail;
  const [isVideoOpen, setIsVideoOpen] = useState(false);
  const [thumb, setThumb] = useState(thumbnailSrc);
  const selectedAnimation = animationVariants[animationStyle];

  // Extract clean videoId for resilient embedding
  let videoId = "";
  if (videoSrc.includes("youtube.com/watch")) {
    const match = videoSrc.match(/[?&]v=([^&]+)/);
    if (match) videoId = match[1];
  } else if (videoSrc.includes("youtu.be/")) {
    videoId = videoSrc.split("youtu.be/")[1]?.split(/[?#]/)[0] || "";
  } else if (videoSrc.includes("youtube.com/embed/")) {
    videoId = videoSrc.split("embed/")[1]?.split(/[?#]/)[0] || "";
  }

  // Standard resilient YouTube embed with playsinline for mobile browsers
  const embedUrl = videoId
    ? `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0&modestbranding=1`
    : videoSrc.includes("autoplay=1") ? videoSrc : `${videoSrc}?autoplay=1&playsinline=1`;

  const fallbackThumb = videoId ? `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` : "";

  return (
    <div className={cn("relative my-4 not-prose", className)}>
      <div
        className="relative cursor-pointer group rounded-2xl overflow-hidden border border-white/10 bg-black/60 shadow-xl"
        onClick={() => setIsVideoOpen(true)}
      >
        <img
          src={thumb}
          alt={resolvedAlt}
          onError={() => {
            if (fallbackThumb && thumb !== fallbackThumb) {
              setThumb(fallbackThumb);
            }
          }}
          className="w-full aspect-video object-cover transition-all duration-300 group-hover:brightness-[0.8] group-hover:scale-105 ease-out"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 flex items-center justify-center transition-all duration-200 ease-out">
          <div className="bg-black/40 flex items-center justify-center rounded-full backdrop-blur-md size-16 md:size-20 border border-white/20 shadow-2xl group-hover:scale-110 transition-transform">
            <Play
              className="size-7 md:size-8 text-white fill-white ms-1"
              style={{
                filter: "drop-shadow(0 4px 6px rgb(0 0 0 / 0.5))",
              }}
            />
          </div>
        </div>
        <div className="absolute bottom-0 inset-x-0 p-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between gap-2">
          <span className="text-xs text-white/95 font-medium line-clamp-1">{resolvedAlt}</span>
          <span className="text-[10px] text-red-400 bg-red-500/20 px-2 py-0.5 rounded-full font-mono shrink-0">
            YouTube
          </span>
        </div>
      </div>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isVideoOpen && (
            <motion.div
              dir={dir}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              onClick={() => setIsVideoOpen(false)}
              exit={{ opacity: 0 }}
              className="fixed inset-0 w-full h-[100dvh] z-[200] flex items-center justify-center bg-black/95 p-4 sm:p-8"
            >
              <motion.div
                {...selectedAnimation}
                transition={{ type: "spring", damping: 30, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-4xl mx-auto flex flex-col gap-2.5"
              >
                {/* Top Controls Bar */}
                <div className="flex items-center justify-between gap-2 px-1 w-full">
                  <span className="text-xs sm:text-sm text-white/80 font-medium truncate max-w-[200px] sm:max-w-md">
                    {resolvedAlt}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={videoSrc}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600/90 hover:bg-red-600 text-white text-xs font-medium transition-colors shadow-sm"
                      title={t.research.openInYoutube}
                    >
                      <ExternalLink size={13} />
                      <span>{t.research.watchOnYoutube}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setIsVideoOpen(false)}
                      className="text-white bg-white/10 hover:bg-white/20 active:bg-white/25 active:scale-95 border border-white/20 rounded-full p-1.5 touch-manipulation select-none cursor-pointer transition-all duration-150"
                      title={t.common.close}
                    >
                      <XIcon className="size-4" />
                    </button>
                  </div>
                </div>

                {/* Video Player Container */}
                <div className="w-full aspect-video border border-white/20 rounded-2xl overflow-hidden isolate relative shadow-2xl bg-black">
                  <iframe
                    src={embedUrl}
                    className="w-full h-full block border-0 rounded-2xl"
                    allowFullScreen
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                  ></iframe>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
