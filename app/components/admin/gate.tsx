import type { ReactNode } from "react";
import { NestPot } from "~/components/art/birds";

/** The quiet frame around signing in, first setup and password recovery. */
export const Gate = ({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) => (
  <main className="grid min-h-dvh place-items-center bg-leaf-900 px-4 py-10">
    <div className="w-full max-w-md rounded-panel bg-white p-6 sm:p-8">
      <NestPot tone="sky" bird="budgie" className="mb-3 w-20" />
      <h1 className="display text-[1.7rem]">{title}</h1>
      {text && <p className="mt-1 text-ink-soft">{text}</p>}
      <div className="mt-6">{children}</div>
    </div>
  </main>
);
