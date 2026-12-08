import { z } from "zod";

export const jdRubric = [
  { id: "skills", zh: "核心技能与硬性条件", en: "Skills and requirements", criteria: [
    ["核心技术与方法", "Core techniques", 20], ["工具与语言", "Tools and languages", 8], ["学历、资质与可用时间", "Eligibility and availability", 7],
  ] },
  { id: "experience", zh: "项目与实习相关性", en: "Relevant experience", criteria: [
    ["业务场景与交付物", "Context and deliverables", 15], ["方法与实施深度", "Depth of execution", 12], ["个人职责与主导度", "Ownership", 8],
  ] },
  { id: "impact", zh: "成果量化与业务影响", en: "Results and impact", criteria: [
    ["指标、规模与口径", "Metrics and scale", 8], ["交付产生的实际价值", "Demonstrated value", 7],
  ] },
  { id: "wording", zh: "JD 关键词与专业表达", en: "Keywords and clarity", criteria: [
    ["岗位术语与证据对应", "Terms supported by evidence", 7], ["动作与结果清晰度", "Action and result clarity", 5], ["栏目与要点可读性", "Scannable structure", 3],
  ] },
] as const;

const explanation = z.string().trim().min(1).max(600);
function criterion(max: number) {
  const points = z.number().int().min(0).max(max);
  return z.object({ current: points, projected: points, reason: explanation });
}
function dimension(limits: readonly (readonly [string, string, number])[]) {
  // Tuples fix the order, number and ceiling of the individual marks.
  const [first, second, third] = limits;
  return third
    ? z.tuple([criterion(first[2]), criterion(second[2]), criterion(third[2])])
    : z.tuple([criterion(first[2]), criterion(second[2])]);
}
export const jdReportSchema = z.object({
  basis: z.enum(["jd", "role"]),
  positioning: explanation,
  skills: dimension(jdRubric[0].criteria),
  experience: dimension(jdRubric[1].criteria),
  impact: dimension(jdRubric[2].criteria),
  wording: dimension(jdRubric[3].criteria),
  matched: z.array(explanation).max(12),
  missing: z.array(explanation).max(12),
  actions: z.array(z.object({
    priority: z.enum(["P0", "P1", "P2"]),
    location: explanation,
    problem: explanation,
    direction: explanation,
    needsInput: z.boolean(),
  })).max(12),
});
export type JdReport = z.infer<typeof jdReportSchema>;

export function readJdReport(value: unknown): JdReport | undefined {
  const parsed = jdReportSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function sumJdScores(marks: { current: number; projected: number }[]) {
  return marks.reduce((total, mark) => ({
    current: total.current + mark.current, projected: total.projected + mark.projected,
  }), { current: 0, projected: 0 });
}

export const jdScoringInstructions = [
  "先评原文，再按同一标准评本次完整改写稿，将评分和修改清单放在 meta.jdReport。basis 为 jd；仅岗位名时为 role，采用行业通用标准。",
  ...jdRubric.map(group => group.id + " 按顺序评分：" + group.criteria.map(([name,,max]) => name + " " + max + " 分").join("、")),
  "每个子项给整数 current 和 projected。无相关证据 0 分；可迁移或仅列名约一半；直接证据但覆盖不完整约四分之三；具体证据覆盖该项要求给满分。同一子项多项要求按覆盖程度折算。JD 未设学历等硬门槛时该子项给满并注明未设门槛。只有岗位名时不得推定雇主的学历和到岗限制。",
  "每个 reason 点明岗位要求、原简历中具体条目或原句、扣分原因和可补的证据；改写能提分时说明改写稿如何支持加分。未补充的新技能、日期、业绩数字和待确认占位均不得计入预期得分，单纯换动词不能增加技能、经历或业绩分。",
  "matched 列实际具备证据的要求及原文出处，missing 列未体现要求。positioning 一句话概括岗位定位。actions 给出真实存在的扣分点，按 P0 必改、P1 建议改、P2 加分项排序。location 精确到板块、条目名及第几条；problem 和 direction 明确原句问题、对应岗位要求和改法。需本人补充指标或硬技能时 needsInput=true，其余建议在 resume 中落实。满分可无建议。",
].join("\n");
