"use client";

import { useEffect, useState } from "react";
import { Check, UserPlus, UsersRound } from "lucide-react";

type Community = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  platform: string;
  join_url: string | null;
  image_url: string | null;
  is_published: boolean;
  sort_order: number;
};
type FollowRow = { community_slug: string };

export default function CommunityPage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [followed, setFollowed] = useState<string[]>([]);
  const [joined, setJoined] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadFollows() {
      try {
        const response = await fetch("/api/me/communities", {
          cache: "no-store",
        });
        const body: {
          error?: string;
          communities?: Community[];
          follows?: FollowRow[];
        } = await response.json();
        if (!response.ok) {
          throw new Error(body.error ?? "Could not load communities");
        }
        if (!cancelled) {
          setCommunities(body.communities ?? []);
          setFollowed(body.follows?.map((row) => row.community_slug) ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load communities",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadFollows();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleFollow(communitySlug: string) {
    const isFollowing = followed.includes(communitySlug);
    setPendingSlug(communitySlug);
    setActionError("");

    try {
      const response = await fetch("/api/me/communities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          communitySlug,
          following: !isFollowing,
        }),
      });
      const body: { error?: string } = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not update community follow");
      }

      setFollowed((current) =>
        isFollowing
          ? current.filter((slug) => slug !== communitySlug)
          : [...current, communitySlug],
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not update community follow",
      );
    } finally {
      setPendingSlug(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#14E5A5]">
            Community
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">
            Find your communities
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Follow the topics you want to keep up with.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#1E4A7A]/70 bg-[#0B1E3F] px-3 py-1.5 text-xs font-bold text-slate-300">
          <UsersRound size={14} className="text-[#14E5A5]" />
          {followed.length} following
        </div>
      </section>

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
        >
          {loadError}
        </p>
      )}
      {actionError && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"
        >
          {actionError}
        </p>
      )}

      {!loading && !loadError && communities.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#1E4A7A] bg-[#0B1E3F]/90 p-8 text-center">
          <UsersRound className="mx-auto text-slate-500" size={28} />
          <p className="mt-3 text-sm font-bold text-white">No communities are available yet</p>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {communities.map((community) => {
          const isFollowing = followed.includes(community.slug);
          const hasJoined = joined.includes(community.slug);
          const followDisabled =
            loading ||
            Boolean(loadError) ||
            pendingSlug !== null ||
            (Boolean(community.join_url) && !hasJoined && !isFollowing);
          const isPending = pendingSlug === community.slug;

          return (
            <article
              key={community.slug}
              className="flex flex-col rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4"
            >
              {community.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={community.image_url}
                  alt=""
                  className="h-16 w-16 rounded-xl border border-[#1E4A7A] object-cover"
                />
              ) : (
                <span className="grid size-10 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                  <UsersRound size={19} />
                </span>
              )}
              <h2 className="mt-3 text-base font-black text-white">
                {community.name}
              </h2>
              <p className="mt-1 flex-1 text-sm text-slate-400">
                {community.description || `Follow ${community.name} for updates.`}
              </p>
              {community.join_url && (
                <a
                  href={community.join_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    setJoined((current) =>
                      current.includes(community.slug)
                        ? current
                        : [...current, community.slug],
                    )
                  }
                  className="mt-3 text-xs font-bold text-[#14E5A5] hover:underline"
                >
                  {hasJoined ? "Joined" : "Join community"}
                </a>
              )}
              <button
                type="button"
                aria-pressed={isFollowing}
                aria-label={
                  isFollowing
                    ? `Unfollow ${community.name}`
                    : `Follow ${community.name}`
                }
                disabled={followDisabled}
                onClick={() => void toggleFollow(community.slug)}
                className={`mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  isFollowing
                    ? "border border-[#14E5A5]/30 bg-[#14E5A5]/10 text-[#14E5A5]"
                    : "bg-[#14E5A5] text-[#020B1A] hover:bg-[#2ff0b6]"
                }`}
              >
                {isPending ? (
                  "Saving…"
                ) : isFollowing ? (
                  <>
                    <Check size={14} />
                    Following
                  </>
                ) : (
                  <>
                    <UserPlus size={14} />
                    Follow
                  </>
                )}
              </button>
            </article>
          );
        })}
      </section>
    </div>
  );
}
