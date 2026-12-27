"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type Product = {
  id: string;
  name: string;
  price: number | null;
  validity: string | null;
  uses: number;
  description: string | null;
  active: boolean;
};

const emptyForm = { name: "", price: "", validity: "30 days", uses: "1", description: "" };

export default function AdminProducts() {
  const [items, setItems] = useState<Product[]>([]);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetch("/api/admin/products")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load products");
        setItems(body.products ?? []);
      })
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not load products"));
  }, []);

  async function add() {
    const response = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const body = await response.json();
    if (!response.ok) {
      toast.error(body.error ?? "Could not add product");
      return;
    }
    setItems((rows) => [body.product, ...rows]);
    setForm(emptyForm);
    toast.success("Product added");
  }

  async function remove(id: string) {
    const response = await fetch(`/api/admin/products?id=${id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Could not delete product");
      return;
    }
    setItems((rows) => rows.filter((row) => row.id !== id));
    toast.success("Product deleted");
  }

  async function toggle(product: Product) {
    const response = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: product.id, active: !product.active }),
    });
    const body = await response.json();
    if (!response.ok) {
      toast.error(body.error ?? "Could not update product");
      return;
    }
    setItems((rows) => rows.map((row) => row.id === product.id ? body.product : row));
  }

  async function updateProduct(product: Product, field: "price" | "uses" | "description", value: string) {
    const payload =
      field === "price"
        ? { id: product.id, price: value === "" ? null : Number(value) }
        : field === "uses"
          ? { id: product.id, uses: Number(value) }
          : { id: product.id, description: value };
    const response = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) {
      toast.error(body.error ?? "Could not update product");
      return;
    }
    setItems((rows) => rows.map((row) => row.id === product.id ? body.product : row));
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.16em] text-[#ea1831]">Access products</p>
        <h1 className="mt-1 text-2xl font-black text-[#132238]">Withdrawal Keys</h1>
      </div>

      <section className="max-w-4xl rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-black">Create key product</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><Label>Name</Label><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-2" /></div>
          <div><Label>Price (NGN)</Label><Input value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value.replace(/\D/g, "") })} className="mt-2" /></div>
          <div><Label>Validity</Label><Input value={form.validity} onChange={(event) => setForm({ ...form, validity: event.target.value })} className="mt-2" /></div>
          <div><Label>Permitted uses</Label><Input value={form.uses} onChange={(event) => setForm({ ...form, uses: event.target.value.replace(/\D/g, "") })} className="mt-2" /></div>
          <div className="sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-2" /></div>
        </div>
        <Button onClick={add} className="mt-4 bg-[#ea1831] text-white">Add product</Button>
      </section>

      <section className="space-y-2">
        {items.map((product) => (
          <div key={product.id} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_150px_100px_32px] md:items-end">
            <div>
              <p className="font-black text-[#132238]">{product.name}</p>
              <Textarea
                defaultValue={product.description ?? ""}
                onBlur={(event) => {
                  if (event.target.value !== (product.description ?? "")) {
                    void updateProduct(product, "description", event.target.value);
                  }
                }}
                className="mt-2 min-h-16"
                aria-label={`${product.name} description`}
              />
            </div>
            <div>
              <Label>Price (NGN)</Label>
              <Input
                defaultValue={product.price ?? ""}
                onBlur={(event) => void updateProduct(product, "price", event.target.value)}
                className="mt-2"
              />
            </div>
            <div>
              <Label>Uses</Label>
              <Input
                defaultValue={String(product.uses)}
                onBlur={(event) => void updateProduct(product, "uses", event.target.value)}
                className="mt-2"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <Switch checked={product.active} onCheckedChange={() => toggle(product)} aria-label={`Toggle ${product.name}`} />
              <Button size="icon" variant="ghost" onClick={() => remove(product.id)} aria-label={`Deactivate ${product.name}`}>
                <Trash2 size={16} />
              </Button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
