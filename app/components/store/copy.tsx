import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "~/components/ui";

export function CopyButton({ value, label, done }: { value: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Older browsers refuse the clipboard. The number stays selectable next to the button.
    }
  };
  return (
    <button type="button" onClick={copy} className={buttonClass("outline", "sm")} aria-live="polite">
      {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied ? done : label}
    </button>
  );
}
