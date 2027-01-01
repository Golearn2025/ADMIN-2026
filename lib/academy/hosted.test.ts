import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACADEMY_VL_NEW_HOST,
  assertAcademyVlNewHost,
  isAcademyVlNewHostConfigured,
} from "./hosted-db";
import { isAcademyHostedRepositoryEnabled, isAcademySupabaseRepositoryEnabled } from "./gate";

describe("Academy hosted VL NEW persistence", () => {
  it("accepts only the authorised VL NEW host with a server-side service role", () => {
    const env = process.env as Record<string, string | undefined>;
    const previousUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const previousKey = env.SUPABASE_SERVICE_ROLE_KEY;
    env.NEXT_PUBLIC_SUPABASE_URL = `https://${ACADEMY_VL_NEW_HOST}`;
    env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
    assert.equal(isAcademyVlNewHostConfigured(), true);
    assertAcademyVlNewHost();
    env.NEXT_PUBLIC_SUPABASE_URL = "https://zbzfbloiodcfjxbrdynl.supabase.co";
    assert.equal(isAcademyVlNewHostConfigured(), false);
    assert.throws(() => assertAcademyVlNewHost());
    if (previousUrl === undefined) delete env.NEXT_PUBLIC_SUPABASE_URL;
    else env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete env.SUPABASE_SERVICE_ROLE_KEY;
    else env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  });

  it("keeps the historical snapshot repository off and enables hosted commands only for VL NEW in development", () => {
    const env = process.env as Record<string, string | undefined>;
    const previousUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const previousKey = env.SUPABASE_SERVICE_ROLE_KEY;
    const previousNode = env.NODE_ENV;
    const previousFlag = env.ACADEMY_LOCAL_DEV;
    const previousLocalDb = env.ACADEMY_LOCAL_DATABASE;
    env.NODE_ENV = "development";
    env.ACADEMY_LOCAL_DEV = "1";
    delete env.ACADEMY_LOCAL_DATABASE;
    env.NEXT_PUBLIC_SUPABASE_URL = `https://${ACADEMY_VL_NEW_HOST}`;
    env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
    assert.equal(isAcademySupabaseRepositoryEnabled(), false);
    assert.equal(isAcademyHostedRepositoryEnabled(), true);
    env.NODE_ENV = "production";
    assert.equal(isAcademyHostedRepositoryEnabled(), false);
    if (previousUrl === undefined) delete env.NEXT_PUBLIC_SUPABASE_URL;
    else env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete env.SUPABASE_SERVICE_ROLE_KEY;
    else env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
    if (previousNode === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNode;
    if (previousFlag === undefined) delete env.ACADEMY_LOCAL_DEV;
    else env.ACADEMY_LOCAL_DEV = previousFlag;
    if (previousLocalDb === undefined) delete env.ACADEMY_LOCAL_DATABASE;
    else env.ACADEMY_LOCAL_DATABASE = previousLocalDb;
  });
});
