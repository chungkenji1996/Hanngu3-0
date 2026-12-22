import trackSounds52Img from "../assets/images/track_sounds_52_1797953883968.jpg";
import trackJourney500Img from "../assets/images/track_journey_500_1797953883537.jpg";
import trackRadicals214Img from "../assets/images/track_radicals_214_1797953885804.jpg";
import trackIdioms200Img from "../assets/images/track_idioms_200_1797953887284.jpg";
import trackWordFamiliesImg from "../assets/images/track_word_families_1797953885838.jpg";
import type { RoadmapTrackId } from "../data/roadmapDecks";
import ResilientImage from "./ResilientImage";

export const TRACK_COVER_IMAGES: Partial<Record<RoadmapTrackId, string>> = {
  sounds52: trackSounds52Img,
  journey500: trackJourney500Img,
  radicals214: trackRadicals214Img,
  idioms200: trackIdioms200Img,
  wordFamilies: trackWordFamiliesImg,
};

/**
 * Hand-drawn crayon stationery illustration for the 6th track ("100 cặp nhầm lẫn HSK")
 * crafted to match the exact warm cream paper, scalloped border, tilted sticky note,
 * polka-dot washi tape, and pastel doodles of the other 5 illustrated flashcards.
 */
export function ConfusingPairsStationerySvg({ className = "w-full h-full" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 240"
      className={className}
      role="img"
      aria-label="Minh họa 100 cặp nhầm lẫn HSK: 二 và 两"
    >
      {/* Warm cream paper backdrop */}
      <rect width="240" height="240" rx="20" fill="#FFFDF8" />

      {/* Subtle paper grain speckles */}
      <g opacity="0.16" fill="#C4B5FD">
        <circle cx="32" cy="48" r="1.2" />
        <circle cx="204" cy="42" r="1.1" />
        <circle cx="44" cy="198" r="1.3" />
        <circle cx="198" cy="204" r="1.2" />
        <circle cx="122" cy="222" r="1" />
        <circle cx="24" cy="126" r="1" />
        <circle cx="216" cy="122" r="1.1" />
      </g>

      {/* Hand-drawn scalloped soft-violet crayon border */}
      <path
        d="M22,26 Q32,12 44,20 Q56,10 68,20 Q80,10 92,20 Q104,10 116,20 Q128,10 140,20 Q152,10 164,20 Q176,10 188,20 Q200,10 212,20 Q226,14 220,30
           Q230,42 220,54 Q230,66 220,78 Q230,90 220,102 Q230,114 220,126 Q230,138 220,150 Q230,162 220,174 Q230,186 220,198 Q228,214 214,218
           Q202,228 190,218 Q178,228 166,218 Q154,228 142,218 Q130,228 118,218 Q106,228 94,218 Q82,228 70,218 Q58,228 46,218 Q34,228 24,216
           Q12,206 20,192 Q10,180 20,168 Q10,156 20,144 Q10,132 20,120 Q10,108 20,96 Q10,84 20,72 Q10,60 20,48 Q12,34 22,26 Z"
        fill="none"
        stroke="#8B79D9"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Tilted pastel lavender sticky note with soft shadow */}
      <g transform="rotate(-3 120 124)">
        <rect x="44" y="64" width="156" height="122" rx="6" fill="#DDD6FE" opacity="0.45" transform="translate(3 4)" />
        <rect x="44" y="64" width="156" height="122" rx="6" fill="#EFEAFF" stroke="#B7A8F2" strokeWidth="2" />

        {/* Peach polka-dot washi tape */}
        <g transform="translate(92 48) rotate(2)">
          <path
            d="M0,2 L4,0 L8,3 L14,0 L20,2 L26,0 L32,2 L38,0 L44,2 L50,0 L56,3 L60,1 L58,22 L54,20 L48,23 L42,20 L36,22 L30,20 L24,23 L18,20 L12,22 L6,20 L1,22 Z"
            fill="#FDB59B"
            opacity="0.92"
          />
          <circle cx="10" cy="8" r="2.2" fill="#FFFDF8" opacity="0.85" />
          <circle cx="24" cy="6" r="2.2" fill="#FFFDF8" opacity="0.85" />
          <circle cx="38" cy="9" r="2.2" fill="#FFFDF8" opacity="0.85" />
          <circle cx="50" cy="7" r="2.2" fill="#FFFDF8" opacity="0.85" />
          <circle cx="17" cy="15" r="2.2" fill="#FFFDF8" opacity="0.85" />
          <circle cx="32" cy="16" r="2.2" fill="#FFFDF8" opacity="0.85" />
          <circle cx="46" cy="15" r="2.2" fill="#FFFDF8" opacity="0.85" />
        </g>

        {/* Bold hand-drawn 二 vs 两 */}
        <text
          x="77"
          y="138"
          textAnchor="middle"
          fill="#1F2429"
          fontSize="46"
          fontWeight="900"
          fontFamily="'Noto Serif SC', 'Noto Sans SC', serif"
        >
          二
        </text>

        {/* Hand-drawn diagonal coral slash */}
        <path
          d="M126 94 L109 152"
          stroke="#EC6B5E"
          strokeWidth="5"
          strokeLinecap="round"
        />

        <text
          x="160"
          y="138"
          textAnchor="middle"
          fill="#1F2429"
          fontSize="46"
          fontWeight="900"
          fontFamily="'Noto Serif SC', 'Noto Sans SC', serif"
        >
          两
        </text>

        {/* Playful pastel underline */}
        <path
          d="M64 156 Q80 162 96 156 T128 156 T160 156 T178 156"
          fill="none"
          stroke="#7C3AED"
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity="0.55"
        />
        <text
          x="122"
          y="174"
          textAnchor="middle"
          fill="#6D28D9"
          fontSize="13.5"
          fontWeight="800"
          fontFamily="'Plus Jakarta Sans', sans-serif"
        >
          èr · liǎng
        </text>
      </g>

      {/* Top-left cute teal magnifying glass doodle */}
      <g transform="translate(36 32) rotate(-14)">
        <circle cx="15" cy="15" r="12" fill="#E0F7F4" stroke="#2CA58D" strokeWidth="3.2" />
        <path d="M10 11 Q13 8 18 9" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12" cy="15" r="1.4" fill="#1F2429" />
        <circle cx="18" cy="15" r="1.4" fill="#1F2429" />
        <path d="M13 18.5 Q15 20.5 17 18.5" fill="none" stroke="#1F2429" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="24" y1="24" x2="34" y2="34" stroke="#D97742" strokeWidth="4.5" strokeLinecap="round" />
      </g>

      {/* Top-right cheerful mint checkmark badge */}
      <g transform="translate(178 32)">
        <circle cx="15" cy="15" r="13" fill="#BBF7D0" stroke="#16A34A" strokeWidth="2.4" strokeDasharray="4 2" />
        <path d="M9 15.5 L13.5 20 L21.5 10.5" fill="none" stroke="#15803D" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Bottom-left cute smiling yellow star */}
      <g transform="translate(34 176) rotate(-8)">
        <path
          d="M18,2 L22.5,12 L33.5,13 L25.2,20.5 L27.6,31.2 L18,25.6 L8.4,31.2 L10.8,20.5 L2.5,13 L13.5,12 Z"
          fill="#FDE047"
          stroke="#CA8A04"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <circle cx="14.5" cy="16.5" r="1.3" fill="#422006" />
        <circle cx="21.5" cy="16.5" r="1.3" fill="#422006" />
        <path d="M15.8 20 Q18 22 20.2 20" fill="none" stroke="#422006" strokeWidth="1.3" strokeLinecap="round" />
      </g>

      {/* Bottom-right cute coral heart & sparkle */}
      <g transform="translate(176 179) rotate(10)">
        <path
          d="M18,28 C18,28 5,19 5,11 C5,6 9,3 13,3 C15.8,3 17.5,4.8 18,6.5 C18.5,4.8 20.2,3 23,3 C27,3 31,6 31,11 C31,19 18,28 18,28 Z"
          fill="#FBCFE8"
          stroke="#DB2777"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </g>

      {/* Tiny sparkle accents */}
      <path d="M196 92 L198 86 L200 92 L206 94 L200 96 L198 102 L196 96 L190 94 Z" fill="#FDBA74" />
      <path d="M38 118 L39.5 113.5 L41 118 L45.5 119.5 L41 121 L39.5 125.5 L38 121 L33.5 119.5 Z" fill="#93C5FD" />
      <circle cx="188" cy="156" r="3" fill="#A7F3D0" stroke="#059669" strokeWidth="1.3" />
      <circle cx="46" cy="156" r="2.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.2" />
    </svg>
  );
}

