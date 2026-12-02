export type CacheExpiration = number;

export const CACHE_PROVIDER = Symbol('CACHE_PROVIDER');

export interface CacheProvider {
  Connect(): Promise<void>;
  Disconnect(): Promise<void>;

  SetState(
    prefixKey: string,
    key: string,
    value: string,
    expiration?: CacheExpiration,
  ): Promise<void>;

  GetState(prefixKey: string, key: string): Promise<string>;

  RemoveState(prefixKey: string, key: string): Promise<void>;

  SetStateObject<T>(
    prefixKey: string,
    key: string,
    value: T,
    expiration?: CacheExpiration,
  ): Promise<void>;

  GetStateObject<T>(prefixKey: string, key: string): Promise<T>;

  GetStateObjects<T>(prefixKey: string, keys: string[]): Promise<Record<string, T>>;

  GetStates(prefix: string, cursor?: number): Promise<Record<string, string>>;

  GetStatesWithPrefix(prefix: string): Promise<Record<string, unknown>>;

  RemoveStates(prefixKey: string, keys: string[]): Promise<void>;

  RemoveStatesWithPattern(prefix: string, pattern: string): Promise<void>;

  GetKeys(pattern: string): Promise<string[]>;

  AddToSortedSet(key: string, score: number, member: unknown): Promise<void>;

  GetFromSortedSetByScore(key: string, min: number, max: number): Promise<string[]>;

  RemoveFromSortedSet(key: string, member: unknown): Promise<void>;

  RemoveFromSortedSetByScore(key: string, min: number, max: number): Promise<void>;

  GetClient(): unknown;

  AcquireLock(prefixKey: string, key: string, ttl: CacheExpiration): Promise<string | null>;

  ReleaseLock(prefixKey: string, key: string, owner: string): Promise<boolean>;

  /**
   * Increments a counter and returns the new value, setting the window's time to live on
   * the first increment.
   *
   * For rate limiting the increment must be atomic: two concurrent read-then-write
   * requests would both see the old value and both pass. Exposed on the interface rather
   * than reaching for `GetClient()`, following the precedent set by `AcquireLock`.
   */
  IncrementWithExpiry(prefixKey: string, key: string, ttl: CacheExpiration): Promise<number>;
}
