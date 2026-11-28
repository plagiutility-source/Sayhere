/**
 * One dish photo, as the owner uploaded it.
 *
 * The bytes are stored by us (Stage 1 mock: IndexedDB, `lib/mock/menu-photos.ts`)
 * and shown from a data URL; an owner never hotlinks an outside image
 * (security 4C). `fit` says how the photo fills its box: `cover` for the square
 * menu thumbnail, `contain` for the full-screen viewer.
 *
 * Stage 4: the src becomes `R2_PUBLIC_DOMAIN + image.key` (a thumbnail or the
 * full-size file); the props and the crop stay the same.
 */

export function MenuPhoto({
  src,
  name,
  fit = "cover",
  className = "h-full w-full",
}: {
  src: string;
  name: string;
  /** `cover` fills the box (thumbnail); `contain` shows the whole photo. */
  fit?: "cover" | "contain";
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`Photo of ${name}`}
      loading="lazy"
      decoding="async"
      className={`block ${className} ${
        fit === "cover" ? "object-cover" : "object-contain"
      }`}
    />
  );
}
