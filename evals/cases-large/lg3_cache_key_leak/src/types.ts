export type Ctx = {
  tenantId: string;
  userId: string;
};

export type InvoiceStatus = "draft" | "open" | "paid" | "void";

export type Region = "emea" | "apac" | "amer";

export type Invoice = {
  id: string;
  tenantId: string;
  number: string;
  status: InvoiceStatus;
  region: Region;
  totalCents: number;
  /** "YYYY-MM-DD" */
  issuedOn: string;
};

export type Tenant = {
  id: string;
  name: string;
  plan: "starter" | "business";
};

/** Filters a screen can apply. Values may be missing. */
export type Params = Record<string, string | number | boolean | undefined>;

export type DashboardTotals = {
  invoiceCount: number;
  openCents: number;
  paidCents: number;
};

export type CacheStats = {
  hits: number;
  misses: number;
  size: number;
};
