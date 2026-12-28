"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Copy, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type AdminUser = {
  id: string;
  full_name: string | null;
  username: string | null;
  phone: string | null;
  location: string | null;
  account_status: string | null;
  created_at: string;
};

const API_PAGE_SIZE = 500;
const TABLE_PAGE_SIZE = 25;

export default function AdminUsers() {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadUsers() {
      setLoading(true);
      setError("");
      try {
        const allUsers: AdminUser[] = [];
        let total = 0;

        do {
          const response = await fetch(
            `/api/admin/users?limit=${API_PAGE_SIZE}&offset=${allUsers.length}`,
            { cache: "no-store", signal: controller.signal },
          );
          const body = await response.json();
          if (!response.ok) {
            throw new Error(body.error ?? "Could not load registered users");
          }
          if (!Array.isArray(body.users) || typeof body.total !== "number") {
            throw new Error("The registered user list returned an invalid response.");
          }

          const batch = body.users as AdminUser[];
          allUsers.push(...batch);
          total = body.total;
          if (batch.length === 0 && allUsers.length < total) {
            throw new Error("Could not load the complete registered user list.");
          }
        } while (allUsers.length < total);

        if (active) setUsers(allUsers);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load registered users",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadUsers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((user) =>
      [
        user.full_name,
        user.username,
        user.username ? `@${user.username}` : null,
        user.phone,
        user.id,
      ].some((value) => (value ?? "").toLowerCase().includes(term)),
    );
  }, [query, users]);
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / TABLE_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * TABLE_PAGE_SIZE,
    currentPage * TABLE_PAGE_SIZE,
  );

  async function copyUserId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      toast.success("User ID copied.");
    } catch (copyError) {
      console.error("[Admin users] Could not copy user ID", copyError);
      toast.error("Could not copy user ID.");
    }
  }

  async function changeStatus(user: AdminUser) {
    const nextStatus = user.account_status === "active" ? "suspended" : "active";
    const action = nextStatus === "suspended" ? "suspend" : "reactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${user.full_name ?? user.username ?? "this user's"} account?`)) return;

    setUpdatingUserId(user.id);
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, accountStatus: nextStatus }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? `Could not ${action} account`);

      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, account_status: body.user.account_status } : item,
        ),
      );
      toast.success(`Account ${nextStatus === "suspended" ? "suspended" : "reactivated"}`);
    } catch (updateError) {
      toast.error(updateError instanceof Error ? updateError.message : `Could not ${action} account`);
    } finally {
      setUpdatingUserId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Administration</p>
          <h1 className="mt-1 text-2xl font-black text-[#132238]">
            Registered Users
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search profiles and manage account access.
          </p>
        </div>
        {!loading && !error && (
          <Badge className="border border-slate-200 bg-white text-slate-600">
            {users.length.toLocaleString("en-NG")} users
          </Badge>
        )}
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            aria-label="Search registered users"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            placeholder="Search name, username, phone or user ID"
          />
        </div>
        <p className="text-xs text-slate-500">
          {query.trim()
            ? `${filteredUsers.length.toLocaleString("en-NG")} matching users`
            : "All registered profiles"}
        </p>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-400">
            Loading registered users…
          </p>
        ) : null}
        {!loading && error && (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 px-4 py-10 text-center"
          >
            <p className="text-sm font-bold text-red-600">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((current) => current + 1)}
            >
              Try again
            </Button>
          </div>
        )}
        {!loading && !error && filteredUsers.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <Table className="min-w-[1050px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Full Name</TableHead>
                    <TableHead>User ID</TableHead>
                    <TableHead>Username</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Account Status</TableHead>
                    <TableHead>Registration Date</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedUsers.map((user) => {
                    const isActive = user.account_status === "active";
                    return (
                      <TableRow key={user.id}>
                        <TableCell className="font-bold text-[#132238]">
                          {user.full_name || "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-[210px] items-center gap-1">
                            <code
                              title={user.id}
                              className="max-w-[175px] truncate text-[11px] text-slate-500"
                            >
                              {user.id}
                            </code>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`Copy user ID ${user.id}`}
                              title="Copy user ID"
                              onClick={() => void copyUserId(user.id)}
                            >
                              <Copy size={13} />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          {user.username ? `@${user.username}` : "—"}
                        </TableCell>
                        <TableCell>{user.phone || "—"}</TableCell>
                        <TableCell>{user.location || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            className={
                              isActive
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                                : user.account_status === "suspended"
                                  ? "border border-amber-200 bg-amber-50 text-amber-700"
                                  : "border border-slate-200 bg-slate-50 text-slate-600"
                            }
                          >
                            {user.account_status || "Unknown"}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-slate-500">
                          {new Date(user.created_at).toLocaleDateString(
                            "en-NG",
                            { year: "numeric", month: "short", day: "numeric" },
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="outline" size="sm">
                                Manage
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/admin/users/${user.id}`}>
                                  View profile
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link href={`/admin/users/${user.id}#wallet`}>
                                  View wallet
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link
                                  href={`/admin/users/${user.id}#activity`}
                                >
                                  Review account activity
                                </Link>
                              </DropdownMenuItem>
                              {(user.account_status === "active" ||
                                user.account_status === "suspended") && (
                                <DropdownMenuItem
                                  variant={isActive ? "destructive" : "default"}
                                  disabled={updatingUserId === user.id}
                                  onSelect={(event) => {
                                    event.preventDefault();
                                    void changeStatus(user);
                                  }}
                                >
                                  {isActive
                                    ? "Suspend account"
                                    : "Reactivate account"}
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Showing {(currentPage - 1) * TABLE_PAGE_SIZE + 1}–
                {Math.min(
                  currentPage * TABLE_PAGE_SIZE,
                  filteredUsers.length,
                )}{" "}
                of {filteredUsers.length.toLocaleString("en-NG")} users
              </p>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>
                <span className="min-w-20 text-center text-xs font-bold text-slate-500">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
        {!loading && !error && filteredUsers.length === 0 && (
          <p className="py-12 text-center text-sm text-slate-400">
            {users.length
              ? "No users match your search."
              : "No users have registered yet."}
          </p>
        )}
      </section>
    </div>
  );
}
