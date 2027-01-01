import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAcademyHostedRepositoryEnabled,
  isAcademyLocalDatabaseEnabled,
  isAcademyLocalEnabled,
  isAcademySupabaseRepositoryEnabled,
} from "./gate";
import { assertSafeAcademyDatabaseUrl } from "./local-db";
import { createExternalLearner, listLearners } from "./services/learners";
import { completePreviewLesson, getPreviewCourse, getPreviewLesson } from "./services/preview";
import { createMemoryAcademyRepository } from "./repository/memory";
import { getAcademyRepository, setAcademyRepositoryForTests } from "./repository";
import { DEMO_COURSE_ID } from "./content/demo-course";

describe("Academy local database safety", () => {
  it("accepts a disposable localhost URL", () => {
    const config = assertSafeAcademyDatabaseUrl("postgresql://academy_2b@127.0.0.1:55435/academy_2b");
    assert.equal(config.host, "127.0.0.1");
    assert.equal(config.database, "academy_2b");
  });

  it("refuses hosted, production, and VL NEW database URLs", () => {
    assert.throws(() => assertSafeAcademyDatabaseUrl("postgresql://postgres@db.supabase.co:5432/postgres"));
    assert.throws(() =>
      assertSafeAcademyDatabaseUrl("postgresql://postgres@ruskhucrvjvuuzwlboqn.supabase.co:5432/postgres")
    );
    assert.throws(() => assertSafeAcademyDatabaseUrl("postgresql://academy@db.example.com:5432/academy"));
  });

  it("keeps database persistence and the historical Supabase snapshot repository off by default", () => {
    const env = process.env as Record<string, string | undefined>;
    const previousLocal = env.ACADEMY_LOCAL_DATABASE;
    const previousRepo = env.ACADEMY_SUPABASE_REPOSITORY;
    const previousApproval = env.ACADEMY_MIGRATION_APPROVED;
    delete env.ACADEMY_LOCAL_DATABASE;
    env.ACADEMY_SUPABASE_REPOSITORY = "1";
    env.ACADEMY_MIGRATION_APPROVED = "1";
    assert.equal(isAcademyLocalDatabaseEnabled(), false);
    assert.equal(isAcademySupabaseRepositoryEnabled(), false);
    if (previousLocal === undefined) delete env.ACADEMY_LOCAL_DATABASE;
    else env.ACADEMY_LOCAL_DATABASE = previousLocal;
    if (previousRepo === undefined) delete env.ACADEMY_SUPABASE_REPOSITORY;
    else env.ACADEMY_SUPABASE_REPOSITORY = previousRepo;
    if (previousApproval === undefined) delete env.ACADEMY_MIGRATION_APPROVED;
    else env.ACADEMY_MIGRATION_APPROVED = previousApproval;
  });

  it("keeps Academy unavailable in production even if local database flags are set", () => {
    const env = process.env as Record<string, string | undefined>;
    const previousNode = env.NODE_ENV;
    const previousFlag = env.ACADEMY_LOCAL_DEV;
    const previousDb = env.ACADEMY_LOCAL_DATABASE;
    env.NODE_ENV = "production";
    env.ACADEMY_LOCAL_DEV = "1";
    env.ACADEMY_LOCAL_DATABASE = "1";
    assert.equal(isAcademyLocalEnabled(), false);
    assert.equal(isAcademyLocalDatabaseEnabled(), false);
    assert.equal(isAcademyHostedRepositoryEnabled(), false);
    if (previousNode === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNode;
    if (previousFlag === undefined) delete env.ACADEMY_LOCAL_DEV;
    else env.ACADEMY_LOCAL_DEV = previousFlag;
    if (previousDb === undefined) delete env.ACADEMY_LOCAL_DATABASE;
    else env.ACADEMY_LOCAL_DATABASE = previousDb;
  });
});

describe("Academy fixture learners and preview", () => {
  it("lists synthetic VL drivers and external learners without duplicating driver identities", () => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
    const listed = listLearners();
    assert.equal(listed.learners.some((row) => row.displayName === "Ada Cole" && row.kind === "driver"), false);
    assert.equal(listed.learners.some((row) => row.displayName === "External Learner One" && row.kind === "learner"), true);
    const drivers = listLearners({ kind: "driver" });
    assert.equal(drivers.learners.some((row) => row.displayName === "Ada Cole" && row.kind === "driver"), true);
    const created = createExternalLearner({ displayName: "Second External" }, "test-admin");
    assert.equal(created.kind, "learner");
    setAcademyRepositoryForTests(null);
  });

  it("does not award completion credit when previewing a lesson", () => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
    const before = getAcademyRepository().read().progress.length;
    getPreviewCourse(DEMO_COURSE_ID);
    getPreviewLesson(DEMO_COURSE_ID, "lesson-professional-discretion");
    completePreviewLesson(DEMO_COURSE_ID, "lesson-professional-discretion");
    assert.equal(getAcademyRepository().read().progress.length, before);
    setAcademyRepositoryForTests(null);
  });
});
