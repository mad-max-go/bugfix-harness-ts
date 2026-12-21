# formatCents is missing

Receipts need a `formatCents` function, and the module does not exist yet.
Add `formatCents.ts` (do not change the tests) exporting:

```ts
export function formatCents(cents: number): string
```

`cents` is an integer number of cents. Return a dollar string:

- `0` → `"$0.00"`
- `5` → `"$0.05"`
- `199` → `"$1.99"`
- `-50` → `"-$0.50"`

Negative amounts keep the minus sign in front of the dollar sign.
