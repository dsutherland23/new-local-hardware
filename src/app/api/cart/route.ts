import { NextResponse } from "next/server";
import { getOrCreateActiveCart } from "@/lib/cart-server";
import { priceCart } from "@/lib/pricing";

export async function GET(request: Request) {
  try {
    const { cartId } = await getOrCreateActiveCart();
    const { searchParams } = new URL(request.url);
    const fulfilment = searchParams.get("fulfilment") as "delivery" | "pickup" | null;
    const parish = searchParams.get("parish") ?? undefined;
    const community = searchParams.get("community") ?? undefined;

    const priced = await priceCart({
      cartId,
      fulfilmentMethod: fulfilment ?? undefined,
      parish,
      community,
    });
    return NextResponse.json({ cartId, ...priced });
  } catch (err) {
    console.error("GET /api/cart error:", err);
    return NextResponse.json({ error: "Failed to load shopping cart." }, { status: 500 });
  }
}
