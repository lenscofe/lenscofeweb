import type { components } from "./schema";

/** Convenience aliases for the API contract (generated from the backend's openapi.json). */
type Schemas = components["schemas"];

export type CatalogProduct = Schemas["CatalogProduct"];
export type CatalogVariant = Schemas["CatalogVariant"];
export type LiveSection = Schemas["LiveSection"];
export type SectionType = LiveSection["type"];
export type SectionContentMap = {
  [K in SectionType]: Extract<LiveSection, { type: K }>["content"];
};
export type ShopSettings = Schemas["ShopSettings"];
export type PublicPage = Schemas["PublicPage"];
export type ProductDetails = Schemas["ProductDetails"];
export type PublicOrder = Schemas["PublicOrder"];
export type OrderStatus = Schemas["OrderStatus"];
export type Fulfillment = Schemas["Fulfillment"];
export type PlacedOrder = Schemas["PlacedOrder"];
export type ApiErrorBody = Schemas["Error"];
