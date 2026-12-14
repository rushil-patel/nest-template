"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { createInvite, removePerson, renewInvite, restorePerson, revokeInvite, updatePerson } from "@/app/actions/invites";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { Chips, Segmented } from "@/components/Segmented";
import { Button, ErrorLine, Field, Label } from "@/components/ui";
import { Stagger, Tag } from "@/components/lp";
import { IconPlus, IconShare } from "@/components/icons";
import { RELATIONSHIPS } from "@/lib/people";
import { CIRCLES, type Circle } from "@/lib/types";
import { APP_NAME } from "@/lib/brand";

export type Row = {
  id: string;
  name: string;
  call: string;
  line: string;
  avatar: string | null;
  circle: Circle;
  relationship: string;
  nickname: string;
  side_of: string | null;
  parent: boolean;
  canShare: boolean;
  me: boolean;
};
export type Group = { key: string; title: string; people: Row[] };
export type OpenInvite = { id: string; label: string; relationship: string | null; expires_at: string };
export type Gone = { id: string; call: string; line: string };
type Parent = { id: string; name: string };

export function PeopleView({ groups, count, isParent, parents, invites, removed = [] }: { groups: Group[]; count: number; isParent: boolean; parents: Parent[]; invites: OpenInvite[]; removed?: Gone[] }) {
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);

  return (
    <main className="pt-safe mx-auto max-w-md px-4">
      <header className="flex items-end justify-between gap-4 pt-12 pb-8">
        <div>
          <h1 className="t-display-lg">People</h1>
          <p className="t-body mt-1 text-ink-muted">{count === 1 ? "Just you so far" : `${count} people can see ${APP_NAME}`}</p>
        </div>
        {isParent && (
          <Button size="sm" icon={<IconPlus className="size-5" />} onClick={() => setInviting(true)} className="mb-1">
            Invite
          </Button>
        )}
      </header>

      {groups.map((g) => (
        <section key={g.key} className="mb-8">
          <h2 className="t-heading mb-1">{g.title}</h2>
          <Stagger as="ul" className="divide-y-2 divide-line">
            {g.people.map((p) => (
                <button
                  key={p.id}
                  disabled={!isParent || p.parent}
                  onClick={() => setEditing(p)}
                  className="flex w-full items-center gap-3.5 py-3 text-left disabled:cursor-default"
                >
                  <Avatar name={p.name} src={p.avatar} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="t-body-lg block truncate font-semibold">
                      {p.call}
                      {p.me && <span className="font-normal text-ink-muted"> (you)</span>}
                    </span>
                    <span className="t-body block truncate text-ink-muted">
                      {p.call !== p.name ? `${p.name}, ${p.line.toLowerCase()}` : p.line}
                      {isParent && !p.parent && p.canShare ? ". Can add photos" : ""}
                    </span>
                  </span>
                  {isParent && !p.parent && <Tag tone={p.circle === "family" ? "bubblegum" : "neutral"}>{CIRCLES.find((c) => c.value === p.circle)?.label ?? ""}</Tag>}
                </button>
            ))}
          </Stagger>
        </section>
      ))}

      {isParent && invites.length > 0 && <PendingInvites invites={invites} />}
      {isParent && removed.length > 0 && <Removed people={removed} />}

      {isParent && (
        <>
          <InviteSheet open={inviting} onClose={() => setInviting(false)} parents={parents} />
          <EditSheet person={editing} onClose={() => setEditing(null)} parents={parents} />
        </>
      )}
    </main>
  );
}

