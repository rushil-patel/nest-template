import { preconnect } from "react-dom";
import { getUserId, requireMe } from "@/lib/auth";
import { mediaOrigin } from "@/lib/media";
import { createClient } from "@/lib/supabase/server";
import { TabBar } from "@/components/TabBar";
import { InstallCoach } from "@/components/InstallCoach";
import { LiveRefresh } from "@/components/LiveRefresh";
import { StickerBook } from "@/components/StickerArt";
import { loadStickerBook } from "@/lib/feed";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Photos come from R2: open that connection while the page is still on its way (both kinds of request:
  // the page's own, and the service worker's CORS fetches).
  preconnect(mediaOrigin());
  preconnect(mediaOrigin(), { crossOrigin: "anonymous" });
  const id = (await getUserId()) ?? "";
  const supabase = await createClient();
  const [me, { count }, stickers] = await Promise.all([
    requireMe(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", id).is("read_at", null),
    loadStickerBook(),
  ]);
  return (
    <>
      <StickerBook stickers={stickers} me={me.id} isParent={me.role === "parent"}>
        <div className="pb-tabbar min-h-dvh">{children}</div>
      </StickerBook>
      <TabBar canAdd={me.role === "parent" || me.can_share} unread={count ?? 0} />
      <InstallCoach />
      <LiveRefresh />
    </>
  );
}
