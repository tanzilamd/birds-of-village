import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cx } from "~/components/ui";
import { type MediaRef, mediaUrl } from "~/core/media";

const WIDTHS = [400, 800, 1600];

const toBlob = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));

/**
 * Makes small, medium and large copies in the browser before anything is sent. Phone photos of 5 MB
 * become about 300 KB, and drawing them again drops hidden details such as where they were taken.
 */
async function prepare(file: File): Promise<Blob[]> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const longest = Math.max(bitmap.width, bitmap.height);
  const widths = WIDTHS.map((width) => Math.min(width, bitmap.width)).map((width) => (longest * (width / bitmap.width) > 2400 ? Math.round((2400 / longest) * bitmap.width) : width));
  const out: Blob[] = [];
  let type = "image/webp";
  for (const width of new Set(widths)) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
    const brush = canvas.getContext("2d");
    if (!brush) throw new Error("no canvas");
    brush.imageSmoothingQuality = "high";
    if (type === "image/jpeg") {
      brush.fillStyle = "#fff";
      brush.fillRect(0, 0, canvas.width, canvas.height);
    }
    brush.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let blob = await toBlob(canvas, type);
    // Some older iPhones cannot write WebP and hand back PNG. JPEG is much smaller for photos.
    if (blob && blob.type !== type && out.length === 0) {
      type = "image/jpeg";
      blob = await toBlob(canvas, type);
    }
    if (!blob) throw new Error("no image");
    out.push(blob);
  }
  bitmap.close();
  return out;
}

export async function uploadImage(file: File, alt = ""): Promise<{ ok: true; image: MediaRef } | { ok: false; message: string }> {
  if (!file.type.startsWith("image/")) return { ok: false, message: "এটি ছবি নয়। JPG, PNG বা WebP দিন।" };
  let copies: Blob[];
  try {
    copies = await prepare(file);
  } catch {
    return { ok: false, message: "ছবিটি খোলা যায়নি। অন্য ছবি দিন, অথবা JPG হিসেবে সেভ করে দিন।" };
  }
  const form = new FormData();
  form.set("alt", alt);
  copies.forEach((copy, index) => form.append("files", copy, `${index}`));
  try {
    const response = await fetch("/admin/media/upload", { method: "POST", body: form });
    const result = (await response.json()) as { ok: true; image: MediaRef } | { ok: false; message: string };
    return result;
  } catch {
    return { ok: false, message: "আপলোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।" };
  }
}

interface ImageFieldProps {
  label: string;
  hint?: string;
  /** Hidden input name. Use "media[]" together with `multiple`. */
  name: string;
  initial: MediaRef[];
  multiple?: boolean;
  /** Text used when a picture has no description of its own. */
  alt?: string;
}

export function ImageField({ label, hint, name, initial, multiple = false, alt = "" }: ImageFieldProps) {
  const [images, setImages] = useState(initial);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const add = async (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, multiple ? 10 : 1);
    if (!list.length) return;
    setError("");
    setBusy(list.length);
    for (const file of list) {
      const result = await uploadImage(file, alt);
      if (result.ok) setImages((current) => (multiple ? [...current, result.image] : [result.image]));
      else setError(result.message);
      setBusy((count) => count - 1);
    }
    if (input.current) input.current.value = "";
  };
  const move = (index: number, step: number) =>
    setImages((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + step, 0, item!);
      return next;
    });
  const small = "grid size-9 place-content-center rounded-control bg-white text-ink hover:bg-leaf-50 disabled:opacity-40";

  return (
    <div>
      <p className="mb-1 font-semibold" id={`${id}-label`}>{label}</p>
      {images.map((image) => <input key={image.id} type="hidden" name={name} value={image.id} />)}
      {!images.length && !multiple && <input type="hidden" name={name} value="" />}
      <ul className={cx("grid gap-3", multiple ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "max-w-52")}>
        {images.map((image, index) => (
          <li key={image.id} className="relative overflow-hidden rounded-control border border-line bg-leaf-50">
            <img src={mediaUrl(image, 400)} alt={image.alt || `ছবি ${index + 1}`} className="aspect-square w-full object-contain" />
            {multiple && index === 0 && <span className="absolute top-2 left-2 rounded-full bg-ink px-2 text-[0.85rem] text-white">প্রধান ছবি</span>}
            <div className="flex justify-between border-t border-line p-1">
              {multiple ? <span className="flex"><button type="button" className={small} onClick={() => move(index, -1)} disabled={index === 0} aria-label="আগে আনুন"><ArrowLeft size={17} aria-hidden /></button><button type="button" className={small} onClick={() => move(index, 1)} disabled={index === images.length - 1} aria-label="পরে নিন"><ArrowRight size={17} aria-hidden /></button></span> : <span />}
              <button type="button" className={cx(small, "text-danger")} onClick={() => setImages((current) => current.filter((item) => item.id !== image.id))} aria-label="ছবি সরান"><Trash2 size={17} aria-hidden /></button>
            </div>
          </li>
        ))}
        {(multiple || !images.length) && (
          <li>
            <label
              htmlFor={id} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
              onDrop={(event) => { event.preventDefault(); setOver(false); void add(event.dataTransfer.files); }}
              className={cx("grid aspect-square cursor-pointer place-content-center justify-items-center gap-2 rounded-control border-2 border-dashed p-3 text-center leading-snug focus-within:outline-3 focus-within:outline-millet-500", over ? "border-leaf-700 bg-leaf-100" : "border-[#9db0a5] bg-white hover:bg-leaf-50")}
            >
              <ImagePlus size={28} className="text-leaf-700" aria-hidden /><span className="font-semibold">{busy ? "আপলোড হচ্ছে…" : multiple ? "ছবি যোগ করুন" : "ছবি বাছুন"}</span>
              <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} disabled={busy > 0} onChange={(event) => void add(event.target.files)} className="sr-only" aria-labelledby={`${id}-label`} />
            </label>
          </li>
        )}
      </ul>
      {hint && <p className="mt-1.5 text-[0.95rem] text-ink-soft">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 font-semibold text-danger">{error}</p>}
    </div>
  );
}
