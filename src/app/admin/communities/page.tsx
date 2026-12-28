"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ExternalLink, Pencil, Plus, RefreshCw, Trash2, Users, X } from "lucide-react";

type Platform = "whatsapp" | "telegram" | "facebook" | "discord" | "other";
type Community = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  platform: Platform;
  join_url: string | null;
  image_url: string | null;
  is_published: boolean;
  sort_order: number;
  created_at: string;
};
type CommunityForm = {
  name: string;
  slug: string;
  description: string;
  platform: Platform;
  join_url: string;
  is_published: boolean;
  sort_order: string;
};

const emptyForm: CommunityForm = {
  name: "",
  slug: "",
  description: "",
  platform: "whatsapp",
  join_url: "",
  is_published: false,
  sort_order: "0",
};

const platformLabels: Record<Platform, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  facebook: "Facebook",
  discord: "Discord",
  other: "Other",
};

function createSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export default function AdminCommunitiesPage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [form, setForm] = useState<CommunityForm>(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(null);
  const [imageInputKey, setImageInputKey] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadCommunities() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/communities", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load communities.");
      setCommunities(body.communities ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load communities.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadInitialCommunities() {
      try {
        const response = await fetch("/api/admin/communities", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load communities.");
        if (active) setCommunities(body.communities ?? []);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load communities.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInitialCommunities();
    return () => {
      active = false;
    };
  }, []);

  function updateForm<K extends keyof CommunityForm>(key: K, value: CommunityForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setImageFile(null);
    setCurrentImageUrl(null);
    setImageInputKey((key) => key + 1);
    setEditingId(null);
  }

  function startEditing(community: Community) {
    setEditingId(community.id);
    setImageFile(null);
    setCurrentImageUrl(community.image_url);
    setImageInputKey((key) => key + 1);
    setForm({
      name: community.name,
      slug: community.slug,
      description: community.description ?? "",
      platform: community.platform,
      join_url: community.join_url ?? "",
      is_published: community.is_published,
      sort_order: String(community.sort_order),
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const payload = new FormData();
      payload.set("name", form.name.trim());
      payload.set("description", form.description.trim());
      payload.set("platform", form.platform);
      payload.set("join_url", form.join_url.trim());
      payload.set("is_published", String(form.is_published));
      payload.set("sort_order", form.sort_order);
      payload.set(editingId ? "id" : "slug", editingId ?? form.slug.trim().toLowerCase());
      if (imageFile) payload.set("image", imageFile);

      const response = await fetch("/api/admin/communities", {
        method: editingId ? "PATCH" : "POST",
        body: payload,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not save community.");

      const successMessage = editingId
        ? "Community updated successfully."
        : "Community created successfully.";
      resetForm();
      setMessage(successMessage);
      await loadCommunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save community.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(community: Community) {
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/communities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: community.id, is_published: !community.is_published }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not update publication status.");
      setMessage(community.is_published ? "Community unpublished." : "Community published.");
      await loadCommunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update publication status.");
    }
  }

  async function deleteCommunity(community: Community) {
    if (!window.confirm(`Delete "${community.name}"? This will also remove all REDPAY follows for this community.`)) return;
    setDeletingId(community.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/communities", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: community.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not delete community.");
      if (editingId === community.id) resetForm();
      setMessage("Community deleted.");
      await loadCommunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete community.");
    } finally {
      setDeletingId(null);
    }
  }

  const publishedCount = communities.filter((community) => community.is_published).length;

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-[#14E5A5]">
            <Users size={19} />
            <span className="text-xs font-black uppercase tracking-[0.2em]">Community management</span>
          </div>
          <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">Communities</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Create communities for members to follow or join through external platforms.
          </p>
        </div>
        <button type="button" onClick={() => void loadCommunities()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E4A7A] bg-[#0B1E3F] px-4 py-3 text-sm font-bold text-slate-200 disabled:opacity-50">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total communities</p>
          <p className="mt-2 text-3xl font-black text-white">{communities.length}</p>
        </div>
        <div className="rounded-2xl border border-[#14E5A5]/20 bg-[#14E5A5]/[0.04] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Published</p>
          <p className="mt-2 text-3xl font-black text-[#14E5A5]">{publishedCount}</p>
        </div>
        <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Unpublished</p>
          <p className="mt-2 text-3xl font-black text-white">{communities.length - publishedCount}</p>
        </div>
      </div>

      {message && <div role="status" className="rounded-xl border border-[#14E5A5]/30 bg-[#14E5A5]/10 px-4 py-3 text-sm font-semibold text-[#8df0ce]">{message}</div>}
      {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">{error}</div>}

      <section className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-white">{editingId ? "Edit community" : "Add a community"}</h3>
            <p className="mt-1 text-xs text-slate-500">Fields marked with * are required.</p>
          </div>
          {editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-slate-400 hover:bg-white/5 hover:text-white"><X size={15} /> Cancel edit</button>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Community name *" htmlFor="community-name">
              <input id="community-name" required value={form.name} onChange={(event) => {
                const name = event.target.value;
                setForm((current) => ({ ...current, name, ...(editingId ? {} : { slug: createSlug(name) }) }));
              }} placeholder="e.g. REDPAY Official Community" className="w-full rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#14E5A5]" />
            </Field>
            <Field label="Community slug *" htmlFor="community-slug">
              <input id="community-slug" required disabled={Boolean(editingId)} value={form.slug} onChange={(event) => updateForm("slug", createSlug(event.target.value))} placeholder="redpay-official-community" className="w-full rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#14E5A5] disabled:cursor-not-allowed disabled:opacity-50" />
              <p className="mt-1 text-[11px] text-slate-500">Automatically generated from the name. Cannot be changed after creation.</p>
            </Field>
            <Field label="Platform *" htmlFor="community-platform">
              <select id="community-platform" value={form.platform} onChange={(event) => updateForm("platform", event.target.value as Platform)} className="w-full rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white outline-none focus:border-[#14E5A5]">
                {Object.entries(platformLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Display order" htmlFor="community-order">
              <input id="community-order" type="number" step="1" value={form.sort_order} onChange={(event) => updateForm("sort_order", event.target.value)} className="w-full rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white outline-none focus:border-[#14E5A5]" />
            </Field>
            <div className="md:col-span-2">
              <Field label="Description" htmlFor="community-description">
                <textarea id="community-description" rows={3} value={form.description} onChange={(event) => updateForm("description", event.target.value)} placeholder="Tell members what this community is about..." className="w-full resize-y rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#14E5A5]" />
              </Field>
            </div>
            <Field label="External join link" htmlFor="community-join-url">
              <input id="community-join-url" type="url" value={form.join_url} onChange={(event) => updateForm("join_url", event.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#14E5A5]" />
            </Field>
            <Field label="Community image" htmlFor="community-image">
              {currentImageUrl && !imageFile && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentImageUrl}
                  alt="Current community"
                  className="mb-2 h-14 w-14 rounded-lg border border-[#1E4A7A] object-cover"
                />
              )}
              <input
                key={imageInputKey}
                id="community-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-[#1E4A7A] bg-[#020B1A] px-4 py-3 text-sm text-white file:mr-3 file:rounded-lg file:border-0 file:bg-[#14E5A5] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#020B1A]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                JPEG, PNG, or WebP. Maximum size 5 MB.
                {imageFile ? ` Selected: ${imageFile.name}` : ""}
              </p>
            </Field>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#1E4A7A]/60 bg-[#020B1A] p-4">
            <input type="checkbox" checked={form.is_published} onChange={(event) => updateForm("is_published", event.target.checked)} className="h-4 w-4 accent-[#14E5A5]" />
            <span><span className="block text-sm font-bold text-white">Publish community</span><span className="mt-1 block text-xs text-slate-500">Published communities can be displayed to members.</span></span>
          </label>

          <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#14E5A5] px-5 py-3.5 text-sm font-black text-[#020B1A] disabled:opacity-50 sm:w-auto">
            {saving ? <RefreshCw size={17} className="animate-spin" /> : <Plus size={17} />}
            {saving ? "Saving..." : editingId ? "Save changes" : "Create community"}
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div><h3 className="text-lg font-black text-white">Existing communities</h3><p className="mt-1 text-xs text-slate-500">Manage the communities available on your platform.</p></div>
        {loading ? (
          <div className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-10 text-center text-sm text-slate-400">Loading communities...</div>
        ) : communities.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1E4A7A] bg-[#07172F] p-10 text-center">
            <Users className="mx-auto text-slate-500" size={30} />
            <p className="mt-3 font-bold text-white">No communities created yet</p>
            <p className="mt-1 text-sm text-slate-500">Create your first community using the form above.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {communities.map((community) => (
              <article key={community.id} className="rounded-2xl border border-[#1E4A7A]/60 bg-[#07172F] p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    {community.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={community.image_url} alt="" className="h-14 w-14 shrink-0 rounded-xl border border-[#1E4A7A] object-cover" />
                    ) : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-[#1E4A7A] bg-[#0B1E3F] text-[#14E5A5]"><Users size={23} /></div>}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-black text-white">{community.name}</h4>
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${community.is_published ? "bg-[#14E5A5]/10 text-[#14E5A5]" : "bg-slate-700/50 text-slate-400"}`}>{community.is_published ? "Published" : "Draft"}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{platformLabels[community.platform]} · /{community.slug}</p>
                      {community.description && <p className="mt-2 line-clamp-2 text-sm text-slate-400">{community.description}</p>}
                      {community.join_url && <a href={community.join_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#14E5A5] hover:underline">Open join link <ExternalLink size={12} /></a>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button type="button" onClick={() => void togglePublished(community)} className="rounded-lg border border-[#1E4A7A] px-3 py-2 text-xs font-bold text-slate-300 hover:border-[#14E5A5]/50 hover:text-[#14E5A5]">{community.is_published ? "Unpublish" : "Publish"}</button>
                    <button type="button" onClick={() => startEditing(community)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4A7A] px-3 py-2 text-xs font-bold text-slate-300 hover:border-[#14E5A5]/50 hover:text-[#14E5A5]"><Pencil size={13} /> Edit</button>
                    <button type="button" onClick={() => void deleteCommunity(community)} disabled={deletingId === community.id} className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-50"><Trash2 size={13} />{deletingId === community.id ? "Deleting..." : "Delete"}</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-xs font-bold text-slate-300">{label}</label>
      {children}
    </div>
  );
}
