"use client";

import { useEffect, useState } from "react";
import { Check, UserPlus, UsersRound } from "lucide-react";
import { COMMUNITY_CATALOG, type CommunitySlug } from "@/lib/communities";

type FollowRow = { community_slug: CommunitySlug };

export default function CommunityPage() {
  const [followed, setFollowed] = useState<CommunitySlug[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingSlug, setPendingSlug] = useState<CommunitySlug | null>(null);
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
          follows?: FollowRow[];
        } = await response.json();
        if (!response.ok) {
          throw new Error(body.error ?? "Could not load communities");
        }
        if (!cancelled) {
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

  async function toggleFollow(communitySlug: CommunitySlug) {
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

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {COMMUNITY_CATALOG.map((community) => {
          const isFollowing = followed.includes(community.slug);
          const isPending = pendingSlug === community.slug;

          return (
            <article
              key={community.slug}
              className="flex flex-col rounded-2xl border border-[#1E4A7A]/70 bg-[#0B1E3F]/90 p-4"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-[#14E5A5]/10 text-[#14E5A5]">
                <UsersRound size={19} />
              </span>
              <h2 className="mt-3 text-base font-black text-white">
                {community.name}
              </h2>
              <p className="mt-1 flex-1 text-sm text-slate-400">
                {community.description}
              </p>
              <button
                type="button"
                aria-pressed={isFollowing}
                aria-label={
                  isFollowing
                    ? `Unfollow ${community.name}`
                    : `Follow ${community.name}`
                }
                disabled={loading || Boolean(loadError) || pendingSlug !== null}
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
