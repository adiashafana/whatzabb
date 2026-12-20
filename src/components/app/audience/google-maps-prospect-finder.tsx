import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, MapPin, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  convertGoogleMapsProspectsToContacts,
  listGoogleMapsPlaceIds,
  removeGoogleMapsPlaceId,
  saveGoogleMapsPlaceIds,
  searchGoogleMapsPlaces,
} from "@/lib/marketing/google-maps-prospects.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type PlacePreview = {
  placeId: string;
  name: string;
  address: string;
  phone: string;
  website: string;
  mapsUrl: string;
  rating?: number;
  ratingCount?: number;
};

function errorMessage(error: unknown) {
  if (!(error instanceof Error)) return "Terjadi kesalahan.";
  if (error.message === "Workspace access denied.") {
    return "Akses workspace ditolak.";
  }
  if (/aborted|abort/i.test(error.message)) {
    return "Waktu pencarian habis. Silakan coba lagi.";
  }
  return error.message;
}

export function GoogleMapsProspectFinder() {
  const { active } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlacePreview[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const searchFn = useServerFn(searchGoogleMapsPlaces);
  const listFn = useServerFn(listGoogleMapsPlaceIds);
  const saveFn = useServerFn(saveGoogleMapsPlaceIds);
  const removeFn = useServerFn(removeGoogleMapsPlaceId);
  const convertFn = useServerFn(convertGoogleMapsProspectsToContacts);

  const savedQuery = useQuery({
    queryKey: ["google-maps-prospect-ids", active?.id],
    enabled: !!active?.id,
    queryFn: () => listFn({ data: { workspaceId: active!.id } }),
  });

  const search = useMutation({
    mutationFn: () => {
      if (!active?.id) throw new Error("Pilih workspace terlebih dahulu.");
      return searchFn({ data: { workspaceId: active.id, query: query.trim() } });
    },
    onMutate: () => {
      setResults([]);
      setSelected(new Set());
    },
    onSuccess: (places) => {
      setResults(places);
      setSelected(new Set());
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const save = useMutation({
    mutationFn: (places: PlacePreview[]) => {
      if (!active?.id) throw new Error("Pilih workspace terlebih dahulu.");
      return saveFn({ data: { workspaceId: active.id, places } });
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["google-maps-prospect-ids", active?.id] });
      setSelected(new Set());
      toast.success(`${result.saved} prospek disimpan`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (placeId: string) => {
      if (!active?.id) throw new Error("Pilih workspace terlebih dahulu.");
      return removeFn({ data: { workspaceId: active.id, placeId } });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["google-maps-prospect-ids", active?.id] }),
    onError: (error) => toast.error(errorMessage(error)),
  });

  const convertToContacts = useMutation({
    mutationFn: (placeIds: string[]) => {
      if (!active?.id) throw new Error("Pilih workspace terlebih dahulu.");
      return convertFn({ data: { workspaceId: active.id, placeIds } });
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["audience-contacts"] });
      toast.success(
        `${result.created} kontak dibuat${result.skipped ? ` · ${result.skipped} dilewati` : ""}`,
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const toggleSelected = (placeId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(placeId)) next.delete(placeId);
      else next.add(placeId);
      return next;
    });
  };

  return (
    <Card className="p-4 space-y-4">
      <div>
        <div className="flex items-center gap-2 font-semibold">
          <MapPin className="h-4 w-4 text-primary" />
          Temukan prospek di{" "}
          <span translate="no" className="font-normal">
            Google Maps
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Cari bisnis berdasarkan kategori dan lokasi, lalu simpan detail prospek yang dibutuhkan
          untuk tindak lanjut kampanye.
        </p>
      </div>

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          search.mutate();
        }}
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Contoh: kafe di Bandung"
          aria-label="Kategori bisnis dan lokasi"
          maxLength={200}
        />
        <Button type="submit" disabled={query.trim().length < 2 || search.isPending}>
          <Search className="mr-2 h-4 w-4" />
          {search.isPending ? "Mencari..." : "Cari"}
        </Button>
      </form>

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {results.length} hasil · data dari <span translate="no">Google Maps</span>
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={selected.size === 0 || save.isPending}
              onClick={() => save.mutate(results.filter((place) => selected.has(place.placeId)))}
            >
              Simpan {selected.size ? `(${selected.size}) prospek` : "prospek"}
            </Button>
          </div>
          <ul className="space-y-2">
            {results.map((place) => (
              <li
                key={place.placeId}
                className="flex items-start gap-3 rounded-control border border-border p-3"
              >
                <input
                  type="checkbox"
                  className="mt-1 accent-primary"
                  checked={selected.has(place.placeId)}
                  onChange={() => toggleSelected(place.placeId)}
                  aria-label={`Pilih ${place.name}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{place.name}</div>
                  {place.address && (
                    <div className="text-xs text-muted-foreground">{place.address}</div>
                  )}
                  {place.phone && (
                    <div className="mt-1 text-xs text-muted-foreground">{place.phone}</div>
                  )}
                  {place.rating !== undefined && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      {place.rating.toFixed(1)} ★
                      {place.ratingCount !== undefined
                        ? ` · ${place.ratingCount.toLocaleString("id-ID")} ulasan`
                        : ""}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    <a
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                      href={place.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Buka di <span translate="no">Google Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {place.website && (
                      <a
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                        href={place.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Situs bisnis
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {search.isSuccess && results.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Tidak ada hasil. Coba ubah kategori atau lokasi.
        </p>
      )}

      <div className="border-t border-border pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-sm font-medium">Prospek tersimpan</div>
          {(savedQuery.data ?? []).length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={convertToContacts.isPending}
              onClick={() =>
                convertToContacts.mutate((savedQuery.data ?? []).map((row) => row.place_id))
              }
            >
              Simpan Semua ke Kontak
            </Button>
          )}
        </div>
        {savedQuery.isLoading ? (
          <p className="text-xs text-muted-foreground">Memuat...</p>
        ) : savedQuery.isError ? (
          <p className="text-xs text-destructive">{errorMessage(savedQuery.error)}</p>
        ) : (savedQuery.data ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada prospek yang disimpan.</p>
        ) : (
          <ul className="space-y-2">
            {savedQuery.data?.map((row) => (
              <li
                key={row.place_id}
                className="flex items-start gap-3 rounded-control border border-border p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {row.business_name || "Nama bisnis tidak tersedia"}
                  </div>
                  {row.address && (
                    <div className="text-xs text-muted-foreground">{row.address}</div>
                  )}
                  {row.phone && (
                    <div className="mt-1 text-xs text-muted-foreground">{row.phone}</div>
                  )}
                  {row.rating !== null && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      {Number(row.rating).toFixed(1)} ★
                      {row.rating_count !== null
                        ? ` · ${row.rating_count.toLocaleString("id-ID")} ulasan`
                        : ""}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    <a
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                      href={
                        row.maps_url ||
                        `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(row.place_id)}`
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Buka di <span translate="no">Google Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {row.website && (
                      <a
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                        href={row.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Situs bisnis
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => remove.mutate(row.place_id)}
                  disabled={remove.isPending}
                  aria-label="Hapus prospek"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={convertToContacts.isPending}
                  onClick={() => convertToContacts.mutate([row.place_id])}
                >
                  Simpan ke Kontak
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Detail bisnis disimpan sebagai referensi prospek, bukan sebagai kontak yang sudah disetujui.
        Pastikan penggunaan nomor telepon dan kampanye mematuhi izin serta ketentuan Google dan
        peraturan pemasaran yang berlaku.
      </p>
    </Card>
  );
}
