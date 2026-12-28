import { NextRequest, NextResponse } from "next/server";
import {
  getAdminApiAccess,
  getAdminDatabaseAccess,
} from "@/lib/supabase/admin";
import { logSupabaseError } from "@/lib/supabase/logging";
import { writeActivityNotification } from "@/lib/notifications";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const [tasksResult, submissionsResult] = await Promise.all([
    access.supabase.from("daily_tasks").select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").order("created_at", { ascending: false }),
    access.supabase.from("user_task_completions").select("*").eq("status", "pending").order("created_at", { ascending: true }),
  ]);
  if (tasksResult.error) logSupabaseError("GET /api/admin/tasks daily_tasks", tasksResult.error);
  if (submissionsResult.error) logSupabaseError("GET /api/admin/tasks user_task_completions", submissionsResult.error);
  if (tasksResult.error || submissionsResult.error) {
    return NextResponse.json({ error: "Could not load tasks and submissions" }, { status: 500 });
  }

  const userIds = [...new Set((submissionsResult.data ?? []).map((item) => item.user_id))];
  const profilesResult = userIds.length
    ? await access.supabase.from("profiles").select("id,full_name,username").in("id", userIds)
    : { data: [], error: null };
  if (profilesResult.error) logSupabaseError("GET /api/admin/tasks profiles", profilesResult.error);
  if (profilesResult.error) {
    return NextResponse.json({ error: "Could not load task submitter profiles" }, { status: 500 });
  }

  const profilesById = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]));
  const submissions = (submissionsResult.data ?? []).map((item) => ({
    ...item,
    profile: profilesById.get(item.user_id) ?? null,
  }));
  return NextResponse.json({ tasks: tasksResult.data ?? [], submissions });
}

export async function POST(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  const body = await request.json();
  const title = String(body.title ?? "").trim();
  const description = String(body.description ?? "").trim();
  const reward = Number(body.reward);
  if (!title || !Number.isFinite(reward) || reward < 0) {
    return NextResponse.json({ error: "A task title and non-negative reward are required" }, { status: 400 });
  }

  const { data, error } = await access.supabase.from("daily_tasks").insert({
    title,
    description,
    reward_amount: reward,
    is_active: true,
  }).select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").single();
  if (error) {
    logSupabaseError("POST /api/admin/tasks insert daily_tasks", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ task: data });
}

export async function PATCH(request: NextRequest) {
  const access = await getAdminDatabaseAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!requestBody || typeof requestBody !== "object" || Array.isArray(requestBody)) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const body = requestBody as Record<string, unknown>;

  if (typeof body.completionId === "string" && body.completionId.trim()) {
    const decision = body.decision;
    const completionId = body.completionId.trim();
    if (!UUID_PATTERN.test(completionId)) {
      return NextResponse.json({ error: "A valid completion id is required" }, { status: 400 });
    }
    if (decision !== "approved" && decision !== "rejected") {
      return NextResponse.json({ error: "Decision must be approved or rejected" }, { status: 400 });
    }
    const { data: completion, error: completionError } = await access.supabase
      .from("user_task_completions")
      .select("user_id,task_id,reward")
      .eq("id", completionId)
      .maybeSingle();
    if (completionError) {
      logSupabaseError("PATCH /api/admin/tasks notification completion lookup", completionError);
    }

    const { data, error } = await access.supabase.rpc("review_task_completion", {
      p_completion_id: completionId,
      p_decision: decision,
    });
    if (error) {
      logSupabaseError("PATCH /api/admin/tasks review_task_completion", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (completion?.user_id) {
      const approved = decision === "approved";
      const eventId = `task:${completionId}:${decision}`;
      await writeActivityNotification({
        context: "PATCH /api/admin/tasks task review notification",
        userId: completion.user_id,
        title: approved ? "Task reward credited" : "Task submission reviewed",
        message: approved
          ? "Your task submission was approved and its reward has been credited to your wallet."
          : "Your task submission was reviewed and was not approved.",
        notificationType: "task_completed",
        data: {
          eventId,
          completionId,
          taskId: completion.task_id,
          reward: Number(completion.reward),
          decision,
        },
        idempotencyKey: { value: eventId },
      });
    } else {
      console.error(`[PATCH /api/admin/tasks] Task review ${completionId} succeeded, but its owner could not be found for notification.`);
    }

    return NextResponse.json({ submission: data });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "A valid task id is required" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  const hasField = (field: string) => Object.prototype.hasOwnProperty.call(body, field);

  if (hasField("title")) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "Task title cannot be empty" }, { status: 400 });
    }
    updates.title = body.title.trim();
  }
  if (hasField("description")) {
    if (typeof body.description !== "string") {
      return NextResponse.json({ error: "Task description must be text" }, { status: 400 });
    }
    updates.description = body.description.trim();
  }
  if (hasField("reward_amount") || hasField("reward")) {
    const rewardValue = hasField("reward_amount") ? body.reward_amount : body.reward;
    const reward = typeof rewardValue === "number"
      ? rewardValue
      : typeof rewardValue === "string" && rewardValue.trim()
        ? Number(rewardValue)
        : Number.NaN;
    if (!Number.isFinite(reward) || reward < 0) {
      return NextResponse.json({ error: "Reward must be a non-negative number" }, { status: 400 });
    }
    updates.reward_amount = reward;
  }
  if (hasField("icon")) {
    if (typeof body.icon !== "string" || !body.icon.trim()) {
      return NextResponse.json({ error: "Task icon cannot be empty" }, { status: 400 });
    }
    updates.icon = body.icon.trim();
  }
  if (hasField("task_type")) {
    if (typeof body.task_type !== "string" || !body.task_type.trim()) {
      return NextResponse.json({ error: "Task type cannot be empty" }, { status: 400 });
    }
    updates.task_type = body.task_type.trim();
  }
  if (hasField("daily_limit")) {
    const dailyLimit = Number(body.daily_limit);
    if (!Number.isInteger(dailyLimit) || dailyLimit < 1) {
      return NextResponse.json({ error: "Daily limit must be a positive whole number" }, { status: 400 });
    }
    updates.daily_limit = dailyLimit;
  }
  if (hasField("is_active")) {
    if (typeof body.is_active !== "boolean") {
      return NextResponse.json({ error: "Task active status must be a boolean" }, { status: 400 });
    }
    updates.is_active = body.is_active;
  }
  if (!Object.keys(updates).length) {
    return NextResponse.json({ error: "A task id and valid changes are required" }, { status: 400 });
  }

  const { data, error } = await access.supabase.from("daily_tasks").update(updates).eq("id", id)
    .select("id,title,description,reward_amount,icon,task_type,is_active,daily_limit,created_at,updated_at").single();
  if (error) {
    logSupabaseError("PATCH /api/admin/tasks update daily_tasks", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ task: data });
}

export async function DELETE(request: NextRequest) {
  const access = await getAdminApiAccess();
  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }
  const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "A valid task id is required" }, { status: 400 });
  }

  const { data, error } = await access.service.rpc("admin_delete_daily_task", {
    p_task_id: id,
  });
  if (error) {
    logSupabaseError("DELETE /api/admin/tasks admin_delete_daily_task", error);
    if (error.code === "P0002") {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json(
      { error: "Could not permanently delete task and its submissions" },
      { status: 500 },
    );
  }

  return NextResponse.json(data);
}
