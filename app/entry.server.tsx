import { renderToReadableStream } from "react-dom/server";
import { type EntryContext, type RouterContextProvider, ServerRouter } from "react-router";
import { nonceContext } from "~/server/context.server";

export default async function handleRequest(request: Request, status: number, headers: Headers, routerContext: EntryContext, context: RouterContextProvider) {
  const nonce = context.get(nonceContext);
  const stream = await renderToReadableStream(<ServerRouter context={routerContext} url={request.url} nonce={nonce} />, {
    nonce,
    onError(error: unknown) {
      status = 500;
      console.error("Render failed:", error instanceof Error ? error.stack : error);
    },
  });
  // Pages are stored and reused whole, so wait for the complete document instead of streaming it.
  await stream.allReady;
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(stream, { status, headers });
}

/** Keeps expected answers such as "not found" out of the error log. */
export function handleError(error: unknown, { request }: { request: Request }) {
  if (request.signal.aborted) return;
  console.error("Route failed:", new URL(request.url).pathname, error instanceof Error ? error.stack : error);
}
