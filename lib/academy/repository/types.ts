import type { AcademyStoreSnapshot } from "../domain";

export interface AcademyRepository {
  read(): AcademyStoreSnapshot;
  write(next: AcademyStoreSnapshot): void;
  reset(): void;
}