function PendingInvites({ invites }: { invites: OpenInvite[] }) {
  return (
    <section className="mb-8">
      <h2 className="t-heading mb-1">Invited, not joined yet</h2>
      <ul className="divide-y-2 divide-line">
        <AnimatePresence initial={false}>
          {invites.map((i) => (
            <motion.li key={i.id} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }} className="py-3">
              <InviteRow invite={i} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function InviteRow({ invite: i }: { invite: OpenInvite }) {
  const [busy, start] = useTransition();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expired = new Date(i.expires_at) < new Date();

  const renew = () =>
    start(async () => {
      setError(null);
      const r = await renewInvite(i.id);
      if (r.ok) setUrl(r.url);
      else setError(r.error);
    });
  const share = async () => {
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ url });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="t-body-lg block truncate font-semibold">{i.label}</span>
          <span className={`t-body block ${expired && !url ? "text-danger" : "text-ink-muted"}`}>
            {url ? "New link ready. The old one no longer works." : expired ? "Link expired" : `Link expires ${new Date(i.expires_at).toLocaleDateString(undefined, { weekday: "long" })}`}
          </span>
        </span>
        <span className="flex shrink-0 gap-1">
          {url ? (
            <Button size="sm" icon={<IconShare className="size-5" />} onClick={share}>
              {copied ? "Copied" : "Send link"}
            </Button>
          ) : (
            <Button size="sm" busy={busy} onClick={renew}>
              New link
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => start(() => revokeInvite(i.id).then(() => {}))}>
            Cancel
          </Button>
        </span>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </>
  );
}

function Removed({ people }: { people: Gone[] }) {
  return (
    <section className="mb-8">
      <h2 className="t-heading mb-1">Removed</h2>
      <p className="t-body mb-2 text-ink-muted">They can&apos;t sign in or see anything. Bring someone back and they can sign in again.</p>
      <ul className="divide-y-2 divide-line">
        <AnimatePresence initial={false}>
          {people.map((p) => (
            <motion.li key={p.id} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2, ease: [0.55, 0, 1, 0.45] } }} className="py-3">
              <RemovedRow person={p} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function RemovedRow({ person: p }: { person: Gone }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="t-body-lg block truncate font-semibold text-ink-muted">{p.call}</span>
          <span className="t-body block truncate text-ink-muted">{p.line}</span>
        </span>
        <Button
          size="sm"
          busy={busy}
          onClick={() =>
            start(async () => {
              const r = await restorePerson(p.id);
              if (!r.ok) setError(r.error);
            })
          }
        >
          Bring back
        </Button>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </>
  );
}

function SideAndCircle({ parents, side, setSide, circle, setCircle }: { parents: Parent[]; side: string; setSide: (v: string) => void; circle: Circle; setCircle: (v: Circle) => void }) {
  return (
    <>
      {parents.length > 0 && (
        <div>
          <Label>Whose side</Label>
          <Segmented label="Whose side" tone="bubblegum" value={side} onChange={setSide} options={[...parents.map((p) => ({ value: p.id, label: p.name })), { value: "", label: "Both" }]} />
        </div>
      )}
      <div>
        <Label>What they can see</Label>
        <Segmented label="What they can see" value={circle} onChange={setCircle} options={CIRCLES.map((c) => ({ value: c.value, label: c.label }))} />
        <p className="t-body mt-3 text-ink-muted">{CIRCLES.find((c) => c.value === circle)?.hint}</p>
      </div>
    </>
  );
}

function CanShare({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div>
      <Label>Can add photos</Label>
      <Segmented label="Can add photos" value={value ? "yes" : "no"} onChange={(v) => onChange(v === "yes")} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
      <p className="t-body mt-3 text-ink-muted">{value ? "They can share photos and clips. You review each one before anyone else sees it." : "They can look, heart and comment."}</p>
    </div>
  );
}

function InviteSheet({ open, onClose, parents }: { open: boolean; onClose: () => void; parents: Parent[] }) {
  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState("");
  const [side, setSide] = useState("");
  const [circle, setCircle] = useState<Circle>("family");
  // On by default for family and close circle, off for friends, until set by hand.
  const [canShare, setCanShare] = useState<boolean | null>(null);
  const shares = canShare ?? circle !== "friends";
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const close = () => {
    onClose();
    setTimeout(() => {
      setUrl(null);
      setName("");
      setNickname("");
      setEmail("");
      setRelationship("");
      setCanShare(null);
      setError(null);
      setCopied(false);
    }, 300);
  };

  const create = () =>
    start(async () => {
      const r = await createInvite({ display_name: name, nickname, email, relationship, circle, side_of: side || null, can_share: shares });
      if (r.ok) setUrl(r.url);
      else setError(r.error);
    });

  const share = async () => {
    if (!url) return;
    const text = `${name ? `${name.split(" ")[0]}, h` : "H"}ere's your private invite to see our baby photos. It works once.`;
    if (navigator.share) {
      await navigator.share({ title: "You're invited", text, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    }
  };

  return (
    <Sheet open={open} onClose={close} title={url ? "Invite ready" : "Invite someone"}>
      {url ? (
        <div className="space-y-5">
          <p className="t-body-lg text-ink-muted">Send this link to {name || "them"} by text or email. It works once and expires in 7 days.</p>
          <div className="selectable t-body rounded-[8px] border-2 border-line bg-paper p-4 break-all text-ink">{url}</div>
          <Button variant="primary" block icon={<IconShare className="size-5" />} onClick={share}>
            {copied ? "Link copied" : "Share link"}
          </Button>
          <Button variant="ghost" block onClick={close}>
            Done
          </Button>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), create())}>
          <Field label="Their name" placeholder="Asha Mehta" value={name} onChange={(e) => setName(e.target.value)} />
          <div>
            <Label>Who they are to the baby</Label>
            <Chips tone="bubblegum" value={relationship} onChange={setRelationship} options={RELATIONSHIPS} />
          </div>
          <Field label="What the baby will call them (optional)" placeholder="Nani, Dada, Auntie Mo" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          <SideAndCircle parents={parents} side={side} setSide={setSide} circle={circle} setCircle={setCircle} />
          <CanShare value={shares} onChange={setCanShare} />
          <Field label="Their email (optional, locks the invite to it)" type="email" inputMode="email" autoCapitalize="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <ErrorLine>{error}</ErrorLine>
          <Button type="submit" variant="primary" block busy={busy}>
            Create invite link
          </Button>
        </form>
      )}
    </Sheet>
  );
}

function EditSheet({ person, onClose, parents }: { person: Row | null; onClose: () => void; parents: Parent[] }) {
  return (
    <Sheet open={!!person} onClose={onClose} title={person?.call}>
      {person && <EditForm key={person.id} person={person} onClose={onClose} parents={parents} />}
    </Sheet>
  );
}

function EditForm({ person, onClose, parents }: { person: Row; onClose: () => void; parents: Parent[] }) {
  const [name, setName] = useState(person.name);
  const [relationship, setRelationship] = useState(person.relationship);
  const [nickname, setNickname] = useState(person.nickname);
  const [side, setSide] = useState(person.side_of ?? "");
  const [circle, setCircle] = useState<Circle>(person.circle);
  const [canShare, setCanShare] = useState(person.canShare);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const save = () =>
    start(async () => {
      const r = await updatePerson(person.id, { display_name: name, relationship, nickname, side_of: side || null, circle, can_share: canShare });
      if (r.ok) onClose();
      else setError(r.error);
    });
  const remove = () =>
    start(async () => {
      const r = await removePerson(person.id);
      if (r.ok) onClose();
      else setError(r.error);
    });

  return (
    <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), save())}>
      <Field label="Their name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      <div>
        <Label>Who they are to the baby</Label>
        <Chips tone="bubblegum" value={relationship} onChange={setRelationship} options={RELATIONSHIPS} />
      </div>
      <Field label="What the baby calls them" value={nickname} onChange={(e) => setNickname(e.target.value)} />
      <SideAndCircle parents={parents} side={side} setSide={setSide} circle={circle} setCircle={setCircle} />
      <CanShare value={canShare} onChange={setCanShare} />
      <ErrorLine>{error}</ErrorLine>
      <Button type="submit" variant="primary" block busy={busy}>
        Save changes
      </Button>
      {confirm ? (
        <div className="rounded-[14px] border-2 border-line bg-paper p-4">
          <p className="t-body mb-4">{person.call} will be signed out and won&apos;t see anything new. Their comments and added photos stay; anything still waiting for review is deleted.</p>
          <div className="flex gap-2">
            <Button className="flex-1 justify-center" onClick={() => setConfirm(false)}>
              Keep
            </Button>
            <Button variant="danger" className="flex-1 justify-center" busy={busy} onClick={remove}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" block className="!text-danger" onClick={() => setConfirm(true)}>
          Remove {person.call}
        </Button>
      )}
    </form>
  );
}
