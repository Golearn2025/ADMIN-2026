import { isAcademyHostedRepositoryEnabled, isAcademyLocalDatabaseEnabled } from "./gate";
import { getSafeAcademyLocalDatabaseConfig } from "./local-db";
import { createAcademyCommandContext, createPostgresAcademyCommandRepository } from "./repository/postgres";
import { createSupabaseAcademyCommandRepository } from "./repository/supabase-commands";
import type { AcademyCommandContext, AcademyCommandRepository } from "./repository/commands";

export function academyUsesLocalDatabase(): boolean {
  return academyUsesDatabase();
}

export function academyUsesDatabase(): boolean {
  if (isAcademyLocalDatabaseEnabled()) {
    getSafeAcademyLocalDatabaseConfig();
    return true;
  }
  return isAcademyHostedRepositoryEnabled();
}

export function getAcademyCommandRepository(): AcademyCommandRepository {
  if (isAcademyLocalDatabaseEnabled()) {
    getSafeAcademyLocalDatabaseConfig();
    return createPostgresAcademyCommandRepository();
  }
  if (isAcademyHostedRepositoryEnabled()) {
    return createSupabaseAcademyCommandRepository();
  }
  throw new Error("Academy database persistence is disabled.");
}

export function academyCommandContext(organizationId: string, actorUserId: string | null): AcademyCommandContext {
  return createAcademyCommandContext(organizationId, actorUserId);
}
