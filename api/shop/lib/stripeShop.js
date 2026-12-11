import Stripe from "stripe";
import { getOrnamentAvailability } from "./inventory.js";

const ALLOWED_GARMENTS = new Set(["tshirt", "crewneck", "hooded", "print"]);
const ALLOWED_SIZES = new Set(["s", "m", "l", "xl", "xxl", "xxxl"]);
const HOME_GOODS_PREFIX = "home_goods_towel_";
const TOWEL_PREFIX = "towel_";
const DONATION_LOOKUP_KEY = "donation";
const DONATION_PRODUCT_ID = "prod_ULYsjKMKX2RRbT";

let stripeClient;
let cachedCatalog = null;
let cachedCatalogAt = 0;
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;

function getStripeClient() {
  if (stripeClient) {
    return stripeClient;
  }

  const apiKey = process.env.STRIPE_SECRET_KEY;
  if (!apiKey) {
    throw new Error("Missing STRIPE_SECRET_KEY environment variable.");
  }

  stripeClient = new Stripe(apiKey, { apiVersion: "2025-02-24.acacia" });
  return stripeClient;
}

function chunk(items, size) {
  const batches = [];

  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }

  return batches;
}

function parseLookupKey(lookupKey) {
  if (lookupKey === "calendar") {
    return { category: "home_goods", garment: "calendar", design: "calendar", size: null };
  }

  if (lookupKey.startsWith("sticker_")) {
    const design = lookupKey.slice("sticker_".length);
    if (!design) return null;
    return { category: "home_goods", garment: "sticker", design, size: null };
  }

  if (lookupKey === "ornament") {
    return { category: "home_goods", garment: "ornament", design: "ornament", size: null };
  }

  if (lookupKey === DONATION_LOOKUP_KEY) {
    return {
      category: "donation",
      garment: "donation",
      design: "donation",
      size: undefined,
    };
  }

  if (lookupKey.startsWith("print_")) {
    const design = lookupKey.slice("print_".length);
    if (!design) {
      return null;
    }

    return {
      category: "print",
      garment: "print",
      design,
      size: undefined,
    };
  }

  if (lookupKey.endsWith("_print")) {
    const design = lookupKey.slice(0, -"_print".length);
    if (!design) {
      return null;
    }

    return {
      category: "print",
      garment: "print",
      design,
      size: undefined,
    };
  }

  if (lookupKey.startsWith(HOME_GOODS_PREFIX)) {
    const design = lookupKey.slice(HOME_GOODS_PREFIX.length);
    if (!design) {
      return null;
    }

    return {
      category: "home_goods",
      garment: "towel",
      design,
      size: undefined,
    };
  }

  if (lookupKey.startsWith(TOWEL_PREFIX)) {
    const design = lookupKey.slice(TOWEL_PREFIX.length);
    if (!design) {
      return null;
    }

    return {
      category: "home_goods",
      garment: "towel",
      design,
      size: undefined,
    };
  }

  const tokens = lookupKey.split("_");
  if (tokens.length < 3) {
    return null;
  }

  const garment = tokens[0];
  const size = tokens[tokens.length - 1];
  const design = tokens.slice(1, -1).join("_");

  if (!design || !ALLOWED_GARMENTS.has(garment) || !ALLOWED_SIZES.has(size)) {
    return null;
  }

  return {
    category: "apparel",
    garment,
    design,
    size,
  };
}

function parseInStockValue(value) {
  return typeof value === "string" && value.trim().toLowerCase() === "true";
}

function readInStockMetadata(price, product) {
  if (
    price?.lookup_key === "ornament" ||
    price?.lookup_key === DONATION_LOOKUP_KEY ||
    product?.id === DONATION_PRODUCT_ID
  ) {
    return true;
  }

  const productValue = product?.metadata?.["in-stock"];
  const priceValue = price?.metadata?.["in-stock"];
  return parseInStockValue(productValue) || parseInStockValue(priceValue);
}

function normalizePrice(price) {
  if (!price || typeof price.lookup_key !== "string" || !price.active) {
    return null;
  }

  const product = price.product;
  if (!product || typeof product !== "object" || !product.active) {
    return null;
  }

  const parsed = parseLookupKey(price.lookup_key);
  if (!parsed) {
    return null;
  }

  if (typeof price.unit_amount !== "number") {
    return null;
  }

  return {
    productId: product.id,
    priceId: price.id,
    lookupKey: price.lookup_key,
    name: product.name,
    description: product.description ?? "",
    category: parsed.category,
    garment: parsed.garment,
    design: parsed.design,
    size: parsed.size,
    amount: price.unit_amount,
    currency: price.currency,
    active: true,
    inStock: readInStockMetadata(price, product),
    imageUrl: null,
  };
}

