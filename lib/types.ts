export type Circle = "family" | "close" | "friends";

export type Profile = {
  id: string;
  display_name: string;
  nickname: string | null;
  avatar_key: string | null;
  role: "parent" | "member";
  circle: Circle;
  relationship: string | null;
  side_of: string | null;
  created_at: string;
  removed_at: string | null;
  can_share: boolean;
  /** The Sunday "This week with…" email (guests only). */
  weekly_email: boolean;
};

export type Media = {
  id: string;
  kind: "photo" | "video";
  width: number;
  height: number;
  duration_s: number | null;
  thumbhash: string | null;
  position: number;
  thumb: string; // signed URL
  full: string; // signed URL
};

export type Person = Pick<Profile, "id" | "display_name" | "nickname" | "relationship" | "role"> & {
  avatar: string | null;
};

export type FeedPost = {
  id: string;
  caption: string | null;
  milestone: string | null;
  taken_at: string;
  audience: number;
  /** Guests' posts wait for a parent's review before anyone else sees them. */
  status: "pending" | "published";
  author: Person;
  media: Media[];
  /** Stickers on this moment, one entry per sticker, in the order they were first put on. */
  stickers: StickerCount[];
  /** Everyone who put a sticker on, "You" first, then most recent first. */
  stickerBy: string[];
  comments: number;
  /** Parents only (null for everyone else): guests who've looked at this moment, most recent first. */
  seenBy: Seen[] | null;
};

export type Seen = { id: string; name: string; at: string };

export type StickerCount = { id: string; count: number; mine: boolean };

export type Comment = {
  id: string;
  body: string;
  created_at: string;
  author: Person;
  mine: boolean;
};

export const AUDIENCE: { value: number; label: string; hint: string }[] = [
  { value: 1, label: "Everyone", hint: "Family and all friends" },
  { value: 2, label: "Close circle", hint: "Family and close friends" },
  { value: 3, label: "Family", hint: "Family only" },
];

export const CIRCLES: { value: Circle; label: string; hint: string }[] = [
  { value: "family", label: "Family", hint: "Sees every post" },
  { value: "close", label: "Close circle", hint: "Sees all but family-only posts" },
  { value: "friends", label: "Friends", hint: "Sees posts shared with everyone" },
];

/** One tile in the gallery: a photo or clip, with the moment it belongs to. */
export type GalleryItem = Media & { postId: string; taken_at: string; milestone: string | null; tile: string };
