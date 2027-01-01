import type { SupabaseClient } from "@supabase/supabase-js";
import { ACADEMY_MEDIA_MAX_BYTES } from "./framing";

export const ACADEMY_BUCKET_ID = "academy-media";
export const ACADEMY_BUCKET_CONFIG = {
  public: false,
  fileSizeLimit: ACADEMY_MEDIA_MAX_BYTES,
  allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/heic"],
};

type Bucket = { public: boolean; file_size_limit?: number | null; allowed_mime_types?: string[] | null };

export function bucketProblems(bucket: Bucket): string[] {
  const problems: string[] = [];
  if (bucket.public !== false) problems.push("bucket is public");
  if (Number(bucket.file_size_limit) !== ACADEMY_BUCKET_CONFIG.fileSizeLimit) problems.push("unexpected file size limit");
  if ([...(bucket.allowed_mime_types ?? [])].sort().join() !== [...ACADEMY_BUCKET_CONFIG.allowedMimeTypes].sort().join()) {
    problems.push("unexpected allowed file types");
  }
  return problems;
}

export async function mediaSchemaReady(client: SupabaseClient) {
  const checks = await Promise.all([
    client.from("academy_media_uploads").select("id").limit(1),
    client.from("academy_media_categories").select("id").limit(1),
    client.from("academy_media_library_state").select("media_id").limit(1),
    client.from("academy_media").select("display_key").limit(1),
    client.from("academy_lessons").select("media_focal_x").limit(1),
    client.from("academy_course_versions").select("cover_focal_x").limit(1),
  ]);
  return checks.every((check) => !check.error);
}

/** Returns the bucket, null when absent, and throws on any other failure. */
export async function findBucket(client: SupabaseClient): Promise<Bucket | null> {
  const { data, error } = await client.storage.listBuckets();
  if (error) throw new Error(`Could not list buckets: ${error.message}`);
  return data.find((bucket) => bucket.id === ACADEMY_BUCKET_ID) ?? null;
}

export async function provisionAcademyBucket(client: SupabaseClient, apply: boolean) {
  if (!(await mediaSchemaReady(client))) throw new Error("Apply 004-academy-media-library.sql before creating the bucket.");
  let bucket = await findBucket(client);
  let created = false;
  if (!bucket) {
    if (!apply) return { status: "would-create" as const, config: ACADEMY_BUCKET_CONFIG };
    const { error } = await client.storage.createBucket(ACADEMY_BUCKET_ID, ACADEMY_BUCKET_CONFIG);
    if (error) throw new Error(`Bucket creation failed: ${error.message}`);
    created = true;
    bucket = await findBucket(client);
    if (!bucket) throw new Error("The bucket was not found after creation.");
  }
  const problems = bucketProblems(bucket);
  // An existing bucket is never changed automatically.
  if (problems.length) throw new Error(`Bucket ${ACADEMY_BUCKET_ID} needs review: ${problems.join(", ")}.`);
  return { status: created ? ("created" as const) : ("ready" as const), config: ACADEMY_BUCKET_CONFIG };
}
