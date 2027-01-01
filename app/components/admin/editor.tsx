import { Bold, Heading2, ImagePlus, Info, Link2, List, ListOrdered, Package, SquarePlay, TriangleAlert } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Markdown } from "~/components/store/markdown";
import { cx, inputClass } from "~/components/ui";
import { mediaUrl } from "~/core/media";
import { slugify } from "~/core/text";
import { parseYouTubeId, youTubeWatchUrl } from "~/core/youtube";
import { uploadImage } from "./image-field";

/**
 * A plain text box with helper buttons and a preview. It is deliberately not a "Word-like" editor:
 * a normal text box is the only kind that works reliably with every Bengali phone keyboard.
 */
export function Editor({ label, name, defaultValue, rows = 14, hint, error }: { label: string; name: string; defaultValue: string; rows?: number; hint?: string; error?: string }) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [preview, setPreview] = useState(false);
  const [note, setNote] = useState("");

  const insert = (build: (selected: string) => { text: string; select?: [number, number] }) => {
    const area = box.current;
    if (!area) return;
    const { selectionStart: start, selectionEnd: end } = area;
    const { text, select } = build(value.slice(start, end));
    setValue(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + (select?.[0] ?? text.length), start + (select?.[1] ?? text.length));
    });
  };
  const wrap = (mark: string, sample: string) => insert((selected) => ({ text: `${mark}${selected || sample}${mark}`, select: [mark.length, mark.length + (selected || sample).length] }));
  const block = (text: string, select?: [number, number]) => insert(() => ({ text: `\n\n${text}\n\n`, select: select && [select[0] + 2, select[1] + 2] }));
  const lines = (mark: (index: number) => string) => insert((selected) => ({ text: `\n${(selected || "প্রথম\nদ্বিতীয়").split("\n").map((line, index) => `${mark(index)}${line}`).join("\n")}\n` }));

  const addLink = () => {
    const href = window.prompt("লিংক দিন। ওয়েবসাইটের ভেতরের পাতা হলে / দিয়ে শুরু করুন, যেমন /shop", "https://");
    if (href) insert((selected) => ({ text: `[${selected || "লিংকের লেখা"}](${href.trim()})` }));
  };
  const addVideo = () => {
    const link = window.prompt("ইউটিউব ভিডিওর লিংক দিন");
    if (!link) return;
    const video = parseYouTubeId(link);
    if (video) block(`@[video](${youTubeWatchUrl(video)})`);
    else setNote("ইউটিউব লিংকটি ঠিক নয়।");
  };
  const addProduct = () => {
    const link = window.prompt("পণ্যের পাতার লিংক দিন, যেমন /product/budgerigar-seed-mix");
    const slug = link ? slugify(link.trim().replace(/[?#].*$/, "").split("/").filter(Boolean).pop() ?? "") : "";
    if (slug) block(`@[product](${slug})`);
  };
  const addImage = async (picked: File | undefined) => {
    if (!picked) return;
    setNote("ছবি আপলোড হচ্ছে…");
    const result = await uploadImage(picked);
    if (file.current) file.current.value = "";
    if (!result.ok) return setNote(result.message);
    setNote("");
    block(`![ছবির বর্ণনা](${mediaUrl(result.image, 1600)})`, [2, 13]);
  };

  const tools = [
    [Heading2, "উপশিরোনাম", () => block("## উপশিরোনাম", [3, 12])], [Bold, "মোটা", () => wrap("**", "মোটা লেখা")], [List, "তালিকা", () => lines(() => "- ")], [ListOrdered, "নম্বর তালিকা", () => lines((index) => `${index + 1}. `)], [Link2, "লিংক", addLink],
    [ImagePlus, "ছবি", () => file.current?.click()], [SquarePlay, "ভিডিও", addVideo], [Package, "পণ্য", addProduct], [Info, "তথ্য বাক্স", () => block("> [!info]\n> এখানে লিখুন", [12, 24])], [TriangleAlert, "সতর্কতা বাক্স", () => block("> [!warning]\n> এখানে লিখুন", [15, 27])],
  ] as const;
  const tab = (active: boolean) => cx("min-h-10 rounded-control px-3 font-semibold", active ? "bg-leaf-100 text-leaf-900" : "text-ink-soft hover:bg-leaf-50");

  return (
    <div>
      <div className="mb-1 flex items-end justify-between gap-3">
        <label htmlFor={id} className="font-semibold">{label}</label>
        <div className="flex" role="group" aria-label={`${label}: লেখা বা দেখা`}><button type="button" className={tab(!preview)} aria-pressed={!preview} onClick={() => setPreview(false)}>লিখুন</button><button type="button" className={tab(preview)} aria-pressed={preview} onClick={() => setPreview(true)}>দেখে নিন</button></div>
      </div>
      <div className={cx("overflow-hidden rounded-control border", error ? "border-danger" : "border-[#9db0a5]")}>
        <div className={cx("flex flex-wrap gap-0.5 border-b border-line bg-leaf-50 p-1", preview && "hidden")}>
          {tools.map(([Icon, title, run]) => <button key={title} type="button" onClick={run} title={title} aria-label={title} className="grid size-10 place-content-center rounded-control hover:bg-white"><Icon size={19} aria-hidden /></button>)}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void addImage(event.target.files?.[0])} aria-label="লেখার ভেতরে ছবি যোগ করুন" />
        </div>
        <textarea ref={box} id={id} name={name} rows={rows} value={value} onChange={(event) => setValue(event.target.value)} className={cx(inputClass, "!rounded-none border-0 leading-relaxed", preview && "hidden")} aria-describedby={hint ? `${id}-hint` : undefined} />
        {preview && <div className="min-h-60 bg-white p-4 sm:p-6">{value.trim() ? <Markdown source={value} /> : <p className="text-ink-soft">এখনো কিছু লেখা হয়নি।</p>}</div>}
      </div>
      {note && <p role="status" className="mt-1 font-semibold text-leaf-700">{note}</p>}
      {hint && <p id={`${id}-hint`} className="mt-1 text-[0.95rem] text-ink-soft">{hint}</p>}
      {error && <p className="mt-1 font-semibold text-danger">{error}</p>}
    </div>
  );
}
