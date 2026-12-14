import { requireMe } from "@/lib/auth";
import { loadGallery, loadSettings } from "@/lib/feed";
import { Gallery } from "@/components/Gallery";

export default async function GalleryPage() {
  const [, items, settings] = await Promise.all([requireMe(), loadGallery(), loadSettings()]);
  return <Gallery items={items} babyName={settings.baby_name} birth={settings.birth_date} />;
}