function sortCatalogItems(items) {
  const categoryRank = { home_goods: 0, apparel: 1, print: 2, donation: 3 };

  return [...items].sort((left, right) => {
    const categoryDelta =
      (categoryRank[left.category] ?? Number.MAX_SAFE_INTEGER) -
      (categoryRank[right.category] ?? Number.MAX_SAFE_INTEGER);
    if (categoryDelta !== 0) {
      return categoryDelta;
    }

    const designDelta = left.design.localeCompare(right.design);
    if (designDelta !== 0) {
      return designDelta;
    }

    const garmentDelta = left.garment.localeCompare(right.garment);
    if (garmentDelta !== 0) {
      return garmentDelta;
    }

    return (left.size ?? "").localeCompare(right.size ?? "");
  });
}

async function listNormalizedCatalog() {
  const items = await listStripeCatalog();
  if (!items.some((item) => item.lookupKey === "ornament")) return items;
  const availableQuantity = await getOrnamentAvailability(getStripeClient());
  return items.map((item) => item.lookupKey === "ornament"
    ? { ...item, availableQuantity, inStock: availableQuantity > 0 }
    : item);
}

async function listStripeCatalog() {
  if (cachedCatalog && Date.now() - cachedCatalogAt < CATALOG_CACHE_TTL_MS) {
    return cachedCatalog;
  }

  const stripe = getStripeClient();
  const items = [];
  let startingAfter;

  for (;;) {
    const response = await stripe.prices.list({
      active: true,
      expand: ["data.product"],
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });

    for (const price of response.data) {
      const normalized = normalizePrice(price);
      if (normalized) {
        items.push(normalized);
      }
    }

    if (!response.has_more || response.data.length === 0) {
      break;
    }

    startingAfter = response.data[response.data.length - 1]?.id;
    if (!startingAfter) {
      break;
    }
  }

  cachedCatalog = sortCatalogItems(items);
  cachedCatalogAt = Date.now();
  return cachedCatalog;
}

function mergeCheckoutItems(rawItems) {
  const merged = new Map();

  for (const item of rawItems) {
    const lookupKey = typeof item.lookupKey === "string" ? item.lookupKey.trim() : "";
    const quantity = Number(item.quantity);

    if (!lookupKey || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return { error: "Invalid cart payload. Quantities must be whole numbers between 1 and 99." };
    }

    merged.set(lookupKey, (merged.get(lookupKey) ?? 0) + quantity);
  }

  return {
    items: [...merged.entries()].map(([lookupKey, quantity]) => ({ lookupKey, quantity })),
  };
}

async function resolveCheckoutLineItems(mergedItems) {
  const stripe = getStripeClient();
  const lookupKeys = mergedItems.map((item) => item.lookupKey);
  const byLookupKey = new Map();

  for (const keyBatch of chunk(lookupKeys, 10)) {
    const response = await stripe.prices.list({
      active: true,
      lookup_keys: keyBatch,
      expand: ["data.product"],
      limit: 100,
    });

    for (const price of response.data) {
      if (!price.lookup_key) {
        continue;
      }

      const list = byLookupKey.get(price.lookup_key) ?? [];
      list.push(price);
      byLookupKey.set(price.lookup_key, list);
    }
  }

  const lineItems = [];

  for (const item of mergedItems) {
    const matching = byLookupKey.get(item.lookupKey) ?? [];

    if (matching.length !== 1) {
      return {
        error: `Could not resolve an active price for lookup key "${item.lookupKey}".`,
      };
    }

    const matchingPrice = matching[0];
    const product = matchingPrice.product;
    if (!readInStockMetadata(matchingPrice, product)) {
      return {
        error: `Item "${item.lookupKey}" is sold out and cannot be purchased right now.`,
      };
    }

    lineItems.push({
      price: matchingPrice.id,
      quantity: item.quantity,
    });
  }

  return { lineItems };
}

function getBaseUrl(req) {
  const explicitBaseUrl = process.env.PUBLIC_SITE_URL?.trim();
  if (explicitBaseUrl) {
    try {
      const parsed = new URL(explicitBaseUrl);
      const hostname = parsed.hostname.toLowerCase();
      const isLoopbackHost =
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "::1";

      // Ignore accidental localhost config in Vercel production/preview.
      if (!isLoopbackHost || !process.env.VERCEL) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fall back to host detection below if PUBLIC_SITE_URL is malformed.
    }
  }

  const forwardedHost = req.headers["x-forwarded-host"];
  const forwardedProto = req.headers["x-forwarded-proto"];
  const protocol = typeof forwardedProto === "string" ? forwardedProto : "https";
  const host =
    (typeof forwardedHost === "string" && forwardedHost) ||
    process.env.VERCEL_URL ||
    req.headers.host;

  if (!host || typeof host !== "string") {
    throw new Error("Unable to determine site host for checkout redirects.");
  }

  return `${protocol}://${host}`;
}

function toMoney(amount, currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

export {
  getStripeClient,
  normalizePrice,
  listNormalizedCatalog,
  mergeCheckoutItems,
  resolveCheckoutLineItems,
  getBaseUrl,
  toMoney,
};
