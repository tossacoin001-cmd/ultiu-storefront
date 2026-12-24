"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { sdk } from "@/lib/medusa";
import { getRegion } from "@/lib/data/regions";
import { parseQuantity } from "@/lib/quantity";

const CART_COOKIE = "ultiu_cart_id";

export async function retrieveCart() {
  const cartId = (await cookies()).get(CART_COOKIE)?.value;
  if (!cartId) return null;

  try {
    const { cart } = await sdk.store.cart.retrieve(cartId, {
      fields:
        "*items,*items.variant,*items.product,*region,*shipping_address,*shipping_methods,*payment_collection.payment_sessions,email,currency_code,item_subtotal,shipping_total,tax_total,total",
    });
    return cart;
  } catch {
    return null;
  }
}

async function getOrCreateCart() {
  const existing = await retrieveCart();
  if (existing) return existing;

  const region = await getRegion();
  const { cart } = await sdk.store.cart.create({ region_id: region.id });

  (await cookies()).set(CART_COOKIE, cart.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });

  return cart;
}

export type AddToCartState = { error: string | null; added: boolean };

export async function addToCart(
  _prevState: AddToCartState,
  formData: FormData
): Promise<AddToCartState> {
  const variantId = formData.get("variant_id") as string;
  const quantity = parseQuantity(formData.get("quantity") ?? "1") || 1;
  if (!variantId) return { error: "Choose your options first.", added: false };

  try {
    const cart = await getOrCreateCart();
    await sdk.store.cart.createLineItem(cart.id, {
      variant_id: variantId,
      quantity,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : "";
    return {
      error:
        message.includes("inventory") || message.includes("stock")
          ? "Sorry, that option is out of stock."
          : "Couldn't add this to your cart. Please try again.",
      added: false,
    };
  }

  revalidatePath("/", "layout");
  return { error: null, added: true };
}

export async function updateLineItem(formData: FormData) {
  const lineId = formData.get("line_id") as string;
  // An empty or non-numeric box is ignored: reading it as 0 would delete
  // the line. 0 typed on purpose still removes it.
  const quantity = parseQuantity(formData.get("quantity"));
  if (!lineId || quantity === null) return;

  const cart = await retrieveCart();
  if (!cart) return;

  try {
    if (quantity < 1) {
      await sdk.store.cart.deleteLineItem(cart.id, lineId);
    } else {
      await sdk.store.cart.updateLineItem(cart.id, lineId, { quantity });
    }
  } catch {
    // e.g. not enough stock: the re-rendered cart shows the real quantity.
  }

  revalidatePath("/", "layout");
}

export async function removeLineItem(formData: FormData) {
  const lineId = formData.get("line_id") as string;
  const cart = await retrieveCart();
  if (!cart || !lineId) return;

  try {
    await sdk.store.cart.deleteLineItem(cart.id, lineId);
  } catch {
    // Already gone or backend hiccup: the re-rendered cart shows the truth.
  }
  revalidatePath("/", "layout");
}
