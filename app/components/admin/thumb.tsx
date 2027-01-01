import { ThingArt } from "~/components/art/things";
import { cx } from "~/components/ui";
import { type MediaRef, mediaUrl } from "~/core/media";

/** The product's own photo, or the category's drawing when there is none yet. */
export const Thumb = ({ image, art, className }: { image: MediaRef | null; art: string; className?: string }) => (
  <span className={cx("block shrink-0 overflow-hidden rounded-control border border-line bg-white", className)}>
    {image ? <img src={mediaUrl(image, 200)} alt="" loading="lazy" className="size-full object-cover" /> : <ThingArt kind={art} className="size-full" />}
  </span>
);
