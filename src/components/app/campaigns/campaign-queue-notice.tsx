export function CampaignQueueNotice({
  campaign,
  stats,
  now = Date.now(),
}: {
  campaign: {
    status: string;
    started_at?: string | null;
    scheduled_at?: string | null;
    created_at: string;
  };
  stats?: { pending: number; processing: number; sent: number; failed: number; skipped: number };
  now?: number;
}) {
  const started = Date.parse(campaign.started_at ?? campaign.scheduled_at ?? campaign.created_at);
  if (
    campaign.status !== "running" ||
    !stats ||
    !Number.isFinite(started) ||
    now - started < 15 * 60 * 1000 ||
    stats.pending + stats.processing === 0 ||
    stats.sent + stats.failed + stats.skipped > 0
  )
    return null;
  return (
    <div
      role="status"
      className="rounded-control border border-warning/30 bg-warning/10 p-4 text-sm space-y-1"
    >
      <p className="font-medium">
        Kampanye ini memiliki pesan dalam antrean tetapi belum ada pengiriman selesai setelah 15 menit.
      </p>
      <p>
        Periksa tab Pengiriman untuk melihat kesalahan. Administrator perlu memverifikasi jadwal
        dispatcher, log server, dan kesiapan rilis. Tugas cron yang hilang, pembaruan basis data
        yang belum diterapkan, atau token cron yang tidak cocok dapat menghentikan proses.
        Pesan akan tetap dalam antrean hingga pengiriman dilanjutkan.
      </p>
    </div>
  );
}
