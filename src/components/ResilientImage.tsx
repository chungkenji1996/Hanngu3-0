import { useState, type ReactNode } from "react";

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackIcon?: ReactNode;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
}

export default function ResilientImage({
  src,
  alt,
  className = "",
  fallbackTitle,
  fallbackIcon,
  loading,
  decoding,
}: ResilientImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`bg-gradient-to-br from-slate-100 via-stone-100 to-red-50 flex flex-col items-center justify-center gap-2 text-slate-600 p-4 ${className}`}
      >
        {fallbackIcon}
        {fallbackTitle && (
          <span className="text-xs font-semibold text-center text-slate-700">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding={decoding}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
