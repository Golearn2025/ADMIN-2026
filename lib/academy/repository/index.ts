import { shouldPersistAcademyFixtures } from "../gate";
import { createMemoryAcademyRepository } from "./memory";
import type { AcademyRepository } from "./types";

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
