export type Product = {
  id: string;
  name: string;
  category: "desk" | "chair" | "light" | "storage";
  priceCents: number;
  stock: number;
  rating: number;
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  segment: "retail" | "wholesale";
  createdAt: string;
};

export type OrderLine = {
  productId: string;
  quantity: number;
  unitPriceCents: number;
};

export type Order = {
  id: string;
  customerId: string;
  lines: OrderLine[];
  placedAt: string;
  status: "open" | "shipped" | "cancelled";
};

export type Page<T> = {
  items: T[];
  page: number;
  perPage: number;
  total: number;
  pages: number;
};

/** An item plus the number it is ranked by. */
export type Scored<T> = {
  item: T;
  score: number;
};
