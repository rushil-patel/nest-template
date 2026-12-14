import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "A private place for family and friends.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbf6ec",
    theme_color: "#fbf6ec",
    // Long-press the Home Screen icon (Android, desktop) to jump straight in.
    shortcuts: [
      { name: "Add a moment", short_name: "Add", url: "/new", icons: [{ src: "/icons/app/morning-96.png", sizes: "96x96", type: "image/png" }] },
      { name: "Activity", url: "/activity", icons: [{ src: "/icons/app/morning-96.png", sizes: "96x96", type: "image/png" }] },
    ],
    icons: [
      { src: "/icons/app/morning-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/app/morning-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/app/morning-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
