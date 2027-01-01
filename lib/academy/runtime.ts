import { isAcademyLocalDatabaseEnabled } from "./gate";
import { getSafeAcademyLocalDatabaseConfig } from "./local-db";
import { createAcademyCommandContext } from "./repository/postgres";
import { createPostgresAcademyCommandRepository } from "./repository/postgres";
import type { AcademyCommandContext, AcademyCommandRepository } from "./repository/commands";

export function academyUsesLocalDatabase(): boolean {
  if (!isAcademyLocalDatabaseEnabled()) return false;
  getSafeAcademyLocalDatabaseConfig();
  return true;
}

export function getAcademyCommandRepository(): AcademyCommandRepository {
  if (!academyUsesLocalDatabase()) {
    throw new Error("Academy local database persistence is disabled.");
  }
  return createPostgresAcademyCommandRepository();
}

export function academyCommandContext(organizationId: string, actorUserId: string | null): AcademyCommandContext {
  return createAcademyCommandContext(organizationId, actorUserId);
}
