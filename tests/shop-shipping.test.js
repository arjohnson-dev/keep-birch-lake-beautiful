import { test } from "node:test";
import assert from "node:assert/strict";
import { getShippingOptions } from "../api/shop/checkout.js";

const cart = (...keys) => keys.map((lookupKey) => ({ lookupKey, quantity: 1 }));
const shippingAmount = (...keys) => getShippingOptions(cart(...keys))[0].shipping_rate_data.fixed_amount.amount;

test("single stickers, collections, and stickers with donations ship free", () => {
  for (const key of ["sticker_turtle", "sticker_map", "sticker_lake", "sticker_collection"]) {
    assert.equal(shippingAmount(key), 0);
    assert.equal(shippingAmount(key, "donation"), 0);
  }
  const shipping = getShippingOptions(cart("sticker_turtle", "sticker_map", "sticker_lake", "sticker_collection"))[0].shipping_rate_data;
  assert.equal(shipping.fixed_amount.amount, 0);
  assert.equal(shipping.display_name, "Free shipping");
  assert.equal(shipping.metadata.fulfillment_method, "manual_shipping");
});

test("stickers preserve the shipping rate for other merchandise in mixed carts", () => {
  assert.equal(shippingAmount("calendar", "sticker_collection"), 1499);
  assert.equal(shippingAmount("ornament", "sticker_turtle"), 1000);
  assert.equal(shippingAmount("tshirt_turtle_m", "sticker_map"), shippingAmount("tshirt_turtle_m"));
});

test("a configured paid rate cannot override free sticker shipping", (t) => {
  const original = process.env.STRIPE_SHIPPING_RATE_ID;
  t.after(() => {
    if (original === undefined) delete process.env.STRIPE_SHIPPING_RATE_ID;
    else process.env.STRIPE_SHIPPING_RATE_ID = original;
  });
  process.env.STRIPE_SHIPPING_RATE_ID = "shr_paid";
  assert.equal(shippingAmount("sticker_collection"), 0);
  assert.equal(shippingAmount("calendar", "sticker_map"), 1499);
  assert.equal(shippingAmount("ornament", "sticker_map"), 1000);
  assert.deepEqual(getShippingOptions(cart("tshirt_turtle_m", "sticker_map"))[0], { shipping_rate: "shr_paid" });
});
