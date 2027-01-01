import type { MediaRef } from "~/core/media";
import { mediaSrcSet, mediaUrl } from "~/core/media";
import { ThingArt } from "~/components/art/things";

interface PictureProps {
  image: MediaRef;
  alt: string;
  /** How wide the picture is on screen, in the usual `sizes` syntax. Phones then download the small file. */
  sizes: string;
  className?: string;
  /** Set for the first large picture on a page. Everything else loads when it comes near the screen. */
  priority?: boolean;
}

export const Picture = ({ image, alt, sizes, className, priority = false }: PictureProps) => (
  <img
    src={mediaUrl(image, 800)} srcSet={mediaSrcSet(image)} sizes={sizes} width={image.w} height={image.h} alt={image.alt || alt} className={className}
    loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async"
  />
);

/** The product's photo, or a drawing of its kind while there is no photo. */
export const ProductPicture = ({ image, art, alt, sizes, className, priority }: Omit<PictureProps, "image"> & { image: MediaRef | null; art: string }) =>
  image ? <Picture {...{ image, alt, sizes, priority }} className={`size-full object-cover ${className ?? ""}`} /> : <ThingArt kind={art} className={`size-full ${className ?? ""}`} />;
