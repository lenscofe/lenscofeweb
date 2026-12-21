"use client";

import {
  Component,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { CatalogProduct, LiveSection, ShopSettings } from "@/api/types";
import { SectionRenderer } from "@/components/site/section-renderer";
import { publicEnv } from "@/env";
import { BagPreview } from "./bag-preview";
import { storyFieldStop } from "./story-field";

/** What the admin sends on every change (admin: components/admin/live-preview.tsx). */
interface PreviewMessage {
  type: "lens-preview";
  /** A section of a page, or a coffee (its bag is shown). */
  section?: LiveSection;
  coffee?: CatalogProduct;
  /** The field being edited: its key, and the words in it now. */
  field: { key: string; value: string } | null;
}

const isPreview = (d: unknown): d is PreviewMessage => {
  if (typeof d !== "object" || d === null) return false;
  const { type, section, coffee } = d as Partial<PreviewMessage>;
  if (type !== "lens-preview") return false;
  if (coffee) return typeof coffee.name === "string" && typeof coffee.details === "object";
  return typeof section?.type === "string" && typeof section.content === "object";
};

const words = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

/** (Safari before 17.4 can't say: taken as shown.) */
const isShown = (el: HTMLElement) => el.checkVisibility?.({ visibilityProperty: true }) ?? true;

/** The innermost element on screen that says exactly this. */
function findWords(root: HTMLElement, value: string): HTMLElement | null {
  const wanted = words(value);
  if (!wanted) return null;
  let found: HTMLElement | null = null;
  for (const el of root.querySelectorAll<HTMLElement>("*"))
    if (words(el.textContent) === wanted && isShown(el)) found = el;
  return found;
}

/** Draws the section the admin is editing, as it is typed, and outlines the words in hand. */
export function SectionPreview({
  products,
  settings,
}: {
  products: CatalogProduct[];
  settings: ShopSettings;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<PreviewMessage | null>(null);
  // Opened on its own, not in the admin.
  const alone = useSyncExternalStore(
    () => () => {},
    () => window.parent === window,
    () => false,
  );

  useEffect(() => {
    if (window.parent === window) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== publicEnv.adminOrigin || e.source !== window.parent) return;
      if (isPreview(e.data)) setDraft(e.data);
    };
    // A picture of the page, not the page: links and forms stay put (a bulk request typed here
    // must never reach the shop).
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element).closest("a, [data-leaves-page]")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onSubmit = (e: SubmitEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("click", onClick, true);
    window.addEventListener("submit", onSubmit, true);
    window.parent.postMessage({ type: "lens-preview-ready" }, publicEnv.adminOrigin);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("submit", onSubmit, true);
    };
  }, []);

  // Another field: go to where its words are, and outline them.
  const field = draft?.field ?? null;
  const key = field?.key ?? null;
  const story = draft?.section?.type === "origin_3d" ? draft.section : null;
  /** Where in the 3D story the field's words are (null: not in it). */
  const stop = story && key ? storyFieldStop(key, story.content, products) : null;
  const latest = useRef({ stop, value: field?.value ?? "" });
  useEffect(() => {
    latest.current = { stop, value: field?.value ?? "" };
  });
  useEffect(() => {
    if (!key || !root.current) return;
    const frame = root.current.querySelector<HTMLElement>("[data-story-frame]");
    const { stop } = latest.current;
    if (!frame || stop === null || !frame.clientHeight) return;
    const top = frame.parentElement!.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + stop * frame.clientHeight, behavior: "instant" });
  }, [key]);
  useEffect(() => {
    if (!key) return;
    let shown: HTMLElement | null = null;
    // Looked for until it is there: a story chapter fades in, and an empty field has no words yet.
    const look = () => {
      if (shown?.isConnected && isShown(shown)) return;
      shown?.removeAttribute("data-editing");
      // (The origin story repeats the stage's line: words of the 3D story are looked for in it.)
      const { stop, value } = latest.current;
      const part =
        stop === null
          ? root.current
          : root.current?.querySelector<HTMLElement>("[data-story-frame]");
      shown = part ? findWords(part, value) : null;
      if (!shown) return;
      shown.setAttribute("data-editing", "");
      if (!shown.closest("[data-story-frame]")) shown.scrollIntoView({ block: "center" });
    };
    look();
    const id = window.setInterval(look, 250);
    return () => {
      window.clearInterval(id);
      shown?.removeAttribute("data-editing");
    };
  }, [key, field?.value === ""]); // eslint-disable-line react-hooks/exhaustive-deps

  if (alone)
    return (
      <p className="text-ash p-10 text-center">
        This page shows your changes inside the LENS admin.
      </p>
    );
  if (!draft) return null;
  const { section, coffee } = draft;
  if (coffee) return <BagPreview coffee={coffee} field={key} />;
  if (!section) return null;
  return (
    <div ref={root}>
      <Catch retry={section}>
        <SectionRenderer
          // Other coffees are another 3D scene; words are not.
          key={
            section.type === "origin_3d"
              ? JSON.stringify([section.content.productSlugs, section.content.productSlug])
              : section.id
          }
          section={section}
          products={products}
          settings={settings}
          botUsername={publicEnv.telegramBotUsername}
        />
      </Catch>
    </div>
  );
}

/** A half-typed section that can't be drawn says so, and tries again on the next change. */
class Catch extends Component<
  { retry: unknown; children: ReactNode },
  { failed: boolean; retry: unknown }
> {
  state = { failed: false, retry: this.props.retry };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(p: { retry: unknown }, s: { failed: boolean; retry: unknown }) {
    return p.retry === s.retry ? null : { failed: false, retry: p.retry };
  }
  render() {
    return this.state.failed ? (
      <p className="text-ash p-10 text-center">
        This can’t be shown yet. Keep editing and it comes back.
      </p>
    ) : (
      this.props.children
    );
  }
}
