"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { CampusRecord } from "@/lib/campus";
import { campusJdLimit, matchTextForCampusJd, type CampusJd } from "@/lib/campus-jd";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type CampusJdActions = {
  saved: CampusJd[];
  toggle: (jd: CampusJd, remove?: boolean) => void;
  use: (jd: CampusJd) => void;
};

const jdSectionKeys = ["overview", "highlights", "responsibilities", "requirements", "preferredQualifications", "benefits", "applicationDetails"] as const;

export function CampusJdPanel({ record, initialTitle, actions }: { record: CampusRecord; initialTitle?: string; actions?: CampusJdActions }) {
  const t = useTranslations("app.campus.jd");
  const [feedback, setFeedback] = useState("");
  const role = record.role;
  const sections = role ? jdSectionKeys.flatMap((key) => {
    const content = role[key];
    return content ? [{ key, heading: t(key), content }] : [];
  }) : [];
  const listing = role ? {
    id: record.id,
    company: record.company,
    title: record.positions,
    location: record.location,
    url: record.noticeUrl ?? record.applyUrl,
    text: sections.map(({ heading, content }) => heading + "\n" + content).join("\n\n"),
  } : null;

  function save(jd: CampusJd, remove = false) {
    try {
      actions?.toggle(jd, remove);
      setFeedback(t(remove ? "removed" : "saved"));
      return true;
    } catch {
      setFeedback(t("saveFailed"));
      return false;
    }
  }

  async function copy(jd: CampusJd) {
    try {
      await navigator.clipboard.writeText(matchTextForCampusJd(jd));
      setFeedback(t("copied"));
    } catch {
      setFeedback(t("copyFailed"));
    }
  }

  const savedListing = actions?.saved.find((jd) => jd.id === listing?.id);
  const canRefresh = savedListing && savedListing.text !== listing?.text;
  const manualSaved = actions?.saved.filter((jd) => jd.id.startsWith(`manual:${record.id}:`)) ?? [];

  return (
    <section className="space-y-3 border-t border-line pt-5">
      <h2 className="font-semibold">{t("heading")}</h2>
      {role && listing ? <>
        <p className="text-xs text-muted-foreground">{t("verified", { date: role.verifiedAt })}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void copy(listing)}>{t("copy")}</Button>
          {actions ? <>
            <Button variant="outline" aria-pressed={Boolean(savedListing)} onClick={() => save(listing, Boolean(savedListing))}>{t(savedListing ? "remove" : "save")}</Button>
            {canRefresh ? <Button variant="outline" onClick={() => save(listing)}>{t("refreshSaved")}</Button> : null}
            <Button onClick={() => actions.use(listing)}>{t("use")}</Button>
          </> : null}
        </div>
        <dl className="space-y-4 text-sm leading-6">
          {sections.map(({ key, heading, content }) => (
            <div key={key}><dt className="font-medium">{heading}</dt><dd className="mt-1 whitespace-pre-wrap break-words">{content}</dd></div>
          ))}
        </dl>
      </> : <>
        <p className="text-sm text-muted-foreground">{t("unavailable")}</p>
        {actions ? <>
          {manualSaved.length ? <ul className="space-y-2">
            {manualSaved.map((jd) => (
              <li key={jd.id} className="rounded-lg border border-line p-3 text-sm">
                <details>
                  <summary className="cursor-pointer break-words font-medium">{jd.title}</summary>
                  <p className="my-3 whitespace-pre-wrap break-words leading-6">{jd.text}</p>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" onClick={() => void copy(jd)}>{t("copy")}</Button>
                    <Button size="sm" variant="outline" onClick={() => actions.use(jd)}>{t("use")}</Button>
                    <Button size="sm" variant="ghost" onClick={() => save(jd, true)}>{t("remove")}</Button>
                  </div>
                </details>
              </li>
            ))}
          </ul> : null}
          <details className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium">{t("paste")}</summary>
            <form className="mt-3 space-y-3" onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const fields = new FormData(form);
              const title = String(fields.get("title") ?? "").trim();
              const text = String(fields.get("jd") ?? "").trim();
              if (!title || !text) {
                setFeedback(t("required"));
                return;
              }
              if (save({
                id: `manual:${record.id}:${title.toLocaleLowerCase()}`,
                company: record.company,
                title,
                location: String(fields.get("location") ?? "").trim(),
                url: record.noticeUrl ?? record.applyUrl,
                text,
              })) form.reset();
            }}>
              <label className="grid gap-1 text-xs">{t("title")}<Input name="title" defaultValue={initialTitle} required maxLength={150} /></label>
              <label className="grid gap-1 text-xs">{t("location")}<Input name="location" defaultValue={initialTitle && record.location ? record.location : undefined} maxLength={150} /></label>
              <label className="grid gap-1 text-xs">{t("heading")}<textarea name="jd" required maxLength={campusJdLimit} rows={5} className="w-full rounded-lg border border-line bg-background p-2 text-sm" /></label>
              <Button type="submit" variant="outline">{t("save")}</Button>
            </form>
          </details>
        </> : null}
      </>}
      {feedback ? <p role="status" className="text-xs text-muted-foreground">{feedback}</p> : null}
    </section>
  );
}
