import { z } from "zod";

const bookmarkKey = "yinghuo-career.campus-jd.v1";
export const campusJdLimit = 45_000;

const campusJdSchema = z.object({
  id: z.string().min(1).max(500),
  company: z.string().trim().min(1).max(150),
  title: z.string().trim().min(1).max(150),
  location: z.string().max(150),
  url: z.url({ protocol: /^https?$/ }).max(4000).nullable(),
  text: z.string().trim().min(1).max(campusJdLimit),
});

export type CampusJd = z.infer<typeof campusJdSchema>;

export function matchTextForCampusJd(jd: CampusJd) {
  return [
    `${jd.company} · ${jd.title}`,
    jd.location,
    "",
    jd.text,
  ].join("\n");
}

export function readCampusJds(): CampusJd[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(bookmarkKey) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return stored.flatMap((item) => {
      const result = campusJdSchema.safeParse(item);
      return result.success ? [result.data] : [];
    });
  } catch {
    return [];
  }
}

export function updateCampusJd(jd: CampusJd, remove = false) {
  const saved = readCampusJds().filter((item) => item.id !== jd.id);
  if (!remove) saved.unshift(campusJdSchema.parse(jd));
  window.localStorage.setItem(bookmarkKey, JSON.stringify(saved));
  return saved;
}
