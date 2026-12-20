import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, ImagePlus, X } from "lucide-react";
import { useTenantCurrency } from "@/hooks/use-currency";
import {
  useProductCategories,
  useUpsertProduct,
  useProducts,
  useProductAttachments,
  useAddProductAttachment,
  useDeleteProductAttachment,
  useBundleItems,
  useAddBundleItem,
  useRemoveBundleItem,
  useBrands,
  useVariants,
  useUpsertVariant,
  useDeleteVariant,
  type ProductRow,
  type VariantRow,
} from "@/hooks/use-products";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  product?: ProductRow | null;
};

const DEFAULT_FORM: Partial<ProductRow> = {
  kind: "product",
  product_type: "physical",
  name: "",
  sku: "",
  barcode: "",
  price: 0,
  sale_price: null,
  currency: "USD",
  tax_rate: 0,
  is_taxable: false,
  track_inventory: false,
  stock_quantity: 0,
  low_stock_threshold: 0,
  unit: "unit",
  status: "active",
  availability: "in_stock",
  is_featured: false,
  description: "",
  category_id: null,
  brand_id: null,
  images: [],
  gallery: [],
  videos: [],
  tags: [],
  attributes: {},
  custom_fields: {},
};

export function ProductFormDialog({ open, onOpenChange, product }: Props) {
  // A new product is priced in the tenant's currency, not dollars. DEFAULT_FORM
  // is module scope so the override happens here, where the hook can be read.
  const tenantCurrency = useTenantCurrency();
  const upsert = useUpsertProduct();
  const { data: cats } = useProductCategories();
  const { data: brands } = useBrands();
  const { data: allProducts } = useProducts({});
  const isEdit = !!product?.id;

  const [form, setForm] = useState<Partial<ProductRow>>({
    ...DEFAULT_FORM,
    currency: tenantCurrency,
  });
  const [imageInput, setImageInput] = useState("");
  const [videoInput, setVideoInput] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [attrKey, setAttrKey] = useState("");
  const [attrVal, setAttrVal] = useState("");
  const [cfKey, setCfKey] = useState("");
  const [cfVal, setCfVal] = useState("");

  useEffect(() => {
    if (open) {
      setForm(
        product
          ? { ...DEFAULT_FORM, ...product, currency: product.currency ?? tenantCurrency }
          : { ...DEFAULT_FORM, currency: tenantCurrency },
      );
      setImageInput("");
      setVideoInput("");
      setTagInput("");
      setAttrKey("");
      setAttrVal("");
      setCfKey("");
      setCfVal("");
    }
  }, [open, product, tenantCurrency]);

  const set = <K extends keyof ProductRow>(k: K, v: ProductRow[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  const images = (form.images as string[] | undefined) ?? [];
  const gallery = (form.gallery as string[] | undefined) ?? [];
  const videos = (form.videos as string[] | undefined) ?? [];
  const tags = (form.tags as string[] | undefined) ?? [];
  const attrs = (form.attributes as Record<string, unknown> | undefined) ?? {};
  const customFields = (form.custom_fields as Record<string, unknown> | undefined) ?? {};

  const submit = async () => {
    if (!form.name?.trim()) {
      toast.error("Nama wajib diisi");
      return;
    }
    if (form.name.length > 200) {
      toast.error("Nama terlalu panjang");
      return;
    }
    try {
      await upsert.mutateAsync({
        ...(product?.id ? { id: product.id } : {}),
        ...form,
        name: form.name.trim(),
      } as Partial<ProductRow> & { name: string });
      toast.success(isEdit ? "Produk diperbarui" : "Produk dibuat");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit produk" : "Produk baru"}</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="general">
          <TabsList className="flex-wrap  ">
            <TabsTrigger value="general">Umum</TabsTrigger>
            <TabsTrigger value="pricing">Harga & Pajak</TabsTrigger>
            <TabsTrigger value="inventory">Inventaris</TabsTrigger>
            <TabsTrigger value="media">Media</TabsTrigger>
            <TabsTrigger value="attributes">Atribut</TabsTrigger>
            <TabsTrigger value="tags">Tag</TabsTrigger>
            <TabsTrigger value="custom">Kolom khusus</TabsTrigger>
            {isEdit && <TabsTrigger value="variants">Varian</TabsTrigger>}
            {isEdit && form.kind === "bundle" && (
              <TabsTrigger value="bundle">Isi paket</TabsTrigger>
            )}
            {isEdit && <TabsTrigger value="attachments">Lampiran</TabsTrigger>}
          </TabsList>

          <TabsContent value="general" className="space-y-4 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Label>Nama *</Label>
                <Input
                  value={form.name ?? ""}
                  maxLength={200}
                  onChange={(e) => set("name", e.target.value)}
                />
              </div>
              <div>
                <Label>Jenis</Label>
                <Select
                  value={form.kind ?? "product"}
                  onValueChange={(v) => set("kind", v as ProductRow["kind"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="product">Produk</SelectItem>
                    <SelectItem value="service">Layanan</SelectItem>
                    <SelectItem value="subscription">Langganan</SelectItem>
                    <SelectItem value="bundle">Paket</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Tipe</Label>
                <Select
                  value={form.product_type ?? "physical"}
                  onValueChange={(v) => set("product_type", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="physical">Fisik</SelectItem>
                    <SelectItem value="digital">Digital</SelectItem>
                    <SelectItem value="service">Layanan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={form.status ?? "active"} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Aktif</SelectItem>
                    <SelectItem value="draft">Draf</SelectItem>
                    <SelectItem value="archived">Diarsipkan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Ketersediaan</Label>
                <Select
                  value={form.availability ?? "in_stock"}
                  onValueChange={(v) => set("availability", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_stock">Tersedia</SelectItem>
                    <SelectItem value="out_of_stock">Habis</SelectItem>
                    <SelectItem value="preorder">Pra-pesan</SelectItem>
                    <SelectItem value="discontinued">Dihentikan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>SKU</Label>
                <Input
                  value={form.sku ?? ""}
                  maxLength={80}
                  onChange={(e) => set("sku", e.target.value)}
                />
              </div>
              <div>
                <Label>Kode batang</Label>
                <Input
                  value={form.barcode ?? ""}
                  maxLength={80}
                  onChange={(e) => set("barcode", e.target.value)}
                  placeholder="EAN / UPC / ISBN"
                />
              </div>
              <div>
                <Label>Kategori</Label>
                <Select
                  value={form.category_id ?? "none"}
                  onValueChange={(v) => set("category_id", v === "none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tanpa kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Tanpa kategori</SelectItem>
                    {(cats ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Merek</Label>
                <Select
                  value={form.brand_id ?? "none"}
                  onValueChange={(v) => set("brand_id", v === "none" ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tanpa merek" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Tanpa merek</SelectItem>
                    {(brands ?? []).map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2 flex items-center gap-3">
                <Switch
                  checked={!!form.is_featured}
                  onCheckedChange={(v) => set("is_featured", v)}
                />
                <Label>Produk unggulan</Label>
              </div>
              {form.kind !== "bundle" && (
                <div className="col-span-2">
                  <Label>Produk induk (varian dari)</Label>
                  <Select
                    value={form.parent_product_id ?? "none"}
                    onValueChange={(v) => {
                      const parent = v === "none" ? null : v;
                      set("parent_product_id", parent);
                      set("is_variant", !!parent);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Tidak ada (mandiri)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Tidak ada (mandiri)</SelectItem>
                      {(allProducts ?? [])
                        .filter((p) => p.id !== product?.id && !p.is_variant)
                        .map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="col-span-2">
                <Label>Deskripsi</Label>
                <RichTextarea
                  value={form.description ?? ""}
                  maxLength={4000}
                  rows={5}
                  onChange={(value) => set("description", value)}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="pricing" className="space-y-4 pt-4">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Harga</Label>
                <RupiahInput
                  value={form.price ?? 0}
                  onValueChange={(value) => set("price", value)}
                />
              </div>
              <div>
                <Label>Harga jual</Label>
                <RupiahInput
                  value={form.sale_price ?? ""}
                  onValueChange={(value) => set("sale_price", value === 0 ? null : value)}
                  placeholder="0 (opsional)"
                />
              </div>
              <div>
                <Label>Harga pokok</Label>
                <RupiahInput value={form.cost ?? 0} onValueChange={(value) => set("cost", value)} />
              </div>
              <div>
                <Label>Mata uang</Label>
                <Input
                  value={form.currency ?? tenantCurrency}
                  maxLength={4}
                  onChange={(e) => set("currency", e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <Label>Satuan</Label>
                <Input
                  value={form.unit ?? ""}
                  onChange={(e) => set("unit", e.target.value)}
                  placeholder="unit, jam, bulan"
                />
              </div>
              <div>
                <Label>Tarif pajak (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.tax_rate ?? 0}
                  onChange={(e) => set("tax_rate", Number(e.target.value))}
                />
              </div>
              <div className="flex items-center gap-3 pt-6 col-span-3">
                <Switch checked={!!form.is_taxable} onCheckedChange={(v) => set("is_taxable", v)} />
                <Label>Kena pajak</Label>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="inventory" className="space-y-4 pt-4">
            <div className="flex items-center gap-3">
              <Switch
                checked={!!form.track_inventory}
                onCheckedChange={(v) => set("track_inventory", v)}
              />
              <Label>Kelola inventaris</Label>
            </div>
            {form.track_inventory && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Jumlah stok</Label>
                  <Input
                    type="number"
                    value={form.stock_quantity ?? 0}
                    onChange={(e) => set("stock_quantity", Number(e.target.value))}
                  />
                </div>
                <div>
                  <Label>Batas stok rendah</Label>
                  <Input
                    type="number"
                    value={form.low_stock_threshold ?? 0}
                    onChange={(e) => set("low_stock_threshold", Number(e.target.value))}
                  />
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="media" className="space-y-6 pt-4">
            <MediaListEditor
              label="Gambar / galeri"
              placeholder="https://image.jpg"
              items={images}
              onChange={(v) => set("images", v as unknown as ProductRow["images"])}
              input={imageInput}
              setInput={setImageInput}
              preview="image"
            />
            <MediaListEditor
              label="Galeri tambahan"
              placeholder="https://image.jpg"
              items={gallery}
              onChange={(v) => setForm((p) => ({ ...p, gallery: v }))}
              input={""}
              setInput={() => {}}
              preview="image"
              inlineInput
            />
            <MediaListEditor
              label="Video"
              placeholder="https://youtu.be/... atau https://cdn/video.mp4"
              items={videos}
              onChange={(v) => setForm((p) => ({ ...p, videos: v }))}
              input={videoInput}
              setInput={setVideoInput}
              preview="video"
            />
          </TabsContent>

          <TabsContent value="attributes" className="space-y-4 pt-4">
            <p className="text-sm text-muted-foreground">
              Atribut pasangan kunci/nilai, seperti Warna: Merah, Bahan: Katun, Garansi: 2 tahun.
            </p>
            <div className="flex gap-2">
              <Input
                placeholder="Nama atribut"
                value={attrKey}
                onChange={(e) => setAttrKey(e.target.value)}
              />
              <Input
                placeholder="Nilai"
                value={attrVal}
                onChange={(e) => setAttrVal(e.target.value)}
              />
              <Button
                type="button"
                onClick={() => {
                  const k = attrKey.trim();
                  const v = attrVal.trim();
                  if (!k || !v) return;
                  set("attributes", { ...attrs, [k]: v } as unknown as ProductRow["attributes"]);
                  setAttrKey("");
                  setAttrVal("");
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-1">
              {Object.entries(attrs).map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-control border px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium">{k}:</span> {String(v)}
                  </div>
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => {
                      const next = { ...attrs };
                      delete next[k];
                      set("attributes", next as unknown as ProductRow["attributes"]);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {Object.keys(attrs).length === 0 && (
                <div className="text-sm text-muted-foreground">Belum ada atribut.</div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="tags" className="space-y-4 pt-4">
            <div className="flex gap-2">
              <Input
                placeholder="Tambah tag"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const t = tagInput.trim();
                    if (t && !tags.includes(t))
                      set("tags", [...tags, t] as unknown as ProductRow["tags"]);
                    setTagInput("");
                  }
                }}
              />
              <Button
                type="button"
                onClick={() => {
                  const t = tagInput.trim();
                  if (t && !tags.includes(t))
                    set("tags", [...tags, t] as unknown as ProductRow["tags"]);
                  setTagInput("");
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <Badge key={t} variant="secondary" className="gap-1">
                  {t}
                  <button
                    className="ml-1"
                    onClick={() =>
                      set("tags", tags.filter((x) => x !== t) as unknown as ProductRow["tags"])
                    }
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              {tags.length === 0 && (
                <div className="text-sm text-muted-foreground">Belum ada tag.</div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="custom" className="space-y-4 pt-4">
            <p className="text-sm text-muted-foreground">Kolom khusus sesuai alur kerja Anda.</p>
            <div className="flex gap-2">
              <Input
                placeholder="Nama kolom"
                value={cfKey}
                onChange={(e) => setCfKey(e.target.value)}
              />
              <Input placeholder="Nilai" value={cfVal} onChange={(e) => setCfVal(e.target.value)} />
              <Button
                type="button"
                onClick={() => {
                  const k = cfKey.trim();
                  const v = cfVal.trim();
                  if (!k) return;
                  set("custom_fields", {
                    ...customFields,
                    [k]: v,
                  } as unknown as ProductRow["custom_fields"]);
                  setCfKey("");
                  setCfVal("");
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-1">
              {Object.entries(customFields).map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-control border px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium">{k}:</span> {String(v)}
                  </div>
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => {
                      const next = { ...customFields };
                      delete next[k];
                      set("custom_fields", next as unknown as ProductRow["custom_fields"]);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {Object.keys(customFields).length === 0 && (
                <div className="text-sm text-muted-foreground">Belum ada kolom khusus.</div>
              )}
            </div>
          </TabsContent>

          {isEdit && <VariantsEditor productId={product!.id} />}
          {isEdit && form.kind === "bundle" && <BundleEditor bundleId={product!.id} />}
          {isEdit && <AttachmentsEditor productId={product!.id} />}
        </Tabs>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={submit} disabled={upsert.isPending}>
            {isEdit ? "Simpan perubahan" : "Buat"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RupiahInput({
  value,
  onValueChange,
  placeholder,
}: {
  value: number | string;
  onValueChange: (value: number) => void;
  placeholder?: string;
}) {
  const digits = String(value ?? "").replace(/\D/g, "");
  const amount = digits ? Number(digits) : 0;
  const formatted = amount
    ? `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(amount)}`
    : "";

  return (
    <Input
      inputMode="numeric"
      value={formatted}
      placeholder={placeholder ? `Rp ${placeholder}` : "Rp 0"}
      onChange={(event) => {
        const nextDigits = event.target.value.replace(/\D/g, "");
        onValueChange(nextDigits ? Number(nextDigits) : 0);
      }}
    />
  );
}

function MediaListEditor({
  label,
  placeholder,
  items,
  onChange,
  input,
  setInput,
  preview,
  inlineInput,
}: {
  label: string;
  placeholder: string;
  items: string[];
  onChange: (v: string[]) => void;
  input: string;
  setInput: (v: string) => void;
  preview: "image" | "video";
  inlineInput?: boolean;
}) {
  const [local, setLocal] = useState("");
  const value = inlineInput ? local : input;
  const setValue = inlineInput ? setLocal : setInput;
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            const u = value.trim();
            if (!u) return;
            try {
              new URL(u);
            } catch {
              toast.error("URL tidak valid");
              return;
            }
            onChange([...items, u]);
            setValue("");
          }}
        >
          <ImagePlus className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {items.map((url, i) => (
          <div
            key={`${url}-${i}`}
            className="relative group aspect-square rounded-control border overflow-hidden bg-muted"
          >
            {preview === "image" ? (
              <img src={url} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="p-2 text-xs break-all">{url}</div>
            )}
            <Button
              size="icon"
              variant="destructive"
              className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function VariantsEditor({ productId }: { productId: string }) {
  const { data: variants } = useVariants(productId);
  const upsert = useUpsertVariant();
  const del = useDeleteVariant();
  const [draft, setDraft] = useState<Partial<VariantRow>>({
    name: "",
    sku: "",
    price: null,
    stock_quantity: 0,
    options: {},
  });
  const [optKey, setOptKey] = useState("");
  const [optVal, setOptVal] = useState("");

  const opts = (draft.options as Record<string, string>) ?? {};

  return (
    <TabsContent value="variants" className="space-y-4 pt-4">
      <div className="rounded-control border p-3 space-y-2">
        <div className="grid grid-cols-4 gap-2">
          <Input
            placeholder="Nama varian *"
            value={draft.name ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          />
          <Input
            placeholder="SKU"
            value={draft.sku ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, sku: e.target.value }))}
          />
          <Input
            type="number"
            step="0.01"
            placeholder="Harga"
            value={draft.price ?? ""}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                price: e.target.value === "" ? null : Number(e.target.value),
              }))
            }
          />
          <Input
            type="number"
            placeholder="Stok"
            value={draft.stock_quantity ?? 0}
            onChange={(e) => setDraft((d) => ({ ...d, stock_quantity: Number(e.target.value) }))}
          />
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="Opsi (mis. Warna)"
            value={optKey}
            onChange={(e) => setOptKey(e.target.value)}
          />
          <Input
            placeholder="Nilai (mis. Merah)"
            value={optVal}
            onChange={(e) => setOptVal(e.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const k = optKey.trim();
              const v = optVal.trim();
              if (!k || !v) return;
              setDraft((d) => ({
                ...d,
                options: { ...((d.options as Record<string, string>) ?? {}), [k]: v },
              }));
              setOptKey("");
              setOptVal("");
            }}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {Object.keys(opts).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {Object.entries(opts).map(([k, v]) => (
              <Badge key={k} variant="secondary">
                {k}: {v}
              </Badge>
            ))}
          </div>
        )}
        <Button
          size="sm"
          onClick={async () => {
            if (!draft.name?.trim()) {
              toast.error("Nama varian wajib diisi");
              return;
            }
            await upsert.mutateAsync({
              ...draft,
              product_id: productId,
              name: draft.name.trim(),
            } as Partial<VariantRow> & { product_id: string; name: string });
            setDraft({ name: "", sku: "", price: null, stock_quantity: 0, options: {} });
            toast.success("Varian ditambahkan");
          }}
        >
          <Plus className="h-4 w-4 " /> Tambah varian
        </Button>
      </div>
      <div className="space-y-1">
        {(variants ?? []).map((v) => (
          <div
            key={v.id}
            className="flex items-center justify-between rounded-control border px-3 py-2 text-sm"
          >
            <div className="min-w-0">
              <div className="font-medium truncate">{v.name}</div>
              <div className="text-xs text-muted-foreground truncate">
                {v.sku ? `SKU ${v.sku} • ` : ""}
                {v.price != null ? `${v.price} • ` : ""}
                Stock {v.stock_quantity}
                {Object.keys(v.options ?? {}).length > 0
                  ? ` • ${Object.entries(v.options)
                      .map(([k, x]) => `${k}: ${x}`)
                      .join(", ")}`
                  : ""}
              </div>
            </div>
            <Button
              size="icon"
              variant="outline"
              onClick={() => del.mutate({ id: v.id, productId })}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {(variants ?? []).length === 0 && (
          <div className="text-sm text-muted-foreground">Belum ada varian.</div>
        )}
      </div>
    </TabsContent>
  );
}

function BundleEditor({ bundleId }: { bundleId: string }) {
  const { data: items } = useBundleItems(bundleId);
  const { data: products } = useProducts({});
  const add = useAddBundleItem();
  const remove = useRemoveBundleItem();
  const [pid, setPid] = useState<string>("");
  const [qty, setQty] = useState<number>(1);
  const map = new Map((products ?? []).map((p) => [p.id, p]));

  return (
    <TabsContent value="bundle" className="space-y-4 pt-4">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Label>Tambah produk</Label>
          <Select value={pid} onValueChange={setPid}>
            <SelectTrigger>
              <SelectValue placeholder="Pilih produk" />
            </SelectTrigger>
            <SelectContent>
              {(products ?? [])
                .filter((p) => p.id !== bundleId && p.kind !== "bundle")
                .map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-24">
          <Label>Jml</Label>
          <Input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
          />
        </div>
        <Button
          onClick={async () => {
            if (!pid) return;
            await add.mutateAsync({ bundle_id: bundleId, product_id: pid, quantity: qty });
            setPid("");
            setQty(1);
          }}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      <div className="space-y-1">
        {(items ?? []).map((it) => {
          const p = map.get(it.product_id);
          return (
            <div
              key={it.id}
              className="flex items-center justify-between rounded-control border px-3 py-2 text-sm"
            >
              <div>
                <div className="font-medium">{p?.name ?? "Tidak diketahui"}</div>
                <div className="text-xs text-muted-foreground">Jml {it.quantity}</div>
              </div>
              <Button
                size="icon"
                variant="outline"
                onClick={() => remove.mutate({ id: it.id, bundleId })}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          );
        })}
        {(items ?? []).length === 0 && (
          <div className="text-sm text-muted-foreground">Belum ada item dalam paket ini.</div>
        )}
      </div>
    </TabsContent>
  );
}

function AttachmentsEditor({ productId }: { productId: string }) {
  const { data: atts } = useProductAttachments(productId);
  const add = useAddProductAttachment();
  const remove = useDeleteProductAttachment();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");

  return (
    <TabsContent value="attachments" className="space-y-4 pt-4">
      <div className="grid grid-cols-2 gap-2 items-end">
        <div>
          <Label>Nama</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <Label>URL</Label>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
          </div>
          <Button
            onClick={async () => {
              const n = name.trim();
              const u = url.trim();
              if (!n || !u) return;
              try {
                new URL(u);
              } catch {
                toast.error("URL tidak valid");
                return;
              }
              await add.mutateAsync({ product_id: productId, name: n, url: u });
              setName("");
              setUrl("");
            }}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="space-y-1">
        {(atts ?? []).map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between rounded-control border px-3 py-2 text-sm"
          >
            <a
              href={a.url}
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium hover:underline truncate"
            >
              {a.name}
            </a>
            <Button
              size="icon"
              variant="outline"
              onClick={() => remove.mutate({ id: a.id, productId })}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {(atts ?? []).length === 0 && (
          <div className="text-sm text-muted-foreground">Belum ada lampiran.</div>
        )}
      </div>
    </TabsContent>
  );
}
