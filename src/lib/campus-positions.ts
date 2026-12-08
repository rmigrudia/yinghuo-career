import type { CampusRecord } from "./campus";

export const campusCities = ["广州", "深圳", "东莞", "佛山", "珠海", "惠州", "中山", "北京", "上海", "杭州", "成都", "武汉", "南京", "苏州", "西安", "重庆", "天津", "长沙", "合肥", "香港"] as const;

const roleEnd = /(?:工程师|实习生|管培生|培训生|研究员|分析师|设计师|技术员|测试员|运营|编辑|教师|护士|医师|药师|开发|测试|运维|助理|专员|主管|经理|代表|顾问|销售|会计|审计|出纳|采购|文员|岗(?:位)?)$/;
const ambiguousRole = /类岗位$|类岗$|等岗位?$|多岗位|若干|招聘(?:简章|公告|启事|信息|计划)|校招|届|详见|具体见|任职要求|岗位职责|专业不限|需求专业|工作地点|[:：/／]/;
const joinedRoles = /(?:工程师|实习生|管培生|研究员|分析师)(?!岗(?:位)?$).+/;
const streamerRole = /^(?:(?:带货|电商|游戏|直播|才艺|娱乐|品牌|旅游|短视频|珠宝|TK)\s*)*主播(?:达播|达人|娱乐)?(?:招聘|招募|实习生|助理|类|岗(?:位)?)?$/i;
const guardRole = /^(?:(?:校园|园区|物业|商场|酒店|小区|工厂|门岗|巡逻)\s*)*(?:保安|安保)(?:员|队长|实习生|岗(?:位)?)?$/;

export function isExcludedCampusPosition(title: string) {
  const name = title.trim().replace(/(?:[（(][^()（）]*[）)]\s*)+$/, "").trim();
  return streamerRole.test(name) || guardRole.test(name);
}

function splitOutsideParentheses(text: string) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if ("(（【[".includes(char)) depth++;
    if (")）】]".includes(char)) depth = Math.max(0, depth - 1);
    if (depth === 0 && "、，,；;\n|".includes(char)) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

export function noticePositionTitles(positions: string) {
  const lines = positions.trim().split(/\r?\n/);
  const labelled = lines.filter((line) => /^\s*(?:岗位|招聘岗位)[：:]/.test(line));
  const text = labelled.length
    ? labelled.map((line) => line.replace(/^\s*(?:岗位|招聘岗位)[：:]\s*/, "")).join("\n")
    : lines.length === 1 ? lines[0] : "";
  const titles = splitOutsideParentheses(text.split(/(?:需求专业|任职要求|岗位职责)[：:]/, 1)[0])
    .map((title) => title.trim())
    .filter((title) => {
      const base = title.replace(/[（(][^()（）]*[）)]$/, "").trim();
      return title.length >= 2 && title.length <= 65 && roleEnd.test(base) && !ambiguousRole.test(base)
        && !joinedRoles.test(base) && !isExcludedCampusPosition(title) && !/^[^\p{L}\p{N}]/u.test(base);
    });
  return [...new Set(titles)];
}

function singleNoticeCity(location: string) {
  const place = location.trim().replace(/^[\p{Script=Han}]{2,4}省(?=.{2,})/u, "");
  for (const city of campusCities) {
    if (!place.startsWith(city)) continue;
    const district = place.slice(city.length).replace(/^市/, "");
    if (!district || (/^[\p{Script=Han}]{1,5}[区县]$/u.test(district)
      && !/[省市或和]/.test(district) && !campusCities.some((name) => district.includes(name)))) return place;
  }
  return /^[\p{Script=Han}]{2,6}市$/u.test(place) && !/[省市区或和城]/.test(place.slice(0, -1)) ? place : "";
}

export type NoticePosition = CampusRecord & {
  fromNotice: { id: string; location: string };
};

export function positionsFromNotice(record: CampusRecord): NoticePosition[] {
  if (record.role) return [];
  const location = singleNoticeCity(record.location);
  return noticePositionTitles(record.positions).map((title) => ({
    ...record,
    id: `${record.id}:position:${stableTitleKey(title)}`,
    positions: title,
    location: singleNoticeCity(title.match(/[（(]([^（）()]*)[）)]$/)?.[1] ?? "") || location,
    recruitmentTypes: noticeRecruitmentTypes(title, record.recruitmentTypes),
    applyUrl: null,
    noticeUrl: record.noticeUrl ?? record.applyUrl,
    fromNotice: { id: record.id, location: record.location },
  }));
}

function noticeRecruitmentTypes(title: string, types: string[]) {
  if (title.includes("实习")) return ["实习"];
  if (/(?:校招|社招|全职|正式岗)/.test(title)) return types.filter((type) => !type.includes("实习"));
  return types.length === 1 ? types : [];
}

function stableTitleKey(title: string) {
  let id = 2166136261;
  for (const char of title) id = Math.imul(id ^ char.codePointAt(0)!, 16777619);
  return (id >>> 0).toString(36);
}
