import { FeedImage } from "./feed-image";

export type FeedPhoto = { url: string; width?: number; height?: number };

/** Taller than 4:5 or wider than 1.91:1 gets cropped (the same limits Instagram uses). */
const MIN_RATIO = 4 / 5;
const MAX_RATIO = 1.91;

/**
 * 1 photo: shown in its own shape (within the limits above), always the card's full width; on laptops
 * at most 420 px tall, and 4:3 when posts sit two per row (≥1280 px) so cards side by side match. 2 photos: side by side, 4:5 each.
 * Photos are resized to the screen by the image optimizer (FeedImage); `sizes` follows the feed
 * column: full width on phones, ~610 px on laptops, ~420 px when posts sit two per row (≥1280 px).
 * They load lazily unless `eager` (the first post on screen).
 */
const ONE = "(min-width: 1280px) 440px, (min-width: 1024px) 640px, (min-width: 640px) 540px, 100vw";
const HALF = "(min-width: 1280px) 220px, (min-width: 1024px) 320px, (min-width: 640px) 270px, 50vw";

export function FeedPhotos({ photos, authorName, eager = false }: { photos: FeedPhoto[]; authorName: string; eager?: boolean }) {
  const count = photos.length;
  if (count === 0) return null;

  if (count === 1) {
    const [photo] = photos;
    const ratio = photo.width && photo.height ? Math.min(Math.max(photo.width / photo.height, MIN_RATIO), MAX_RATIO) : MIN_RATIO;
    return (
      <div className="relative w-full overflow-hidden rounded-[var(--radius-card)] bg-ice-100 lg:max-h-[420px] xl:aspect-[4/3]! xl:max-h-none" style={{ aspectRatio: ratio }}>
        <FeedImage src={photo.url} alt={`Photo posted by ${authorName}`} sizes={ONE} eager={eager} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-[var(--radius-card)]">
      {photos.slice(0, 2).map((photo, i) => (
        <div key={photo.url} className="relative aspect-[4/5] bg-ice-100 xl:aspect-[2/3]">
          <FeedImage src={photo.url} alt={`Photo ${i + 1} of 2 posted by ${authorName}`} sizes={HALF} eager={eager} />
        </div>
      ))}
    </div>
  );
}
