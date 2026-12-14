import { ImageResponse } from "next/og";
import { Mark } from "@/components/Mark";

export async function GET(req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size } = await ctx.params;
  const px = Math.min(1024, Math.max(32, Number(size) || 512));
  const maskable = new URL(req.url).searchParams.has("maskable");
  return new ImageResponse(<Mark size={px} inset={maskable ? 0.62 : 0.78} />, {
    width: px,
    height: px,
    headers: { "Cache-Control": "public, max-age=604800, immutable" },
  });
}
