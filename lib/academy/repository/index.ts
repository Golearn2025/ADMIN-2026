import { shouldPersistAcademyFixtures } from "../gate";
import { createMemoryAcademyRepository } from "./memory";
import { getEnabledSupabaseAcademyRepository } from "./supabase";
import type { AcademyAsyncRepository, AcademyRepository } from "./types";

let runtimeRepository: AcademyRepository | null = null;
let testRepository: AcademyRepository | null = null;

export function setAcademyRepositoryForTests(repository: AcademyRepository | null) {
  testRepository = repository;
}

export function getAcademyRepository(): AcademyRepository {
  if (testRepository) return testRepository;
  if (!runtimeRepository) {
    runtimeRepository = createMemoryAcademyRepository({ persist: shouldPersistAcademyFixtures() });
  }
  return runtimeRepository;
}

export function getAcademyAsyncRepository(organizationId?: string): AcademyAsyncRepository | null {
  return getEnabledSupabaseAcademyRepository(organizationId);
}

export { isAcademySupabaseRepositoryEnabled } from "../gate";
