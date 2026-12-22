import { useState } from "react";
import { getCategoryLabel } from "../../config/categories";

// Deterministic geometric artwork thumbnail derived from course title (no external URLs).
const PALETTES = [
  { bg: "#f3effe", accent: "#6d28d9", muted: "#ddd6fe" },
  { bg: "#eef2ff", accent: "#4338ca", muted: "#c7d2fe" },
  { bg: "#ecfdf5", accent: "#047857", muted: "#a7f3d0" },
  { bg: "#eff6ff", accent: "#1d4ed8", muted: "#bfdbfe" },
  { bg: "#fdf4ff", accent: "#86198f", muted: "#f5d0fe" },
  { bg: "#fff7ed", accent: "#c2410c", muted: "#fed7aa" },
];

const getHash = (text = "") => {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) % 100000;
  }
  return hash;
};

const getInitials = (title = "Course") => {
  const cleaned = String(title || "Course")
    .replace(/^\s*\[[^\]]*\]\s*/, "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim();
  return (
    cleaned
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join("") || "LM"
  );
};

const CourseArtwork = ({
  title = "Course",
  thumbnailUrl = "",
  category = "",
  className = "h-40",
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hash = getHash(title);
  const palette = PALETTES[hash % PALETTES.length];
  const initials = getInitials(title);
  const badgeText = category ? getCategoryLabel(category) : "Course";

  if (thumbnailUrl && !imgFailed) {
    return (
      <div className={`relative w-full overflow-hidden bg-[#f3effe] ${className}`}>
        <img
          src={thumbnailUrl}
          alt={title}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
        {category && (
          <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#1b1433] shadow-sm">
            {badgeText}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full items-center justify-between overflow-hidden px-6 ${className}`}
      style={{ backgroundColor: palette.bg }}
      aria-hidden="true"
    >
      <svg
        className="pointer-events-none absolute -right-6 -top-8 h-44 w-44 opacity-60"
        viewBox="0 0 180 180"
        fill="none"
      >
        <circle cx="90" cy="90" r="68" fill={palette.muted} />
        <rect
          x="32"
          y="32"
          width="72"
          height="72"
          rx="18"
          stroke={palette.accent}
          strokeWidth="2"
          opacity="0.35"
        />
      </svg>

      <div
        className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-base font-semibold shadow-sm"
        style={{ color: palette.accent }}
      >
        {initials}
      </div>

      <span
        className="relative z-10 max-w-[65%] truncate rounded-full bg-white/90 px-3 py-1 text-xs font-semibold"
        style={{ color: palette.accent }}
      >
        {badgeText}
      </span>
    </div>
  );
};

export default CourseArtwork;
