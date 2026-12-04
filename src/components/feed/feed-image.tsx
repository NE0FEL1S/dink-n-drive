"use client";

import { useState } from "react";
import Image from "next/image";

/**
 * A feed photo through Vercel's image optimizer: phones get a WebP at their screen's width
 * (about 60–150 KB) instead of the uploaded JPEG (up to 600 KB). If the optimizer can't serve it
 * (Hobby plan's monthly transformations used up → 402), the original file loads instead.
 */
export function FeedImage({ src, alt, sizes, eager }: { src: string; alt: string; sizes: string; eager: boolean }) {
  const [original, setOriginal] = useState(false);
  return (
    <Image
      key={original ? "original" : "optimized"}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized={original}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      onError={() => setOriginal(true)}
      className="object-cover"
    />
  );
}
