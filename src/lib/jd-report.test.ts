import { describe, expect, it } from "vitest";
import { z } from "zod";
import { jdReportSchema, jdRubric, readJdReport, sumJdScores } from "./jd-report";

function fullMarks() {
  return {
    basis: "jd", positioning: "有前端交付经验。", matched: ["项目一交付 React 页面。"],
    missing: [], actions: [],
    ...Object.fromEntries(jdRubric.map(group => [
      group.id, group.criteria.map(([, , max]) => ({ current: max, projected: max, reason: "与岗位要求直接对应。" })),
    ])),
  };
}

describe("JD scoring contract", () => {
  it("exports a model schema, caps each criterion and totals to 100", () => {
    expect(z.toJSONSchema(jdReportSchema)).toHaveProperty("properties");
    const report = jdReportSchema.parse(fullMarks());
    const marks = jdRubric.flatMap(group => [...report[group.id]]);
    expect(sumJdScores(marks)).toEqual({ current: 100, projected: 100 });
    report.skills[0].current = 21;
    expect(readJdReport(report)).toBeUndefined();
  });
  it("rejects a missing criterion and handles historical versions without scores", () => {
    const report = jdReportSchema.parse(fullMarks());
    report.impact.pop();
    expect(readJdReport(report)).toBeUndefined();
    expect(readJdReport(undefined)).toBeUndefined();
  });
});
