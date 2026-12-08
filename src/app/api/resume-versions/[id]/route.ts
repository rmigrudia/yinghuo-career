import { z } from "zod";

import { parseJsonRequest } from "@/lib/api-request";
import { resumeContentInputSchema } from "@/lib/resume-content";
import { deleteResumeVersion, updateResumeVersion } from "@/lib/repository";

const resumeVersionSchema = z.object({
  expectedUpdatedAt: z.iso.datetime().optional(),
  name: z.string().optional(),
  summary: z.string().optional(),
  content: resumeContentInputSchema,
});

export async function PATCH(request: Request, context: RouteContext<"/api/resume-versions/[id]">) {
  const { id } = await context.params;
  const parsed = await parseJsonRequest(request, resumeVersionSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;
  let version;
  try {
    version = await updateResumeVersion({
      expectedUpdatedAt: body.expectedUpdatedAt,
      versionId: id,
      name: body.name,
      summary: body.summary,
      content: body.content,
    });
  } catch (error) {
    if (body.expectedUpdatedAt && error && typeof error === "object" && "code" in error && error.code === "P2025") {
      return Response.json({ message: "这份岗位版已更新，请刷新后查看最新版本。" }, { status: 409 });
    }
    throw error;
  }

  return Response.json({
    version: {
      id: version.id,
      resumeId: version.resumeId,
      jobId: version.jobId,
      name: version.name,
      summary: version.summary,
      content: version.content,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString(),
    },
  });
}

export async function DELETE(_request: Request, context: RouteContext<"/api/resume-versions/[id]">) {
  const { id } = await context.params;
  const result = await deleteResumeVersion(id);
  return Response.json({ ok: true, deletedIds: result.deletedIds });
}
