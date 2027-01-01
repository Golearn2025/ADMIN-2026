import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DEMO_COURSE_ID } from "./content/demo-course";
import { isAcademySupabaseRepositoryEnabled } from "./gate";
import { createMemoryAcademyRepository } from "./repository/memory";
import { createMockAcademyDbClient } from "./repository/mock-client";
import { createSupabaseAcademyRepository } from "./repository/supabase";
import { getAcademyAsyncRepository, getAcademyRepository, setAcademyRepositoryForTests } from "./repository";
import { getCourseBuilder, updateCourse } from "./services/courses";

const ORG = "11111111-1111-4111-8111-111111111111";
const COURSE = "22222222-2222-4222-8222-222222222222";
const VERSION = "33333333-3333-4333-8333-333333333333";
const MODULE = "44444444-4444-4444-8444-444444444444";
const LESSON = "55555555-5555-4555-8555-555555555555";
const DRIVER = "66666666-6666-4666-8666-666666666666";
const ENROLMENT = "77777777-7777-4777-8777-777777777777";
const MEDIA = "88888888-8888-4888-8888-888888888888";

function liveSnapshot() {
  const now = "2027-01-01T08:00:00.000Z";
  return {
    media: [
      {
        id: MEDIA,
        organizationId: ORG,
        key: "academy/welcome.jpg",
        kind: "image" as const,
        alt: "Welcome",
        localPublicPath: null,
        webpPublicPath: null,
        replaceable: true as const,
        createdAt: now,
        updatedAt: now,
      },
    ],
    courses: [
      {
        id: COURSE,
        organizationId: ORG,
        code: "VL-FOUNDATION",
        title: "Foundation",
        description: "Live mapping",
        coverMediaId: MEDIA,
        category: "Foundation",
        audience: "vl_chauffeur" as const,
        estimatedDurationMinutes: 20,
        required: true,
        language: "en-GB" as const,
        status: "draft" as const,
        currentDraftVersionId: VERSION,
        currentPublishedVersionId: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    versions: [
      {
        id: VERSION,
        courseId: COURSE,
        versionNumber: 1,
        status: "draft" as const,
        title: "Foundation",
        description: "Live mapping",
        coverMediaId: MEDIA,
        category: "Foundation",
        audience: "vl_chauffeur" as const,
        estimatedDurationMinutes: 20,
        required: true,
        language: "en-GB" as const,
        contentHash: null,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    modules: [{ id: MODULE, courseVersionId: VERSION, title: "Arrival", summary: "Pickup", sortOrder: 1 }],
    lessons: [
      {
        id: LESSON,
        moduleId: MODULE,
        courseVersionId: VERSION,
        title: "Greeting",
        template: "text" as const,
        minutes: 2,
        icon: "shield",
        mediaId: MEDIA,
        sortOrder: 1,
        content: {
          statement: "Greet the passenger.",
          body: null,
          instructions: [],
          comparison: null,
          practice: null,
          conversation: null,
          checklist: null,
          timeline: null,
          policy: null,
        },
        createdAt: now,
        updatedAt: now,
      },
    ],
    enrolments: [
      {
        id: ENROLMENT,
        organizationId: ORG,
        courseId: COURSE,
        courseVersionId: VERSION,
        learnerKey: DRIVER,
        driverId: DRIVER as string | null,
        learnerId: null as string | null,
        status: "active" as const,
        createdAt: now,
        updatedAt: now,
      },
    ],
    progress: [],
    assessments: [],
    certificates: [],
    audit: [],
  };
}

describe("Academy repository contract", () => {
  it("keeps the local fixture repository as the runtime default", () => {
    setAcademyRepositoryForTests(null);
    const env = process.env as Record<string, string | undefined>;
    const previousRepo = env.ACADEMY_SUPABASE_REPOSITORY;
    const previousApproval = env.ACADEMY_MIGRATION_APPROVED;
    const previousNode = env.NODE_ENV;
    const previousFlag = env.ACADEMY_LOCAL_DEV;
    delete env.ACADEMY_SUPABASE_REPOSITORY;
    delete env.ACADEMY_MIGRATION_APPROVED;
    assert.equal(isAcademySupabaseRepositoryEnabled(), false);
    assert.equal(getAcademyAsyncRepository(), null);
    env.NODE_ENV = "production";
    env.ACADEMY_LOCAL_DEV = "1";
    env.ACADEMY_SUPABASE_REPOSITORY = "1";
    env.ACADEMY_MIGRATION_APPROVED = "1";
    assert.equal(isAcademySupabaseRepositoryEnabled(), false);
    const local = createMemoryAcademyRepository({ persist: false });
    setAcademyRepositoryForTests(local);
    assert.equal(getAcademyRepository().read().courses[0]?.id, DEMO_COURSE_ID);
    if (previousRepo === undefined) delete env.ACADEMY_SUPABASE_REPOSITORY;
    else env.ACADEMY_SUPABASE_REPOSITORY = previousRepo;
    if (previousApproval === undefined) delete env.ACADEMY_MIGRATION_APPROVED;
    else env.ACADEMY_MIGRATION_APPROVED = previousApproval;
    if (previousNode === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNode;
    if (previousFlag === undefined) delete env.ACADEMY_LOCAL_DEV;
    else env.ACADEMY_LOCAL_DEV = previousFlag;
    setAcademyRepositoryForTests(null);
  });

  it("round-trips a UUID snapshot through the mocked Supabase repository", async () => {
    const client = createMockAcademyDbClient(ORG);
    const repository = createSupabaseAcademyRepository(client);
    const snapshot = liveSnapshot();
    await repository.write(snapshot);
    const read = await repository.read();
    assert.equal(read.courses[0]?.id, COURSE);
    assert.equal(read.enrolments[0]?.driverId, DRIVER);
    assert.equal(read.enrolments[0]?.learnerId, null);
    assert.equal(read.lessons[0]?.title, "Greeting");
    assert.equal(read.certificates.length, 0);
    await assert.rejects(() => repository.reset());
  });

  it("refuses local fixture IDs on the future live repository", async () => {
    const repository = createSupabaseAcademyRepository(createMockAcademyDbClient(ORG));
    const local = createMemoryAcademyRepository({ persist: false }).read();
    await assert.rejects(() => repository.write(local));
  });

  it("does not put privileged credentials in browser Academy modules", () => {
    const browserFiles = [
      "components/academy/chauffeur/AcademyLessonPlayer.tsx",
      "components/academy/admin/lesson-editors.tsx",
      "app/(academy-local)/academy/learn/[courseId]/lessons/[lessonId]/page.tsx",
      "app/(admin)/academy/courses/[courseId]/page.tsx",
    ];
    browserFiles.forEach((file) => {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
      assert.equal(source.includes("createAdminClient"), false);
      assert.equal(source.includes("repository/supabase"), false);
    });
  });

  it("keeps Academy Admin APIs behind requireAcademyAdmin", () => {
    const routes = [
      "app/api/admin/academy/overview/route.ts",
      "app/api/admin/academy/courses/route.ts",
      "app/api/admin/academy/player/[courseId]/lessons/[lessonId]/route.ts",
      "app/api/admin/academy/learners/route.ts",
      "app/api/admin/academy/learners/[learnerId]/route.ts",
      "app/api/admin/academy/learners/[learnerId]/convert/route.ts",
      "app/api/admin/academy/enrolments/route.ts",
      "app/api/admin/academy/simulation/route.ts",
      "app/api/admin/academy/media/route.ts",
      "app/api/admin/academy/media/[mediaId]/route.ts",
      "app/api/admin/academy/media/[mediaId]/replace/route.ts",
      "app/api/admin/academy/media/[mediaId]/file/route.ts",
    ];
    routes.forEach((file) => {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      assert.equal(source.includes("requireAcademyAdmin"), true);
    });
    const http = readFileSync(join(process.cwd(), "lib/academy/http.ts"), "utf8");
    assert.equal(http.includes("requireAdminAccess"), true);
  });

  it("does not overwrite an existing learner conversion or display name", async () => {
    const client = createMockAcademyDbClient(ORG, {
      academy_learners: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          organization_id: ORG,
          display_name: "Converted learner",
          linked_driver_id: DRIVER,
          status: "active",
        },
      ],
    });
    const repository = createSupabaseAcademyRepository(client);
    const snapshot = liveSnapshot();
    snapshot.enrolments[0] = {
      ...snapshot.enrolments[0]!,
      driverId: null,
      learnerId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      learnerKey: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    };
    await repository.write(snapshot);
    assert.equal(client.tables.academy_learners[0]?.display_name, "Converted learner");
    assert.equal(client.tables.academy_learners[0]?.linked_driver_id, DRIVER);
  });

  it("rejects a live write for a different organisation", async () => {
    const repository = createSupabaseAcademyRepository(createMockAcademyDbClient(ORG));
    const snapshot = liveSnapshot();
    snapshot.courses[0]!.organizationId = "99999999-9999-4999-8999-999999999999";
    snapshot.media[0]!.organizationId = "99999999-9999-4999-8999-999999999999";
    await assert.rejects(() => repository.write(snapshot));
  });

  it("still serves local builder reads from the fixture repository", () => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
    updateCourse(DEMO_COURSE_ID, { title: "Local fixture still works" }, "test-admin");
    assert.equal(getCourseBuilder(DEMO_COURSE_ID).course.title, "Local fixture still works");
    setAcademyRepositoryForTests(null);
  });
});
