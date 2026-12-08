// Modified for the Roxy Career web edition.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { campusDatasetSchema } from "./campus-dataset.mjs";
import { campusDeadline, campusPostingLinks, campusQuerySchema, chinaDate, queryCampus, type CampusDataset, type CampusRecord } from "./campus";
import { GET } from "@/app/api/campus/route";
import { searchCampus } from "@/lib/agent/campus-tools";

vi.mock("node:fs/promises", () => ({ readFile: vi.fn(), stat: vi.fn() }));

const record: CampusRecord = {
  id: "example-1", company: "示例科技", companyType: "民企", industry: "互联网",
  recruitmentTypes: ["秋招", "实习"], targets: ["2027届", "2026届"], location: "北京苏州",
  positions: "Software Engineer 软件工程师", updatedAt: "2026-09-11", deadlineRaw: "2026-09-14",
  deadlineDate: "2026-09-14", applyUrl: "https://example.com/apply", noticeUrl: null,
  exams: ["需要笔试"], reviewNote: "", sourceRows: "2",
};
const dataset: CampusDataset = { schemaVersion: 1, sourceName: "Synthetic test data", preparedAt: "2026-09-14", records: [record] };
const query = (input = {}) => campusQuerySchema.parse(input);

it("checks a candidate file before replacement and identifies the invalid fields", () => {
  const directory = mkdtempSync(join(tmpdir(), "campus-check-"));
  const file = join(directory, "candidate.json");
  const check = (data: CampusDataset) => {
    writeFileSync(file, JSON.stringify(data));
    const result = spawnSync(process.execPath, ["scripts/check-campus.mjs", file], { encoding: "utf8" });
    if (result.error) throw result.error;
    return result;
  };

  try {
    const valid = check(dataset);
    expect(valid.status).toBe(0);
    expect(valid.stdout).toContain("2026-09-14");
    const invalid = check({ ...dataset, records: [record, { ...record, deadlineDate: "2026-11-31" }] });
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toContain("Record 2 · deadlineDate: Invalid ISO date");
    expect(invalid.stderr).toContain("Record 2 · id: Duplicate ID. First used in record 1.");
  } finally {
    rmSync(file, { force: true });
    rmdirSync(directory);
  }
});

