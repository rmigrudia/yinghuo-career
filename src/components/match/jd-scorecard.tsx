import { useLocale, useTranslations } from "next-intl";
import { jdRubric, sumJdScores, type JdReport } from "@/lib/jd-report";

export function JdScorecard({ report }: { report: JdReport }) {
  const t = useTranslations("jdScorecard");
  const english = useLocale() === "en";
  const totals = sumJdScores(jdRubric.flatMap(group => [...report[group.id]]));
  const actions = [...report.actions].sort((a, b) => a.priority.localeCompare(b.priority));
  return (
    <section className="min-w-0 space-y-4 break-words rounded-lg border border-line bg-surface p-5 lg:p-6">
      <h2 className="font-serif text-xl font-semibold">{t("title")}</h2>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <strong className="text-2xl text-primary">{totals.current} / 100</strong>
        <span className="text-sm">{t("projection", { score: totals.projected })}</span>
      </div>
      <p className="text-sm">{report.positioning}</p>
      {report.basis === "role" && <p className="text-sm text-muted-foreground">{t("roleBasis")}</p>}
      <p className="text-sm text-muted-foreground">{t("anchors")}</p>
      {jdRubric.map(group => {
        const marks = report[group.id];
        const total = sumJdScores(marks);
        const max = group.criteria.reduce((sum, criterion) => sum + criterion[2], 0);
        return (
          <details key={group.id} className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer font-medium">
              {english ? group.en : group.zh} · {total.current} / {max}
              <span className="mt-1 block text-sm font-normal text-muted-foreground">{marks[0].reason}</span>
            </summary>
            <ul className="mt-3 space-y-3 text-sm">
              {group.criteria.map(([zh, en, limit], index) => (
                <li key={zh}>
                  <strong>{english ? en : zh} · {marks[index].current} / {limit}</strong>
                  <span className="ml-2 text-muted-foreground">{t("expected", { score: marks[index].projected })}</span>
                  <p className="mt-1">{marks[index].reason}</p>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(["matched", "missing"] as const).map(key => (
          <div key={key}><h3 className="font-medium">{t(key)}</h3>
            {report[key].length ? <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
              {report[key].map((item, index) => <li key={index}>{item}</li>)}
            </ul> : <p className="text-sm text-muted-foreground">{t("none")}</p>}
          </div>
        ))}
      </div>
      <h3 className="border-t border-line pt-4 font-semibold">{t("actions")}</h3>
      {actions.length === 0 && <p className="text-sm">{t("none")}</p>}
      {actions.map((item, index) => (
        <div key={index} className="space-y-1 rounded-lg bg-surface-low p-3 text-sm">
          <p className="font-semibold">{t(item.priority)} · {item.location}</p>
          <p>{item.problem}</p><p><strong>{t("direction")} </strong>{item.direction}</p>
          {item.needsInput && <p className="text-muted-foreground">{t("needsInput")}</p>}
        </div>
      ))}
    </section>
  );
}
