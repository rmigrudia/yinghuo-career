"use client";

import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const storageKey = "yinghuo-career:appearance:v1";
const changeEvent = "yinghuo-career:appearance-change";
const presets = ["ceramic", "alpine"] as const;
const defaults = { preset: "ceramic", opacity: 58, blur: 12 } as const;
type Appearance = {
  preset: (typeof presets)[number];
  opacity: number;
  blur: number;
};
let sessionValue: string | null = null;

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changeEvent, listener);
  };
}

function readAppearance() {
  try {
    return sessionValue ?? window.localStorage.getItem(storageKey);
  } catch {
    return sessionValue;
  }
}

function saveAppearance(value: Appearance) {
  const serialized = JSON.stringify(value);
  try {
    window.localStorage.setItem(storageKey, serialized);
    sessionValue = null;
  } catch {
    sessionValue = serialized;
  }
  window.dispatchEvent(new Event(changeEvent));
}

function bounded(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : fallback;
}

export function useWorkspaceAppearance(): Appearance {
  const stored = useSyncExternalStore(subscribe, readAppearance, () => null);
  try {
    const value: Partial<Appearance> | null = stored ? JSON.parse(stored) : null;
    return {
      preset: value?.preset === "alpine" ? "alpine" : defaults.preset,
      opacity: bounded(value?.opacity, 38, 90, defaults.opacity),
      blur: bounded(value?.blur, 0, 24, defaults.blur),
    };
  } catch {
    return defaults;
  }
}

export function WorkspaceAppearance({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("app.appearance");
  const value = useWorkspaceAppearance();

  return (
    <Dialog>
      <DialogTrigger
        aria-label={t("title")}
        title={t("title")}
        className={cn(
          "flex items-center gap-2 rounded-lg text-sm font-medium text-foreground transition hover:bg-surface-mid",
          compact ? "grid size-8 place-items-center" : "w-full border border-line bg-surface/65 px-3 py-2",
        )}
      >
        <SlidersHorizontal className="size-4 shrink-0" aria-hidden />
        {!compact && <span>{t("title")}</span>}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 text-sm font-medium">{t("preset")}</legend>
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={value.preset === preset}
              onClick={() => saveAppearance({ ...value, preset })}
              className={cn(
                "overflow-hidden rounded-xl border p-1.5 text-left transition-colors hover:border-primary",
                value.preset === preset ? "border-primary bg-primary-soft" : "border-line",
              )}
            >
              <span
                aria-hidden
                className={cn("block h-14 rounded-lg bg-cover bg-center", preset === "alpine"
                  ? "bg-[#e6d6c9] bg-[url('/images/alpine-dawn.webp')]"
                  : "bg-[#f9f6ef] bg-[url('/images/ceramic-flow.png')]")}
              />
              <span className="block px-1 py-1.5 font-medium">{t(preset)}</span>
            </button>
          ))}
        </fieldset>
        {value.preset === "alpine" && (
          <div className="grid gap-3">
            <label className="grid gap-1.5">
              <span className="flex justify-between">{t("opacity")} <span>{value.opacity}%</span></span>
              <input type="range" min={38} max={90} value={value.opacity} aria-valuetext={`${value.opacity}%`}
                className="w-full accent-primary" onChange={(event) => saveAppearance({ ...value, opacity: event.target.valueAsNumber })} />
            </label>
            <label className="grid gap-1.5">
              <span className="flex justify-between">{t("blur")} <span>{value.blur} px</span></span>
              <input type="range" min={0} max={24} value={value.blur} aria-valuetext={`${value.blur} px`}
                className="w-full accent-primary" onChange={(event) => saveAppearance({ ...value, blur: event.target.valueAsNumber })} />
            </label>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line pt-3">
          <button type="button" className="rounded-lg px-2 py-1.5 text-primary hover:bg-surface-mid"
            onClick={() => saveAppearance(defaults)}>{t("reset")}</button>
          <DialogClose className="rounded-lg bg-primary px-4 py-1.5 font-medium text-primary-foreground">{t("done")}</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
