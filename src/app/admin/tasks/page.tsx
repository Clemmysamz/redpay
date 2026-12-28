"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

type Task = {
  id: string;
  title: string;
  description: string | null;
  reward_amount: number;
  icon: string;
  task_type: string;
  is_active: boolean;
  daily_limit: number;
  created_at?: string;
  updated_at?: string;
};
type Submission = {
  id: string;
  task_id: string;
  user_id: string;
  reward: number;
  created_at: string;
  profile: { full_name: string; username: string } | null;
};
type TaskEditForm = {
  title: string;
  description: string;
  reward_amount: string;
  icon: string;
  task_type: string;
  daily_limit: string;
  is_active: boolean;
};

export default function AdminTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [form, setForm] = useState({ title: "", description: "", reward: "" });
  const [error, setError] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editForm, setEditForm] = useState<TaskEditForm | null>(null);
  const [savingTask, setSavingTask] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/tasks");
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load tasks");
      setTasks(body.tasks ?? []);
      setSubmissions(body.submissions ?? []);
      setError("");
    } catch (loadError) {
      console.error("[Admin tasks] Failed to load Supabase data", loadError);
      setError(
        loadError instanceof Error ? loadError.message : "Could not load tasks",
      );
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function createTask() {
    try {
      const response = await fetch("/api/admin/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not create task");
      setForm({ title: "", description: "", reward: "" });
      toast.success("Task saved to Supabase");
      await load();
    } catch (createError) {
      console.error("[Admin tasks] Failed to create task", createError);
      toast.error(
        createError instanceof Error
          ? createError.message
          : "Could not create task",
      );
    }
  }

  async function updateTask(task: Task, changes: Partial<Task>) {
    try {
      const response = await fetch("/api/admin/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, ...changes }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not update task");
      setTasks((items) =>
        items.map((item) => (item.id === task.id ? body.task : item)),
      );
      return true;
    } catch (updateError) {
      console.error("[Admin tasks] Failed to update task", updateError);
      toast.error(
        updateError instanceof Error
          ? updateError.message
          : "Could not update task",
      );
      return false;
    }
  }

  function openEditDialog(task: Task) {
    setEditingTask(task);
    setEditForm({
      title: task.title,
      description: task.description ?? "",
      reward_amount: String(task.reward_amount),
      icon: task.icon,
      task_type: task.task_type,
      daily_limit: String(task.daily_limit),
      is_active: task.is_active,
    });
  }

  function updateEditField<Key extends keyof TaskEditForm>(
    key: Key,
    value: TaskEditForm[Key],
  ) {
    setEditForm((current) =>
      current ? { ...current, [key]: value } : current,
    );
  }

  async function saveTask() {
    if (!editingTask || !editForm) return;
    const reward = Number(editForm.reward_amount);
    const dailyLimit = Number(editForm.daily_limit);
    if (
      !editForm.title.trim() ||
      !editForm.reward_amount.trim() ||
      !editForm.icon.trim() ||
      !editForm.task_type.trim() ||
      !Number.isFinite(reward) ||
      reward < 0 ||
      !Number.isInteger(dailyLimit) ||
      dailyLimit < 1
    ) {
      toast.error("Enter a title, icon, task type, valid reward, and daily limit.");
      return;
    }

    setSavingTask(true);
    const saved = await updateTask(editingTask, {
      title: editForm.title.trim(),
      description: editForm.description,
      reward_amount: reward,
      icon: editForm.icon.trim(),
      task_type: editForm.task_type.trim(),
      daily_limit: dailyLimit,
      is_active: editForm.is_active,
    });
    setSavingTask(false);
    if (saved) {
      setEditingTask(null);
      setEditForm(null);
      toast.success("Task updated");
    }
  }

  async function deleteTask() {
    if (!taskToDelete) return;
    const task = taskToDelete;
    setDeletingTaskId(task.id);
    try {
      const response = await fetch(
        `/api/admin/tasks?id=${encodeURIComponent(task.id)}`,
        { method: "DELETE" },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not delete task");
      setTasks((items) => items.filter((item) => item.id !== task.id));
      setSubmissions((items) =>
        items.filter((submission) => submission.task_id !== task.id),
      );
      setTaskToDelete(null);
      const deletedSubmissions = Number(body.deleted_submissions ?? 0);
      toast.success(
        deletedSubmissions > 0
          ? `Task and ${deletedSubmissions} submission record${deletedSubmissions === 1 ? "" : "s"} permanently deleted`
          : "Task permanently deleted",
      );
    } catch (deleteError) {
      console.error("[Admin tasks] Failed to delete task", deleteError);
      toast.error(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete task",
      );
    } finally {
      setDeletingTaskId(null);
    }
  }

  async function reviewSubmission(
    id: string,
    decision: "approved" | "rejected",
  ) {
    try {
      const response = await fetch("/api/admin/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completionId: id, decision }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not review submission");
      }
      toast.success(`Task submission ${decision}`);
      await load();
    } catch (reviewError) {
      console.error("[Admin tasks] Failed to review task submission", reviewError);
      toast.error(
        reviewError instanceof Error
          ? reviewError.message
          : "Could not review submission",
      );
    }
  }

  const canSaveEdit = Boolean(
    editForm?.title.trim() &&
      editForm.reward_amount.trim() &&
      editForm.icon.trim() &&
      editForm.task_type.trim() &&
      Number.isFinite(Number(editForm.reward_amount)) &&
      Number(editForm.reward_amount) >= 0 &&
      Number.isInteger(Number(editForm.daily_limit)) &&
      Number(editForm.daily_limit) >= 1,
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">
          Rewards
        </p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Daily Tasks</h1>
        <p className="mt-1 text-sm text-slate-500">
          Task definitions and submissions are stored in Supabase.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700"
        >
          {error}
        </p>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black text-[#132238]">Create task</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="new-task-title">Title</Label>
            <Input
              id="new-task-title"
              value={form.title}
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="new-task-description">Description</Label>
            <Input
              id="new-task-description"
              value={form.description}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor="new-task-reward">Reward (₦)</Label>
            <Input
              id="new-task-reward"
              inputMode="decimal"
              value={form.reward}
              onChange={(event) =>
                setForm({
                  ...form,
                  reward: event.target.value.replace(/[^\d.]/g, ""),
                })
              }
              className="mt-2"
            />
          </div>
        </div>
        <Button
          onClick={() => void createTask()}
          disabled={!form.title.trim() || !form.reward}
          className="mt-4 bg-[#ea1831] text-white"
        >
          <Plus size={16} className="mr-2" />
          Save task
        </Button>
      </section>

      <section className="space-y-2">
        <h2 className="font-black text-[#132238]">Task catalog</h2>
        {tasks.map((task) => (
          <article
            key={task.id}
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="min-w-0 flex-1">
              <p className="font-black text-[#132238]">{task.title}</p>
              <p className="mt-1 text-xs text-slate-500">
                {task.description || "No description"} · ₦
                {Number(task.reward_amount).toLocaleString("en-NG")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Type: {task.task_type} · Icon: {task.icon} · Daily limit:{" "}
                {task.daily_limit}
              </p>
            </div>
            <Switch
              checked={task.is_active}
              onCheckedChange={(isActive) =>
                void updateTask(task, { is_active: isActive })
              }
              aria-label={`${task.is_active ? "Deactivate" : "Activate"} ${task.title}`}
            />
            <span
              className={`text-xs font-bold ${
                task.is_active ? "text-emerald-600" : "text-slate-400"
              }`}
            >
              {task.is_active ? "Active" : "Inactive"}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openEditDialog(task)}
            >
              <Pencil size={14} className="mr-1.5" />
              Edit
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTaskToDelete(task)}
              className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
            >
              <Trash2 size={14} className="mr-1.5" />
              Delete
            </Button>
          </article>
        ))}
        {!tasks.length && !error && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">
            No tasks have been created yet.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black text-[#132238]">
          Awaiting review{" "}
          <span className="ml-1 text-sm text-slate-400">
            ({submissions.length})
          </span>
        </h2>
        {submissions.length ? (
          <div className="mt-3 divide-y">
            {submissions.map((submission) => {
              const task = tasks.find(
                (item) => item.id === submission.task_id,
              );
              return (
                <article
                  key={submission.id}
                  className="flex flex-wrap items-center gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#132238]">
                      {task?.title ?? "Task"} ·{" "}
                      {submission.profile?.full_name ?? "User"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      @{submission.profile?.username ?? "unknown"} · ₦
                      {Number(submission.reward).toLocaleString("en-NG")} ·{" "}
                      {new Date(submission.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() =>
                      void reviewSubmission(submission.id, "approved")
                    }
                    className="bg-emerald-600 text-white"
                  >
                    Approve &amp; credit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void reviewSubmission(submission.id, "rejected")
                    }
                    className="text-red-600"
                  >
                    Reject
                  </Button>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-400">
            No pending task submissions.
          </p>
        )}
      </section>

      <Dialog
        open={Boolean(editingTask)}
        onOpenChange={(open) => {
          if (!open && !savingTask) {
            setEditingTask(null);
            setEditForm(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto border-slate-200 bg-white text-[#132238] sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit task</DialogTitle>
            <DialogDescription>
              Update the task details and availability.
            </DialogDescription>
          </DialogHeader>
          {editForm && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="edit-task-title">Title</Label>
                  <Input
                    id="edit-task-title"
                    value={editForm.title}
                    onChange={(event) =>
                      updateEditField("title", event.target.value)
                    }
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-task-description">Description</Label>
                  <Input
                    id="edit-task-description"
                    value={editForm.description}
                    onChange={(event) =>
                      updateEditField("description", event.target.value)
                    }
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-task-reward">Reward (₦)</Label>
                  <Input
                    id="edit-task-reward"
                    type="number"
                    min="0"
                    step="0.01"
                    value={editForm.reward_amount}
                    onChange={(event) =>
                      updateEditField("reward_amount", event.target.value)
                    }
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-task-icon">Task icon</Label>
                  <Input
                    id="edit-task-icon"
                    value={editForm.icon}
                    onChange={(event) =>
                      updateEditField("icon", event.target.value)
                    }
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-task-type">Task type</Label>
                  <Input
                    id="edit-task-type"
                    value={editForm.task_type}
                    onChange={(event) =>
                      updateEditField("task_type", event.target.value)
                    }
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="edit-task-daily-limit">Daily limit</Label>
                  <Input
                    id="edit-task-daily-limit"
                    type="number"
                    min="1"
                    step="1"
                    value={editForm.daily_limit}
                    onChange={(event) =>
                      updateEditField("daily_limit", event.target.value)
                    }
                    className="mt-1.5"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-bold">Task availability</p>
                  <p className="text-xs text-slate-500">
                    {editForm.is_active ? "Active" : "Inactive"}
                  </p>
                </div>
                <Switch
                  checked={editForm.is_active}
                  onCheckedChange={(isActive) =>
                    updateEditField("is_active", isActive)
                  }
                  aria-label="Task active status"
                />
              </div>
              <Button
                type="button"
                onClick={() => void saveTask()}
                disabled={!canSaveEdit || savingTask}
                className="w-full bg-[#ea1831] text-white"
              >
                {savingTask ? "Saving…" : "Save changes"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={taskToDelete !== null}
        onOpenChange={(open) => {
          if (!open && deletingTaskId === null) setTaskToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently deleting {taskToDelete?.title} will also delete all
              of its pending and completed submission history. This action
              cannot be undone. Rewards already credited to users will not be
              reversed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingTaskId !== null}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              onClick={() => void deleteTask()}
              disabled={deletingTaskId !== null}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deletingTaskId ? "Deleting…" : "Delete permanently"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
