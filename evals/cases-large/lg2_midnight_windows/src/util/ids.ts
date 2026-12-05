let counter = 0;

/** Predictable ids, so tests and logs are easy to read. */
export function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}_${String(counter).padStart(4, "0")}`;
}

export function resetIds(): void {
  counter = 0;
}

export function isId(value: string, prefix: string): boolean {
  return new RegExp(`^${prefix}_\\d{4,}$`).test(value);
}

export function shortId(id: string, length = 6): string {
  return id.length <= length ? id : id.slice(-length);
}