describe("campus catalog", () => {
  it("ships valid recruitment data without an original source URL", () => {
    const published = JSON.parse(readFileSync(new URL("../../data/campus/current.json", import.meta.url), "utf8"));
    expect(published).not.toHaveProperty("sourceUrl");
    expect(campusDatasetSchema.parse(published).records.length).toBeGreaterThan(0);
  });

  it.each([
    "https://example.com/",
    "https://example.com/?utm_source=catalog",
    "https://example.com/zh-cn/campus/jobs/",
    "https://example.com/#/job/list",
  ])("prefers the original notice over the generic application page %s", (applyUrl) => {
    const noticeUrl = "https://example.com/notice/123";
    expect(campusPostingLinks({ applyUrl, noticeUrl })).toEqual({ applyUrl: null, noticeUrl, applicationNeedsReview: true });
  });

  it.each([
    "https://example.com/apply",
    "https://example.com/jobs/AB",
    "https://example.com/jobs?jobId=3912",
    "https://example.com/#/jobs?position_id=3912",
    "https://app.mokahr.com/campus-recruitment/vertiv/118713#/job/123",
    "https://app.mokahr.com/campus-recruitment/vertiv/118713#/jobs?jobId=123",
  ])("keeps an application form or an address with a posting identifier: %s", (applyUrl) => {
    expect(campusPostingLinks({ applyUrl, noticeUrl: applyUrl })).toEqual({ applyUrl, noticeUrl: null, applicationNeedsReview: false });
  });

  it("labels WeChat articles as announcements and leaves homepages without a confirmed action", () => {
    const article = "https://mp.weixin.qq.com/s/example";
    expect(campusPostingLinks({ applyUrl: article, noticeUrl: null })).toEqual({ applyUrl: null, noticeUrl: article, applicationNeedsReview: false });
    expect(campusPostingLinks({ applyUrl: "https://example.com/", noticeUrl: "https://example.com/home" })).toEqual({ applyUrl: null, noticeUrl: null, applicationNeedsReview: true });
  });

  it.each([
    "https://app.mokahr.com/campus-recruitment/vertiv/118713",
    "https://app.mokahr.com/campus-recruitment/vertiv/118713?locale=zh-CN#/jobs?page=1&anchorName=jobsList",
    "https://app.mokahr.com/m/campus-recruitment/vertiv/118713?locale=zh-CN#/home",
  ])("preserves an employer recruitment portal alongside the WeChat article: %s", (recruitmentPortalUrl) => {
    const noticeUrl = "https://mp.weixin.qq.com/s/example";
    const announcement = { ...record, positions: "固件实习生", applyUrl: recruitmentPortalUrl, noticeUrl };
    const company = queryCampus({ ...dataset, records: [announcement] }, query({ view: "company" })).records[0];
    const position = queryCampus({ ...dataset, records: [announcement] }, query({ view: "position" })).records[0];
    const links = { applyUrl: null, recruitmentPortalUrl, noticeUrl, applicationNeedsReview: false };
    expect(campusPostingLinks(company)).toEqual(links);
    expect(campusPostingLinks(position)).toEqual(links);
  });

  it("excludes streaming and security guard jobs while preserving technical positions from mixed announcements", () => {
    const role = { responsibilities: "示例职责。", requirements: "示例要求。", verifiedAt: "2026-11-21" };
    const data = { ...dataset, records: [
      { ...record, id: "streamer", positions: "带货主播实习生", role },
      { ...record, id: "guard", positions: "物业保安岗（夜班）", role },
      { ...record, id: "mixed", positions: "岗位：品牌主播岗、安保岗、环保安全工程师、直播运营实习生" },
    ] };
    expect(queryCampus(data, query({ view: "position" })).records.map(({ positions }) => positions).sort())
      .toEqual(["环保安全工程师", "直播运营实习生"].sort());
    expect(queryCampus(data, query({ view: "company" })).records.map(({ id }) => id)).toEqual(["mixed"]);
    expect(queryCampus(data, query({ recordId: "guard" })).selectedRecord).toBeNull();
  });

  it("sorts dates in both directions with unknown dates last and filters deadline states", () => {
    const data = { ...dataset, records: [
      { ...record, id: "unknown", company: "unknown", deadlineDate: null, deadlineRaw: "尽快投递", updatedAt: null },
      { ...record, id: "later", company: "later", deadlineDate: "2026-10-01", updatedAt: "2026-09-12" },
      { ...record, id: "earlier", company: "earlier", deadlineDate: "2026-09-13" },
      { ...record, id: "invalid", company: "invalid", deadlineDate: null, deadlineRaw: "2026-11-31" },
    ] };
    const ids = (input: object) => queryCampus(data, query(input), "2026-09-14").records.map((item) => item.id);
    expect(ids({ sort: "deadline_asc" })).toEqual(["earlier", "later", "invalid", "unknown"]);
    expect(ids({ sort: "deadline_desc" })).toEqual(["later", "earlier", "invalid", "unknown"]);
    expect(ids({ sort: "updated_asc" }).at(-1)).toBe("unknown");
    expect(ids({ sort: "updated_desc" })[0]).toBe("later");
    expect(ids({ deadline: "dated", sort: "deadline_asc" })).toEqual(["later"]);
    expect(ids({ deadline: "expired" })).toEqual(["earlier"]);
    expect(ids({ deadline: "unspecified" })).toEqual(["unknown"]);
    expect(ids({ deadline: "invalid" })).toEqual(["invalid"]);
    expect(campusQuerySchema.safeParse({ sort: "bad" }).success).toBe(false);
    expect(campusQuerySchema.safeParse({ deadline: "open" }).success).toBe(false);
  });

  it("matches all keywords and exact multi-value filters without confusing early recruitment", () => {
    const data = { ...dataset, records: [record, { ...record, id: "early", recruitmentTypes: ["秋招提前批"] }] };
    expect(queryCampus(data, query({ q: "示例 SOFTWARE", recruitmentType: "秋招", target: "2027届", location: "苏州", exam: "需要笔试", industry: "互联网", companyType: "民企" })).records.map((item) => item.id)).toEqual(["example-1"]);
    expect(queryCampus(data, query({ q: "示例 销售" })).total).toBe(0);
    expect(queryCampus(data, query({ companyType: "外企" })).total).toBe(0);
    expect(queryCampus(data, query({ target: "2028届" })).total).toBe(0);
    expect(queryCampus(data, query()).facets.recruitmentType).toHaveLength(3);
  });

  it("filters job directions by position and leaves major-only matches untagged", () => {
    const data = { ...dataset, records: [
      { ...record, id: "embedded-role", location: "深圳市", positions: "2027届校招\n岗位：嵌入式软件工程师、硬件测试工程师\n需求专业：财务管理" },
      { ...record, id: "finance-role", location: "广州市", positions: "技术集团秋招\n岗位：财务管培生\n需求专业：电子信息、嵌入式技术" },
      { ...record, id: "general", location: "深圳市", company: "示例芯片设计公司", positions: "示例芯片设计公司2027届校招\n专业要求：嵌入式技术" },
    ] };
    const result = queryCampus(data, query({ location: "深圳", jobTag: "embedded" }));
    expect(result.records.map(({ id }) => id)).toEqual(["embedded-role"]);
    expect(result.records[0].jobTags).toEqual(["embedded", "hardware", "software", "qualityTesting"]);
    expect(result.facets.jobTag).toContain("finance");
    expect(queryCampus(data, query({ recordId: "general" })).selectedRecord?.jobTags).toEqual([]);
  });

  it("treats a typed company type as a filter without assigning cities to multi-city postings", () => {
    const data = { ...dataset, records: [
      { ...record, id: "local", company: "示例科技", companyType: "外企", location: "广州", positions: "电商运营" },
      { ...record, id: "multi", company: "跨城科技", companyType: "外企", location: "广州、上海", positions: "产品经理" },
      { ...record, id: "other-type", company: "其他科技", companyType: "民企", location: "广州", positions: "运营实习生（服务外企）" },
    ] };
    const keyword = queryCampus(data, query({ view: "position", q: "广州＋外企" }));
    const filtered = queryCampus(data, query({ view: "position", location: "广州", companyType: "外企" }));
    expect(keyword.records.map(({ positions }) => positions)).toEqual(["电商运营"]);
    expect(keyword.records).toEqual(filtered.records);
    expect(keyword.noticeCompanyCount).toBe(2);
    expect(queryCampus(data, query({ view: "company", q: "广州＋外企" })).records.map(({ id }) => id)).toEqual(["local", "multi"]);
  });

  it("keeps company notices grouped and only returns verified local roles in position view", () => {
    const role = { responsibilities: "维护软件", requirements: "会使用 C++", verifiedAt: "2026-11-21" };
    const data = { ...dataset, records: [
      { ...record, id: "guangzhou", positions: "C++ 软件实习生", location: "广州", role },
      { ...record, id: "notice", positions: "技术、产品", location: "广州深圳" },
      { ...record, id: "shenzhen", positions: "产品实习生", location: "深圳", role },
      { ...record, id: "c-only", company: "测试企业", positions: "C 软件实习生", location: "广州", role },
    ] };
    const positions = queryCampus(data, query({ view: "position", q: "广州＋实习 C++" }));
    expect(positions.records.map(({ id }) => id)).toEqual(["guangzhou"]);
    const companies = queryCampus(data, query({ view: "company", q: "广州+实习" }));
    expect(companies.total).toBe(2);
    expect(companies.companyNotices.guangzhou?.map(({ id }) => id)).toEqual(["guangzhou", "notice"]);
    expect(queryCampus(data, query({ view: "position", recordId: "notice" })).selectedRecord?.id).toBe("notice");
  });

  it("finds Guangzhou embedded internships from typed directions or the hardware filter", () => {
    const role = { responsibilities: "调试 MCU 固件。", requirements: "熟悉 C++。", verifiedAt: "2026-11-21" };
    const data = { ...dataset, records: [
      { ...record, id: "embedded", positions: "嵌入式实习生", location: "广州", role },
      { ...record, id: "robotics", positions: "机器人开发实习生", location: "广州", role },
      { ...record, id: "hardware", positions: "PCB 实习生", location: "广州", role: { ...role, responsibilities: "绘制原理图。" } },
      { ...record, id: "notice", positions: "嵌入式招聘", location: "广州深圳" },
      { ...record, id: "unrelated", positions: "文员实习生", location: "广州", role: { ...role, responsibilities: "整理资料。", requirements: "嵌入式专业优先。" } },
      { ...record, id: "shenzhen", positions: "嵌入式实习生", location: "深圳", role },
    ] };
    const embedded = queryCampus(data, query({ view: "position", q: "广州＋实习＋嵌入式与固件" }));
    expect(embedded.records.map(({ id }) => id)).toEqual(["embedded", "robotics"]);
    expect(embedded.noticeCompanyCount).toBe(1);
    const hardware = queryCampus(data, query({ view: "position", location: "广州", recruitmentType: "实习", jobTag: "hardware" }));
    expect(hardware.records.map(({ id }) => id)).toEqual(["embedded", "hardware", "robotics"]);
    expect(hardware.records[0].jobTags).toContain("embedded");
    expect(hardware.records[0].jobTags).not.toContain("hardware");
  });

  it("indexes named positions without JDs without borrowing a city's or role's metadata", () => {
    const role = { responsibilities: "编写固件。", requirements: "熟悉 C 语言。", verifiedAt: "2026-11-21" };
    const data = { ...dataset, records: [
      { ...record, id: "named", location: "广州市", recruitmentTypes: ["实习"],
        positions: "招聘公告\n岗位：内容运营实习生（选题、写作）、嵌入式实习生、综合类岗位\n需求专业：电子信息、新闻传播" },
      { ...record, id: "duplicate", location: "广州市", recruitmentTypes: ["实习"], positions: "嵌入式实习生" },
      { ...record, id: "multi", company: "广州示例公司", location: "北京、广州", recruitmentTypes: ["实习", "秋招"],
        positions: "岗位：硬件工程师、测试实习生（北京）、数据实习生" },
      { ...record, id: "joined", location: "广州", recruitmentTypes: ["实习"], positions: "技术研发实习生新媒体编辑实习生" },
      { ...record, id: "wrong-type", location: "广州", recruitmentTypes: ["实习"], positions: "销售顾问（校招）" },
      { ...record, id: "verified", location: "广州", recruitmentTypes: ["实习"], positions: "固件实习生", role },
    ] };
    const results = queryCampus(data, query({ view: "position", q: "广州＋实习" }));
    expect(results.records.map(({ positions }) => positions).sort())
      .toEqual(["内容运营实习生（选题、写作）", "嵌入式实习生", "固件实习生"].sort());
    expect(results.positionWithJdCount).toBe(1);
    expect(results.records.find((item) => item.fromNotice)?.applyUrl).toBeNull();
    expect(queryCampus(data, query({ view: "position", q: "北京＋实习" })).records.map(({ positions }) => positions)).toEqual(["测试实习生（北京）"]);
    const multi = queryCampus(data, query({ view: "position", q: "硬件工程师" })).records[0];
    expect(multi.location).toBe("");
    expect(multi.recruitmentTypes).toEqual([]);
    expect(multi.fromNotice?.location).toBe("北京、广州");
    expect(queryCampus(data, query({ view: "position", q: "广州＋实习", jdOnly: "1" })).records.map(({ id }) => id)).toEqual(["verified"]);
  });

  it("paginates deterministically without mutating data, and clamps out-of-range pages", () => {
    const data = { ...dataset, records: Array.from({ length: 41 }, (_, i) => ({ ...record, id: String(i).padStart(3, "0"), company: String(i).padStart(3, "0"), updatedAt: i === 40 ? "2026-09-12" : record.updatedAt })) };
    const first = queryCampus(data, query());
    const second = queryCampus(data, query({ page: 2 }));
    expect(first.records[0].id).toBe("040");
    expect(first.records).toHaveLength(20);
    expect(second.records).toHaveLength(20);
    expect(new Set([...first.records, ...second.records].map((item) => item.id)).size).toBe(40);
    expect(queryCampus(data, query({ page: 999 })).page).toBe(3);
    expect(data.records[0].id).toBe("000");
    expect(queryCampus(null, query()).source).toBeNull();
  });

  it("uses the China calendar day and never treats vague or invalid dates as open recruitment", () => {
    expect(chinaDate(new Date("2026-09-13T16:00:00Z"))).toBe("2026-09-14");
    expect(campusDeadline(record, "2026-09-14")).toBe("dated");
    expect(campusDeadline(record, "2026-09-15")).toBe("expired");
    expect(campusDeadline({ deadlineDate: null, deadlineRaw: "尽快投递" }, "2026-09-14")).toBe("unspecified");
    expect(campusDeadline({ deadlineDate: null, deadlineRaw: "2026-11-31" }, "2026-09-14")).toBe("invalid");
  });

  it("reads a linked record independently of the current filters and page", () => {
    const result = queryCampus(dataset, query({ recordId: record.id, q: "不存在", page: 999 }));
    expect(result.records).toEqual([]);
    expect(result.selectedRecord).toEqual({ ...record, jobTags: ["software"] });
    expect(queryCampus(dataset, query({ recordId: "missing" })).selectedRecord).toBeNull();
    expect(campusQuerySchema.safeParse({ recordId: " " }).success).toBe(false);
  });

  it("rejects unsafe URLs, impossible normalized dates, duplicate IDs and invalid queries", () => {
    for (const applyUrl of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,test", "//example.com"]) {
      expect(campusDatasetSchema.safeParse({ ...dataset, records: [{ ...record, applyUrl }] }).success).toBe(false);
    }
    expect(campusDatasetSchema.safeParse({ ...dataset, records: [{ ...record, deadlineDate: "2026-11-31" }] }).success).toBe(false);
    expect(campusDatasetSchema.safeParse({ ...dataset, records: [record, record] }).success).toBe(false);
    for (const input of [{ page: 0 }, { page: 1.5 }, { page: "NaN" }, { q: "a".repeat(121) }]) expect(campusQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe("read-only campus API", () => {
  let stamp = 0;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(stat).mockResolvedValue({ size: 2000, mtimeMs: ++stamp } as Awaited<ReturnType<typeof stat>>);
    vi.mocked(readFile).mockResolvedValue(JSON.stringify(dataset));
  });

  it("returns paged data and rejects malformed requests before reading a file", async () => {
    const bad = await GET(new Request("http://localhost/api/campus?page=-1"));
    expect(bad.status).toBe(400);
    expect(stat).not.toHaveBeenCalled();
    const response = await GET(new Request("http://localhost/api/campus?q=SOFTWARE"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.records[0].id).toBe(record.id);
    expect(body.source).not.toHaveProperty("url");
  });

  it("distinguishes a missing dataset from a corrupt or unreadable one and recovers on retry", async () => {
    vi.mocked(stat).mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));
    const empty = await GET(new Request("http://localhost/api/campus"));
    expect(empty.status).toBe(200);
    expect((await empty.json()).source).toBeNull();
    vi.mocked(readFile).mockResolvedValueOnce("broken JSON");
    expect((await GET(new Request("http://localhost/api/campus"))).status).toBe(503);
    expect((await GET(new Request("http://localhost/api/campus"))).status).toBe(200);
    vi.mocked(stat).mockRejectedValueOnce(Object.assign(new Error("denied"), { code: "EACCES" }));
    expect((await GET(new Request("http://localhost/api/campus"))).status).toBe(503);
  });

  it("shares cached data between the API and Agent and exposes only recruitment fields to the Agent", async () => {
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ ...dataset, sourceUrl: "https://internal-source.example" }));
    const response = await GET(new Request(`http://localhost/api/campus?recordId=${record.id}`));
    expect((await response.json()).selectedRecord.id).toBe(record.id);
    const result = await searchCampus({ recordId: record.id, q: "ignored" }, "2026-09-15");
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: "ok", total: 1, hasMore: false });
    expect(result.records[0]).toMatchObject({ id: record.id, positions: record.positions, deadlineStatus: "expired", applyUrl: record.applyUrl });
    expect(new URL(result.records[0].href, "http://localhost").searchParams.get("recordId")).toBe(record.id);
    expect(result.records[0]).not.toHaveProperty("sourceRows");
    expect(JSON.stringify(result)).not.toMatch(/sourceUrl|sourceName|preparedAt|internal-source/);
  });

  it("gives the Agent the original announcement when the application URL is a homepage", async () => {
    const noticeUrl = "https://example.com/notice/123";
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ ...dataset, records: [{ ...record, applyUrl: "https://example.com/", noticeUrl }] }));
    const result = await searchCampus({ recordId: record.id });
    expect(result.records[0]).toMatchObject({ applyUrl: null, noticeUrl, applicationNeedsReview: true });
  });

  it("returns all sections of a long job description alongside existing two-section descriptions", async () => {
    const role = { responsibilities: "测试设备。", requirements: "掌握 C 语言。", verifiedAt: "2026-11-21" };
    const detailed = {
      ...role,
      overview: "工程设备研发。",
      highlights: "参与现场调试。",
      responsibilities: "测试设备并跟进改进。\n".repeat(400).trim(),
      preferredQualifications: "具备 EMC 调试经验。",
      benefits: "可提供住宿。",
      applicationDetails: "每周到岗 5 天。",
    };
    const records = [{ ...record, role: detailed }, { ...record, id: "legacy", role }];
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ ...dataset, records }));
    const response = await GET(new Request(`http://localhost/api/campus?recordId=${record.id}`));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.selectedRecord.role).toEqual(detailed);
    expect(result.records.find((entry: CampusRecord) => entry.id === "legacy").role).toEqual(role);
  });

  it("paginates Agent summaries across all matches and reads full positions on demand", async () => {
    const longPositions = "软件开发".repeat(200);
    const records = Array.from({ length: 7 }, (_, i) => ({ ...record, id: `record-${i}`, positions: longPositions }));
    vi.mocked(readFile).mockResolvedValue(JSON.stringify({ ...dataset, records }));
    const first = await searchCampus({ q: "软件", target: "2027届", recruitmentType: "秋招" });
    const second = await searchCampus({ q: "软件", target: "2027届", recruitmentType: "秋招", page: 2 });
    expect(first).toMatchObject({ total: 7, page: 1, pages: 2, hasMore: true });
    expect(first.records).toHaveLength(5);
    expect(second.records).toHaveLength(2);
    expect(second.hasMore).toBe(false);
    expect(new Set([...first.records, ...second.records].map((item) => item.id)).size).toBe(7);
    expect(first.records[0]).toMatchObject({ positionsTruncated: true, positions: longPositions.slice(0, 400) });
    expect(first.records[0]).not.toHaveProperty("applyUrl");
    expect((await searchCampus({ recordId: "record-0" })).records[0].positions).toBe(longPositions);
    expect((await searchCampus({ target: "2028届" })).total).toBe(0);
    expect((await searchCampus({ target: "2028届" })).facets?.target).toContain("2027届");
  });

  it("distinguishes Agent no-match, missing ID, missing data and read errors, and validates before IO", async () => {
    await expect(searchCampus({ page: 0 })).rejects.toThrow();
    expect(stat).not.toHaveBeenCalled();
    expect(await searchCampus({ q: "不存在" })).toMatchObject({ status: "ok", total: 0 });
    expect(await searchCampus({ recordId: "missing" })).toMatchObject({ status: "not_found", total: 0 });
    vi.mocked(stat).mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));
    expect(await searchCampus({})).toMatchObject({ status: "no_dataset", total: 0 });
    vi.mocked(readFile).mockResolvedValueOnce("corrupt");
    await expect(searchCampus({})).rejects.toThrow("CAMPUS_DATA_UNAVAILABLE");
    expect(await searchCampus({})).toMatchObject({ status: "ok", total: 1 });
  });
});
