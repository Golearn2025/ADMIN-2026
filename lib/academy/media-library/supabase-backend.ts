import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAcademyHostedRepositoryEnabled } from "../gate";
import { assertAcademyVlNewHost } from "../hosted-db";
import { isUuid } from "../identity";
import { nowIso } from "../ids";
import type { AcademyMediaCategoryRecord } from "./categories";
import { createHostedMediaLibrary, DuplicateError, MEDIA_BUCKET, type HostedMediaLibrary, type MediaBackend, type MediaRow, type UploadRow } from "./hosted";
import { bucketProblems, findBucket, mediaSchemaReady } from "./provision";

type DbError = { code?: string; message: string } | null;

function check<T>(result: { data: T; error: DbError }): T {
  if (result.error?.code === "23505") throw new DuplicateError(result.error.message);
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

type CategoryRow = { id: string; name: string; is_default: boolean; archived_at: string | null };
const toCategory = (r: CategoryRow): AcademyMediaCategoryRecord => ({ id: r.id, name: r.name, isDefault: r.is_default, archived: Boolean(r.archived_at) });
type StateRow = { media_id: string; category_id: string; archived_at: string | null };

export function createSupabaseMediaBackend(client: SupabaseClient): MediaBackend {
  const files = () => client.storage.from(MEDIA_BUCKET);
  const table = (name: string) => client.from(name);

  async function all<T>(name: string, org: string, order: string, ids?: { column: string; values: string[] }) {
    const rows: T[] = [];
    for (let from = 0; ; from += 500) {
      let query = table(name).select("*").eq("organization_id", org);
      if (ids) query = query.in(ids.column, ids.values);
      const page = check(await query.order(order).range(from, from + 499)) as T[];
      rows.push(...page);
      if (page.length < 500) return rows;
    }
  }

  return {
    async listCategories(org) {
      const rows = check(await table("academy_media_categories").select("*").eq("organization_id", org).order("sort_order").order("name"));
      return (rows as CategoryRow[]).map(toCategory);
    },
    async seedCategories(org) {
      check(await client.rpc("academy_seed_media_categories", { p_organization_id: org }));
    },
    async insertCategory(org, name, actor) {
      return toCategory(check(await table("academy_media_categories").insert({ organization_id: org, name, created_by: isUuid(actor) ? actor : null }).select("*").single())!);
    },
    async updateCategory(org, id, patch) {
      const update: Record<string, unknown> = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.archived !== undefined) update.archived_at = patch.archived ? nowIso() : null;
      return toCategory(check(await table("academy_media_categories").update(update).eq("organization_id", org).eq("id", id).select("*").single())!);
    },
    async listMedia(org, ids) {
      const [media, states] = await Promise.all([
        all<MediaRow>("academy_media", org, "id", ids && { column: "id", values: ids }),
        all<StateRow>("academy_media_library_state", org, "media_id", ids && { column: "media_id", values: ids }),
      ]);
      const byId = new Map(states.map((s) => [s.media_id, s]));
      return media
        .filter((m) => byId.has(m.id))
        .map((m) => ({ ...m, category_id: byId.get(m.id)!.category_id, archived_at: byId.get(m.id)!.archived_at }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async updateMedia(org, id, patch) {
      check(await table("academy_media").update(patch).eq("organization_id", org).eq("id", id));
    },
    async updateState(org, id, patch) {
      check(await table("academy_media_library_state").update(patch).eq("organization_id", org).eq("media_id", id));
    },
    async findUpload(org, by) {
      const query = table("academy_media_uploads").select("*").eq("organization_id", org);
      return check(await ("id" in by ? query.eq("id", by.id) : query.eq("idempotency_key", by.key)).maybeSingle()) as UploadRow | null;
    },
    async insertUpload(row) {
      const { created_at: _c, updated_at: _u, ...values } = row;
      return check(await table("academy_media_uploads").insert(values).select("*").single()) as UploadRow;
    },
    async updatePending(org, id, patch) {
      const rows = check(await table("academy_media_uploads").update(patch).eq("organization_id", org).eq("id", id).eq("status", "pending").select("id"));
      return (rows ?? []).length > 0;
    },
    async markCleaned(org, id) {
      check(await table("academy_media_uploads").update({ cleaned_at: nowIso() }).eq("organization_id", org).eq("id", id).eq("status", "abandoned"));
    },
    async listOpenUploads(org, before, limit) {
      return check(
        await table("academy_media_uploads").select("*").eq("organization_id", org)
          .or("status.eq.pending,and(status.eq.abandoned,cleaned_at.is.null)")
          .lt("updated_at", before).order("updated_at").limit(limit)
      ) as UploadRow[];
    },
    async finalize(org, id) {
      check(await client.rpc("academy_finalize_media_upload", { p_organization_id: org, p_upload_id: id }));
    },
    async audit(ctx, action, objectId) {
      check(await table("academy_audit").insert({
        organization_id: ctx.organizationId,
        actor_user_id: isUuid(ctx.actorUserId) ? ctx.actorUserId : null,
        action,
        object_type: action.startsWith("media.category") ? "media_category" : "media",
        object_id: objectId,
        metadata: { actor: ctx.actorUserId },
      }));
    },
    async putObject(path, bytes, contentType) {
      const { error } = await files().upload(path, bytes, { contentType, upsert: false, cacheControl: "3600" });
      if (!error) return "created";
      const { status, statusCode } = error as { status?: number; statusCode?: string };
      if (status === 409 || statusCode === "409" || /already exists|duplicate/i.test(error.message)) return "exists";
      throw new Error(error.message);
    },
    async listObjects(folder) {
      const { data, error } = await files().list(folder, { limit: 10 });
      if (error) throw new Error(error.message);
      return data.map((file) => file.name);
    },
    async getObject(path) {
      const { data, error } = await files().download(path);
      if (error) throw new Error(error.message);
      return Buffer.from(await data.arrayBuffer());
    },
    async removeObjects(paths) {
      const { error } = await files().remove(paths);
      if (error) throw new Error(error.message);
    },
    async sign(paths, seconds, download) {
      const { data, error } = await files().createSignedUrls(paths, seconds, download ? { download } : undefined);
      if (error) throw new Error(error.message);
      const urls: Record<string, string> = {};
      for (const item of data) if (item.path && item.signedUrl && !item.error) urls[item.path] = item.signedUrl;
      return urls;
    },
  };
}

let cached: { library: HostedMediaLibrary | null; until: number } | null = null;

/** Off unless explicitly enabled, the migration exists and the bucket is configured as approved. */
export async function getHostedMediaLibrary(): Promise<HostedMediaLibrary | null> {
  if (typeof window !== "undefined" || process.env.ACADEMY_MEDIA_STORAGE !== "1" || !isAcademyHostedRepositoryEnabled()) return null;
  if (cached && cached.until > Date.now()) return cached.library;
  let library: HostedMediaLibrary | null = null;
  try {
    assertAcademyVlNewHost();
    const client = createAdminClient();
    if (client && (await mediaSchemaReady(client))) {
      const bucket = await findBucket(client);
      if (bucket && !bucketProblems(bucket).length) library = createHostedMediaLibrary(createSupabaseMediaBackend(client));
    }
  } catch {
    library = null;
  }
  cached = { library, until: Date.now() + (library ? 300_000 : 30_000) };
  return library;
}