interface TrackStationeryThumbProps {
  trackId: RoadmapTrackId;
  alt: string;
  sizeClass?: string;
}

export function TrackStationeryThumb({
  trackId,
  alt,
  sizeClass = "w-[86px] h-[86px] sm:w-[98px] sm:h-[98px]",
}: TrackStationeryThumbProps) {
  const imageSrc = TRACK_COVER_IMAGES[trackId];

  return (
    <div
      className={`${sizeClass} rounded-2xl overflow-hidden bg-[#FFFDF8] border border-[#EAE2D3] dark:border-[#344A40] shadow-[0_6px_16px_-8px_rgba(20,83,45,0.22)] shrink-0 transition-transform duration-200 group-hover:-rotate-2 group-hover:scale-[1.04]`}
    >
      {imageSrc ? (
        <ResilientImage
          src={imageSrc}
          alt={alt}
          className="w-full h-full object-cover"
          fallbackTitle={alt}
        />
      ) : (
        <ConfusingPairsStationerySvg className="w-full h-full object-cover" />
      )}
    </div>
  );
}

type WashiColor = "pink" | "peach" | "mint" | "yellow" | "violet" | "blue";

const WASHI_CLASS: Record<WashiColor, string> = {
  pink: "stationery-washi-pink",
  peach: "stationery-washi-peach",
  mint: "stationery-washi-mint",
  yellow: "stationery-washi-yellow",
  violet: "stationery-washi-violet",
  blue: "stationery-washi-blue",
};

export function PolkaWashiTape({
  color = "pink",
  className = "",
}: {
  color?: WashiColor;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none block rounded-[3px] shadow-[0_1px_2px_rgba(15,23,42,0.08)] ${WASHI_CLASS[color]} ${className}`}
    />
  );
}

export function StationeryDoodleCorners({
  accent = "#F59E0B",
  secondary = "#60A5FA",
}: {
  accent?: string;
  secondary?: string;
}) {
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        className="pointer-events-none absolute top-2.5 right-3 w-5 h-5 opacity-80"
      >
        <path
          d="M14 2 L16.2 9.8 L24 12 L16.2 14.2 L14 22 L11.8 14.2 L4 12 L11.8 9.8 Z"
          fill={accent}
        />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        className="pointer-events-none absolute bottom-2.5 left-3 w-5 h-5 opacity-75"
      >
        <path
          d="M14 23 C14 23 5 16.5 5 10.5 C5 7 7.8 4.8 10.6 4.8 C12.4 4.8 13.5 5.9 14 7.1 C14.5 5.9 15.6 4.8 17.4 4.8 C20.2 4.8 23 7 23 10.5 C23 16.5 14 23 14 23 Z"
          fill="none"
          stroke={secondary}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
}
