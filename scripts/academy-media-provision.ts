/**
 * Provisions the private academy-media bucket through the Supabase Storage API.
 * Dry run by default. See docs/vantage-academy/proposed-sql/004-academy-media-storage-provisioning.md.
 */
import { createAdminClient } from "../lib/supabase/admin";
import { ACADEMY_VL_NEW_PROJECT_REF, assertAcademyVlNewHost } from "../lib/academy/hosted-db";
import { provisionAcademyBucket } from "../lib/academy/media-library/provision";

async function main() {
  const apply = process.argv.includes("--apply");
  if (apply && !process.argv.includes(`--confirm=${ACADEMY_VL_NEW_PROJECT_REF}`)) {
    throw new Error(`--apply requires --confirm=${ACADEMY_VL_NEW_PROJECT_REF}`);
  }
  assertAcademyVlNewHost();
  const client = createAdminClient();
  if (!client) throw new Error("Supabase server credentials are missing.");
  console.log(JSON.stringify(await provisionAcademyBucket(client, apply), null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
