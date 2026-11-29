import type { AppStorage } from '../ports/storage';

/**
 * Cached rider profile. Reads storage once so packet/render paths never touch
 * localStorage; writes clamp through the storage adapter.
 */
export class ProfileService {
  private age: number;

  constructor(private readonly storage: AppStorage) {
    this.age = storage.loadAge();
  }

  getAge(): number {
    return this.age;
  }

  setAge(age: number): number {
    this.age = this.storage.saveAge(age);
    return this.age;
  }
}
