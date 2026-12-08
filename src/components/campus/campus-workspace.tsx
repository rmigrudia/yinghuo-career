"use client";
// Modified for the Roxy Career web edition.

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowUpDown, ArrowUpRight, Building2, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, MapPin, Search, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { CampusJdPanel, type CampusJdActions } from "./campus-jd";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogClose, DialogPortal, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { campusDeadline, campusPostingLinks, campusQuerySchema, type CampusQuery, type CampusRecord, type CampusCatalogRecord, type CampusResult } from "@/lib/campus";
import { campusCities } from "@/lib/campus-positions";
import { cn } from "@/lib/utils";

const emptyFilters = { q: "", jobTag: "", recruitmentType: "", target: "", location: "", companyType: "", industry: "", exam: "", deadline: "" as CampusQuery["deadline"] };
type FilterKey = keyof typeof emptyFilters;
type OptionKey = keyof CampusResult["facets"] | "deadline";
const filterGroups = ["jobTag", "recruitmentType", "target", "companyType", "industry", "exam", "deadline"] as const;
const sortOptions = ["updated_desc", "updated_asc", "deadline_asc", "deadline_desc", "company_asc"] as const;

function FilterChoices({ label, value, options, onChange }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void;
}) {
  const t = useTranslations("app.campus");
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {[{ value: "", label: t("any") }, ...options].map((option) => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={cn("rounded-md px-2.5 py-1.5 text-left text-sm leading-5 outline-none transition hover:bg-surface-mid focus-visible:ring-2 focus-visible:ring-ring", value === option.value ? "bg-brand-muted font-medium text-brand" : "bg-surface-low text-foreground/80")}>{option.label}</button>)}
      </div>
    </fieldset>
  );
}

function Deadline({ record, today }: { record: CampusRecord; today: string }) {
  const t = useTranslations("app.campus");
  const status = campusDeadline(record, today);
  return (
    <div className="text-xs leading-5">
      <p className={cn("tabular-nums", status === "expired" ? "text-muted-foreground" : "text-foreground")}>{record.deadlineDate ?? t(`deadline.${status}`)}</p>
      {status === "expired" ? <p className="text-muted-foreground">{t("deadline.expired")}</p> : null}
      {status === "dated" ? <p className="text-muted-foreground">{t("deadline.byDate")}</p> : null}
    </div>
  );
}

function JobTags({ tags, limit = tags.length }: { tags: CampusCatalogRecord["jobTags"]; limit?: number }) {
  const t = useTranslations("app.campus");
  if (!tags.length) return null;

  return (
    <ul className="mt-2 flex flex-wrap gap-1" aria-label={t("fields.jobTag")}>
      {tags.slice(0, limit).map((tag) => (
        <li key={tag} className="rounded-md bg-surface-low px-2 py-1 text-xs text-foreground/80">{t(`jobTags.${tag}`)}</li>
      ))}
      {tags.length > limit ? <li className="px-1 py-1 text-xs text-muted-foreground">+{tags.length - limit}</li> : null}
    </ul>
  );
}

function PostingLinks({ record }: { record: CampusRecord }) {
  const t = useTranslations("app.campus");
  const { applyUrl, recruitmentPortalUrl, noticeUrl, applicationNeedsReview } = campusPostingLinks(record);
  return (
    <div className="space-y-2 border-t border-line pt-5">
      {applyUrl || recruitmentPortalUrl || noticeUrl ? (
        <div className="flex flex-wrap gap-3">
          {applyUrl ? <a href={applyUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "h-10 px-4" })}>{t("openApplication")}<ArrowUpRight aria-hidden /></a> : null}
          {recruitmentPortalUrl ? <a href={recruitmentPortalUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: applyUrl ? "outline" : "default", className: "h-10 px-4" })}>{t("openRecruitmentPortal")}<ArrowUpRight aria-hidden /></a> : null}
          {noticeUrl ? <a href={noticeUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: applyUrl || recruitmentPortalUrl ? "outline" : "default", className: "h-10 px-4" })}>{t("openNotice")}<ArrowUpRight aria-hidden /></a> : null}
        </div>
      ) : null}
      {applicationNeedsReview || (!applyUrl && !recruitmentPortalUrl && !noticeUrl) ? (
        <p className="text-sm text-muted-foreground">{t(applicationNeedsReview ? "applicationNeedsReview" : "noLinks")}</p>
      ) : null}
    </div>
  );
}

