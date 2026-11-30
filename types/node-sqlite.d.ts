declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): {
      run(...params: (string | number | null | bigint)[]): void;
      all(...params: (string | number | null | bigint)[]): Record<string, unknown>[];
      get(...params: (string | number | null | bigint)[]): Record<string, unknown> | undefined;
    };
  }
}
