import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { normalizePrice } from "../api/shop/lib/stripeShop.js";
import { buildProducts, getGalleryImageCandidates, getImageCandidates, groupProducts } from "../src/lib/shopProducts.js";

test("all four sticker prices become distinct, purchasable products with matching images", () => {
  const designs = ["turtle", "map", "lake", "collection"];
  const amounts = [500, 600, 500, 1300];
  const items = designs.map((design, index) => normalizePrice({
    id: `price_${design}`,
    active: true,
    lookup_key: `sticker_${design}`,
    unit_amount: amounts[index],
    currency: "usd",
    product: { id: `prod_${design}`, name: `Sticker ${design}`, active: true, metadata: { "in-stock": "true" } },
  }));
  const products = buildProducts(items);
  assert.equal(groupProducts(products).home_goods.sticker.length, 4);
  for (const product of products) {
    assert.equal(product.inStock, true);
    assert.deepEqual(product.sizes, []);
    assert.equal(product.baseItem.lookupKey, `sticker_${product.design}`);
    assert.equal(product.minAmount, amounts[designs.indexOf(product.design)]);
    assert.equal(product.slug, `/shop/home_goods/sticker/${product.design}`);
    const images = getImageCandidates(product);
    assert.ok(images.some((image) => existsSync(new URL(`../public${image}`, import.meta.url))));
    assert.deepEqual(getGalleryImageCandidates(product), [images]);
  }
});

test("inactive or sold-out stickers cannot appear as purchasable", () => {
  const price = { active: true, lookup_key: "sticker_turtle", unit_amount: 500, currency: "usd", product: { active: true, metadata: {} } };
  assert.equal(buildProducts([normalizePrice(price)])[0].inStock, false);
  assert.equal(normalizePrice({ ...price, active: false }), null);
  assert.equal(normalizePrice({ ...price, product: { ...price.product, active: false } }), null);
  assert.equal(normalizePrice({ ...price, lookup_key: "sticker_" }), null);
});