type LoadCatalog = (query: string, signal: AbortSignal) => Promise<CampusResult>;

async function loadServerCatalog(query: string, signal: AbortSignal): Promise<CampusResult> {
  const response = await fetch(`/api/campus?${query}`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Campus request failed");
  return response.json();
}

export function CampusWorkspace({ loadCatalog = loadServerCatalog, jdActions }: { loadCatalog?: LoadCatalog; jdActions?: CampusJdActions } = {}) {
  return <Suspense><CampusRoute loadCatalog={loadCatalog} jdActions={jdActions} /></Suspense>;
}

function CampusRoute({ loadCatalog, jdActions }: { loadCatalog: LoadCatalog; jdActions?: CampusJdActions }) {
  const searchParams = useSearchParams();
  const query = campusQuerySchema.safeParse(Object.fromEntries(searchParams));
  const initialQuery = query.success ? query.data : campusQuerySchema.parse({});
  return <CampusCatalog key={searchParams.toString()} initialQuery={{ ...initialQuery, view: initialQuery.view || "position" }} loadCatalog={loadCatalog} jdActions={jdActions} />;
}

function CampusCatalog({ initialQuery, loadCatalog, jdActions }: { initialQuery: CampusQuery; loadCatalog: LoadCatalog; jdActions?: CampusJdActions }) {
  const t = useTranslations("app.campus");
  const [filters, setFilters] = useState(initialQuery);
  const [response, setResponse] = useState<{ key: string; data: CampusResult } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [selection, setSelected] = useState<CampusCatalogRecord | null>();
  const [company, setCompany] = useState<{ name: string; notices: CampusCatalogRecord[] } | null>(null);
  const queryString = new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)])).toString();
  const requestKey = `${queryString}:${retry}`;
  const failed = failure === requestKey;
  const loading = response?.key !== requestKey && !failed;
  const data = response?.data;
  const selected = selection === undefined ? data?.selectedRecord ?? null : selection;
  const byPosition = filters.view === "position";
  const selectedPosition = selected?.role || selected?.fromNotice;

  function openResult(record: CampusCatalogRecord) {
    if (byPosition) {
      setCompany(null);
      setSelected(record);
      return;
    }
    setCompany({ name: record.company, notices: data?.companyNotices[record.id] ?? [record] });
    setSelected(null);
  }

  function changeView(view: "position" | "company") {
    setFilters((current) => ({ ...current, view, page: 1 }));
    setCompany(null);
    setSelected(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const next = await loadCatalog(queryString, controller.signal);
        if (!controller.signal.aborted) {
          setResponse({ key: requestKey, data: next });
          setFailure(null);
        }
      } catch {
        if (!controller.signal.aborted) setFailure(requestKey);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [loadCatalog, queryString, requestKey]);

  const changeFilter = (key: FilterKey, value: string) => setFilters((current) => ({ ...current, [key]: value, page: 1 }));
  const activeFilters = (Object.keys(emptyFilters) as FilterKey[]).filter((key) => filters[key]);
  const clearFilters = () => setFilters((current) => ({ ...current, ...emptyFilters, jdOnly: "", page: 1 }));
  const filterLabel = (key: FilterKey, value: string) => {
    if (key === "deadline") return t(`deadline.${value}`);
    if (key === "jobTag") {
      const tag = data?.facets.jobTag.find((option) => option === value);
      return tag ? t(`jobTags.${tag}`) : value;
    }
    return value;
  };
  const optionsFor = (key: OptionKey) => key === "deadline"
    ? (["dated", "expired", "unspecified", "invalid"] as const).map((value) => ({ value, label: t(`deadline.${value}`) }))
    : (data?.facets[key] ?? []).map((value) => ({ value, label: filterLabel(key, value) }));
  const choices = (key: OptionKey) => <FilterChoices key={key} label={t(`fields.${key}`)} value={filters[key]} options={optionsFor(key)} onChange={(value) => changeFilter(key, value)} />;
  const empty = !loading && !failed && data?.total === 0;

  return (
    <section className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">{t("title")}</h1>
        </div>
        <p className="text-sm leading-6 text-muted-foreground">{t("subtitle")}</p>
        {!loading && !failed && initialQuery.recordId && !data?.selectedRecord && selection === undefined ? <p role="status" className="text-sm text-muted-foreground">{t("recordNotFound")}</p> : null}
      </header>

      <div data-workspace-panel className="@container space-y-3 rounded-2xl border border-line p-3 sm:p-4">
        <div className="relative">
          <Search aria-hidden className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label={t("filters.q")} placeholder={t("searchPlaceholder")} maxLength={120} value={filters.q} onChange={(event) => changeFilter("q", event.target.value)} className="h-12 rounded-xl border-line bg-background pl-12 pr-11 shadow-none" />
          {filters.q ? <Button variant="ghost" size="icon" aria-label={t("clearSearch")} onClick={() => changeFilter("q", "")} className="absolute right-2 top-2"><X aria-hidden /></Button> : null}
        </div>
        <div className="grid grid-cols-2 gap-2 @min-[30rem]:grid-cols-4 @min-[44rem]:grid-cols-7">
          {filterGroups.map((key) => <Popover key={key}>
            <PopoverTrigger render={<Button variant="outline" className={cn("h-10 w-full min-w-0 justify-between gap-1.5 px-2.5 text-sm", filters[key] && "border-brand/30 bg-brand-muted text-brand")} />}>
              <span className="truncate">{filters[key] ? filterLabel(key, filters[key]) : t(`fields.${key}`)}</span><ChevronDown aria-hidden className="size-3.5" />
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={8} collisionAvoidance={{ side: "shift", align: "shift" }} className={cn("max-h-[65dvh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden data-open:animate-none data-closed:animate-none", key === "industry" && "w-[36rem]")}>
              <PopoverTitle className="sr-only">{t(`fields.${key}`)}</PopoverTitle>{choices(key)}
            </PopoverContent>
          </Popover>)}
          <Popover>
            <PopoverTrigger render={<Button variant="outline" className={cn("col-span-2 h-10 min-w-0 justify-between gap-1.5 px-2.5 text-sm @min-[44rem]:col-span-1", filters.location && "border-brand/30 bg-brand-muted text-brand")} />}>
              <span className="truncate">{filters.location || t("fields.location")}</span><ChevronDown aria-hidden className="size-3.5 shrink-0" />
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} collisionAvoidance={{ side: "shift", align: "shift" }} className="max-h-[65dvh] w-80 max-w-[calc(100vw-2rem)] gap-4 overflow-y-auto overscroll-contain rounded-xl p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden data-open:animate-none data-closed:animate-none">
              <PopoverTitle>{t("fields.location")}</PopoverTitle>
              <Input aria-label={t("filters.location")} value={filters.location} maxLength={120} placeholder={t("locationPlaceholder")} onChange={(event) => changeFilter("location", event.target.value)} />
              <FilterChoices label={t("popularCities")} value={filters.location} options={campusCities.map((value) => ({ value, label: value }))} onChange={(value) => changeFilter("location", value)} />
            </PopoverContent>
          </Popover>
        </div>
        {activeFilters.length ? <div className="flex flex-wrap items-center gap-2 pt-1">
          {activeFilters.map((key) => <button key={key} type="button" aria-label={t("removeFilter", { filter: t(`fields.${key}`), value: filterLabel(key, filters[key]) })} onClick={() => changeFilter(key, "")} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-brand/15 bg-background px-2.5 py-1.5 text-xs text-brand outline-none hover:bg-brand-muted focus-visible:ring-2 focus-visible:ring-ring">
            <span className="truncate">{t(`fields.${key}`)} · {filterLabel(key, filters[key])}</span><X aria-hidden className="size-3 shrink-0" />
          </button>)}
          <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={clearFilters}>{t("clearFilters")}</Button>
        </div> : null}
      </div>

      <div className="space-y-3" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
          <div className="inline-flex gap-1 rounded-xl border border-line bg-surface-low p-1" role="group" aria-label={t("view.label")}>
            {(["position", "company"] as const).map((view) => <Button key={view} aria-pressed={filters.view === view} variant={filters.view === view ? "default" : "ghost"} size="sm" onClick={() => changeView(view)}>{t(`view.${view}`)}</Button>)}
          </div>
          <p role="status" aria-live="polite">{loading ? t("loading") : failed ? t("loadFailed") : byPosition
            ? t("view.positionCount", { count: data?.total ?? 0, withJd: data?.positionWithJdCount ?? 0 })
            : t("view.companyCount", { count: data?.total ?? 0 })}</p>
          <Select value={filters.sort} onValueChange={(value) => { if (value) setFilters((current) => ({ ...current, sort: value as CampusQuery["sort"], page: 1 })); }}>
            <SelectTrigger aria-label={t("sortLabel")} className="h-9 gap-2 border-border bg-background px-3 text-sm hover:bg-surface-low"><ArrowUpDown aria-hidden /><SelectValue>{t(`sort.${filters.sort}`)}</SelectValue></SelectTrigger>
            <SelectContent align="end" alignItemWithTrigger={false} className="min-w-52 p-1">{sortOptions.map((value) => <SelectItem key={value} value={value} className="py-2">{t(`sort.${value}`)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {filters.jobTag === "hardware" ? <p className="text-xs text-muted-foreground">{t("view.hardwareIncludesEmbedded")}</p> : null}
        {byPosition ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <Button size="sm" variant="outline" aria-pressed={Boolean(filters.jdOnly)} className={cn(filters.jdOnly && "border-brand/30 bg-brand-muted text-brand")} onClick={() => setFilters((current) => ({ ...current, jdOnly: current.jdOnly ? "" : "1", page: 1 }))}>{t("view.jdOnly")}</Button>
            {!loading && !failed && data?.noticeCompanyCount ? <button type="button" className="font-medium text-brand underline-offset-2 hover:underline focus-visible:underline" onClick={() => changeView("company")}>
              {t("view.relatedNotices", { count: data.noticeCompanyCount })}
            </button> : null}
          </div>
        ) : null}
        {loading ? <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />{t("loading")}</div> : failed ? <div className="rounded-2xl border border-dashed p-12 text-center">
          <p className="mb-4 text-sm text-muted-foreground">{t("loadFailedHint")}</p><Button variant="outline" onClick={() => setRetry((value) => value + 1)}>{t("retry")}</Button>
        </div> : empty ? <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center">
          <Building2 aria-hidden className="mb-4 size-8 text-muted-foreground/60" /><h2 className="font-medium">{data?.source ? t("noResults") : t("noDataset")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{data?.source ? t(byPosition ? (filters.jdOnly ? "view.jdOnlyEmpty" : "view.positionEmpty") : "noResultsHint") : t("noDatasetHint")}</p>
          {byPosition && data?.source ? <Button variant="outline" className="mt-5" onClick={() => changeView("company")}>{t("view.company")}</Button> : activeFilters.length ? <Button variant="outline" className="mt-5" onClick={clearFilters}>{t("clearFilters")}</Button> : null}
        </div> : data ? <>
          <div data-workspace-panel className="hidden overflow-hidden rounded-2xl border border-line md:block">
            <table className="w-full table-fixed text-left text-sm">
              <caption className="sr-only">{t("title")}</caption>
              <thead className="bg-surface-low text-xs text-muted-foreground"><tr>
                <th scope="col" className="w-[27%] px-5 py-4 font-medium">{t(byPosition ? "fields.positions" : "fields.company")}</th>
                <th scope="col" className="w-[30%] px-4 py-4 font-medium">{t(byPosition ? "jd.responsibilities" : "fields.positions")}</th>
                <th scope="col" className="w-[17%] px-4 py-4 font-medium">{t("fields.location")}</th>
                <th scope="col" className="w-[16%] px-4 py-4 font-medium">{t("fields.deadline")}</th>
                <th scope="col" className="w-[10%] py-4 pr-5"><span className="sr-only">{t("details")}</span></th>
              </tr></thead>
              <tbody className="divide-y divide-line">{data.records.map((record) => <tr key={record.id} className="align-top transition-colors hover:bg-surface-low/50">
                <th scope="row" className="px-5 py-5 font-normal">
                  <button type="button" onClick={() => openResult(record)} className="text-left font-semibold leading-6 text-foreground outline-none hover:text-brand focus-visible:underline">{byPosition ? record.positions : record.company}</button>
                  {byPosition ? <p className="text-xs text-muted-foreground">{record.company}</p> : null}
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{[record.companyType, record.industry].filter(Boolean).join(" · ") || t("notProvided")}</p>
                  <div className="mt-2 flex flex-wrap gap-1">{record.recruitmentTypes.map((type) => <span key={type} className="rounded bg-brand-muted px-1.5 py-0.5 text-[11px] text-brand">{type}</span>)}</div>
                </th>
                <td className="px-4 py-5"><p className={cn("line-clamp-2 break-words leading-6", byPosition && !record.role && "text-muted-foreground")}>{byPosition ? record.role?.responsibilities ?? t("view.jdMissing") : record.positions || t("notProvided")}</p><JobTags tags={record.jobTags} limit={3} /><p className="mt-2 text-xs text-muted-foreground">{record.targets.join(" / ") || t("notProvided")}</p></td>
                <td className="px-4 py-5"><p className="line-clamp-3 break-words text-xs leading-6">{record.location || t(record.fromNotice ? "view.locationUnconfirmed" : "notProvided")}</p></td>
                <td className="px-4 py-5"><Deadline record={record} today={data.asOf} /><p className="mt-2 text-[11px] text-muted-foreground">{t("updated", { date: record.updatedAt ?? "—" })}</p></td>
                <td className="py-5 pr-3 text-right"><Button variant="ghost" size="sm" aria-label={byPosition ? t("view.openPosition", { title: record.positions }) : t("viewCompany", { company: record.company })} onClick={() => openResult(record)}>{t("details")}<ChevronRight aria-hidden className="size-3" /></Button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">{data.records.map((record) => <article key={record.id} className="rounded-2xl border border-line p-4">
            <button type="button" onClick={() => openResult(record)} className="w-full text-left font-semibold leading-6 outline-none focus-visible:underline">{byPosition ? record.positions : record.company}</button>
            {byPosition ? <p className="text-xs text-muted-foreground">{record.company}</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">{[record.companyType, record.industry].filter(Boolean).join(" · ")}</p>
            <div className="my-3 flex flex-wrap gap-1.5">{[...record.recruitmentTypes, ...record.targets].map((value) => <span key={value} className="rounded-md bg-surface-low px-2 py-1 text-xs">{value}</span>)}</div>
            <p className={cn("line-clamp-2 text-sm leading-6", byPosition && !record.role && "text-muted-foreground")}>{byPosition ? record.role?.responsibilities ?? t("view.jdMissing") : record.positions || t("notProvided")}</p>
            <JobTags tags={record.jobTags} limit={3} />
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-muted-foreground"><MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0" /><span className="line-clamp-2">{record.location || t(record.fromNotice ? "view.locationUnconfirmed" : "notProvided")}</span></p>
            <div className="mt-4 flex items-end justify-between border-t border-line pt-3"><Deadline record={record} today={data.asOf} /><Button variant="outline" aria-label={byPosition ? t("view.openPosition", { title: record.positions }) : t("viewCompany", { company: record.company })} onClick={() => openResult(record)}>{t("details")}<ChevronRight aria-hidden /></Button></div>
          </article>)}</div>
          <nav aria-label={t("pagination")} className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs tabular-nums text-muted-foreground">{t("page", { page: data.page, pages: data.pages })}</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={data.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: data.page - 1 }))}><ChevronLeft aria-hidden />{t("previous")}</Button>
              <form key={`${data.page}:${data.pages}`} className="flex items-center gap-2" onSubmit={(event) => {
                event.preventDefault();
                const page = Number(new FormData(event.currentTarget).get("page"));
                if (Number.isInteger(page) && page >= 1 && page <= data.pages) setFilters((current) => ({ ...current, page }));
              }}>
                <Input name="page" type="number" min={1} max={data.pages} step={1} required defaultValue={data.page} aria-label={t("pageNumber")} title={t("pageNumber")} className="size-9 shrink-0 rounded-md px-1 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
              </form>
              <Button variant="outline" disabled={data.page >= data.pages} onClick={() => setFilters((current) => ({ ...current, page: data.page + 1 }))}>{t("next")}<ChevronRight aria-hidden /></Button></div>
          </nav>
        </> : null}
      </div>

      {data?.source ? <footer className="border-t border-line pt-4 text-xs leading-6 text-muted-foreground">
        <p>{t("source")}{" "}{t("referenceNote")}</p>
        <p>{t("officialNote")}{" "}{t.rich("rightsNote", { contact: (chunks) => <a href="https://github.com/Chozzc/Lujie-Careerkit/issues" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">{chunks}</a> })}</p>
      </footer> : null}

      <Dialog modal={false} open={Boolean(selected || company)} onOpenChange={(open) => { if (!open) { setSelected(null); setCompany(null); } }}>
        <DialogPortal><DialogPrimitive.Popup data-workspace-popup className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden border-l bg-background shadow-xl outline-none sm:w-[clamp(360px,34vw,560px)]">
          <DialogHeader className="relative shrink-0 border-b bg-background p-5 pr-12">
            {selected && company ? <Button size="sm" variant="ghost" className="mb-1 self-start" onClick={() => setSelected(null)}><ChevronLeft aria-hidden />{t("view.backToCompany")}</Button> : null}
            <DialogTitle className="break-words font-serif text-xl leading-7">{selected ? (selectedPosition ? selected.positions : selected.company) : company?.name}</DialogTitle>
            <DialogDescription>{selected ? [selectedPosition ? selected.company : "", selected.companyType, selected.industry, ...selected.recruitmentTypes].filter(Boolean).join(" · ") : t("view.chooseNotice")}</DialogDescription>
            <DialogClose render={<Button variant="ghost" size="icon" aria-label={t("closeDetails")} className="absolute right-3 top-4" />}><X aria-hidden /></DialogClose>
          </DialogHeader>
          <div key={selected?.id ?? company?.name} role="region" aria-label={t("view.detailsContent")} tabIndex={0} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 [scrollbar-gutter:stable] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            {!selected && company ? (
              <ul className="space-y-2">
                {company.notices.map((notice) => <li key={notice.id}>
                  <button type="button" onClick={() => setSelected(notice)} className="block w-full rounded-lg border border-line p-3 text-left hover:bg-surface-low">
                    <span className="line-clamp-2 text-sm font-medium">{notice.positions || t("view.notice")}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{[notice.role ? t("view.position") : t("view.notice"), notice.location, notice.updatedAt].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>)}
              </ul>
            ) : null}
            {selected && data ? <>
              {selected.role ? <CampusJdPanel key={selected.id} record={selected} actions={jdActions} /> : null}
              <dl className="grid grid-cols-1 gap-4 text-sm">
                <div><dt className="mb-1 text-xs text-muted-foreground">{t("fields.target")}</dt><dd>{selected.targets.join(" / ") || t("notProvided")}</dd></div>
                <div><dt className="mb-1 text-xs text-muted-foreground">{t("fields.exam")}</dt><dd>{selected.exams.join(" / ") || t("notProvided")}</dd></div>
                <div><dt className="mb-1 text-xs text-muted-foreground">{t("fields.location")}</dt><dd className="whitespace-pre-wrap break-words leading-6">{selected.location || t(selected.fromNotice ? "view.locationUnconfirmed" : "notProvided")}</dd>
                  {!selected.location && selected.fromNotice?.location ? <dd className="mt-1 text-xs text-muted-foreground">{t("view.noticeLocation", { value: selected.fromNotice.location })}</dd> : null}
                </div>
                <div><dt className="mb-1 text-xs text-muted-foreground">{t("fields.deadline")}</dt><dd><Deadline record={selected} today={data.asOf} /><p className="mt-1 text-xs text-muted-foreground">{t("originalDeadline", { value: selected.deadlineRaw || t("notProvided") })}</p></dd></div>
                <div><dt className="mb-1 text-xs text-muted-foreground">{t("fields.updatedAt")}</dt><dd className="tabular-nums">{selected.updatedAt ?? t("notProvided")}</dd></div>
              </dl>
              {!selectedPosition ? <section><h2 className="mb-3 font-semibold">{t("fields.positions")}</h2><p className="whitespace-pre-wrap break-words text-sm leading-7">{selected.positions || t("notProvided")}</p><JobTags tags={selected.jobTags} /></section> : null}
              {selected.reviewNote ? <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">{t("reviewNote", { note: selected.reviewNote })}</p> : null}
              <PostingLinks record={selected} />
              {!selected.role ? <CampusJdPanel key={selected.id} record={selected} initialTitle={selected.fromNotice ? selected.positions : undefined} actions={jdActions} /> : null}
              <p className="text-xs leading-6 text-muted-foreground">{t("freshnessNote")}</p>
            </> : null}
          </div>
        </DialogPrimitive.Popup></DialogPortal>
      </Dialog>
    </section>
  );
}
