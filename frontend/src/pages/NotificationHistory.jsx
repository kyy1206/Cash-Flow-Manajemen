import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/useAuth';
import InsightsLayout from '../components/InsightsLayout';
import './NotificationHistory.css';

const notificationPresentation = {
  expense_request_pending: { label: 'Pengajuan menunggu approval', category: 'approval', icon: '✓', tone: 'warning' },
  transaction_owner_review: { label: 'Pengeluaran Supervisor menunggu Owner', category: 'approval', icon: '✓', tone: 'warning' },
  transaction_owner_approved: { label: 'Pengeluaran Supervisor disetujui Owner', category: 'approval', icon: '✓', tone: 'general' },
  transaction_owner_revision: { label: 'Pengeluaran Supervisor perlu diperbaiki', category: 'approval', icon: '!', tone: 'warning' },
  reconciliation_pending: { label: 'Rekonsiliasi menunggu review', category: 'reconciliation', icon: '↔', tone: 'warning' },
  budget_warning: { label: 'Anggaran mendekati batas', category: 'budget', icon: '!', tone: 'warning' },
  budget_critical: { label: 'Anggaran kritis', category: 'budget', icon: '!', tone: 'critical' },
  budget_overbudget: { label: 'Anggaran terlampaui', category: 'budget', icon: '↗', tone: 'critical' },
  budget_adjustment_request: { label: 'Permintaan penyesuaian anggaran', category: 'budget', icon: '⇄', tone: 'general' },
  debt_escalation: { label: 'Tagihan supplier diteruskan', category: 'debt', icon: '⇢', tone: 'warning' },
  debt_follow_up: { label: 'Arahan follow-up piutang', category: 'debt', icon: '↗', tone: 'general' },
  debt_approval_pending: { label: 'Persetujuan utang/piutang menunggu', category: 'debt', icon: '✓', tone: 'warning' },
  debt_approval_decided: { label: 'Keputusan Owner atas utang/piutang', category: 'debt', icon: '✓', tone: 'general' },
  subscription_due: { label: 'Pengingat tagihan rutin', category: 'subscription', icon: '↻', tone: 'subscription' },
};

const emptySummary = {
  total: 0,
  unread_count: 0,
  budget_count: 0,
  subscription_count: 0,
  debt_count: 0,
  approval_count: 0,
  reconciliation_count: 0,
};

const dateTimeLabel = (value) => {
  if (!value) return 'Waktu tidak tersedia';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak tersedia';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const NotificationHistory = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const isSupervisor = user?.role === 'supervisor';
  const canViewBudgets = ['owner', 'supervisor'].includes(user?.role);
  const [notifications, setNotifications] = useState([]);
  const [summary, setSummary] = useState(emptySummary);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [filters, setFilters] = useState({ category: 'all', status: 'all', search: '' });
  const [currentPage, setCurrentPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [reviewQueue, setReviewQueue] = useState({ approval: 0, revisions: 0, reconciliation: 0, recount: 0 });
  const [reviewQueueLoading, setReviewQueueLoading] = useState(isSupervisor);
  const [reviewQueueError, setReviewQueueError] = useState('');
  const [reviewQueueRefresh, setReviewQueueRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const response = await api.get('/notifications', {
          params: {
            page: currentPage,
            category: filters.category,
            status: filters.status,
            search: filters.search.trim() || undefined,
          },
          signal: controller.signal,
        });
        const paginated = response.data.data;
        setNotifications(paginated.data);
        setSummary(response.data.summary ?? {
          ...emptySummary,
          total: paginated.total,
          unread_count: response.data.unread_count,
        });
        setPagination({
          current_page: paginated.current_page,
          last_page: paginated.last_page,
          total: paginated.total,
        });
      } catch (requestError) {
        if (requestError.code !== 'ERR_CANCELED') {
          setError(requestError.response?.data?.message ?? 'Notifikasi gagal dimuat. Coba lagi.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.search ? 250 : 0);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [currentPage, filters, refreshKey]);

  useEffect(() => {
    if (!isSupervisor) return undefined;
    const controller = new AbortController();
    const loadReviewQueue = async () => {
      setReviewQueueLoading(true);
      setReviewQueueError('');
      try {
        const [requestResponse, reconciliationResponse] = await Promise.all([
          api.get('/expense-requests', { params: { page: 1, status: 'pending' }, signal: controller.signal }),
          api.get('/reconciliations', { params: { page: 1, status: 'pending' }, signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const requestSummary = requestResponse.data.summary ?? {};
        const reconciliationSummary = reconciliationResponse.data.summary ?? {};
        setReviewQueue({
          approval: requestSummary.pending_count ?? 0,
          revisions: requestSummary.needs_revision_count ?? 0,
          reconciliation: reconciliationSummary.pending_count ?? 0,
          recount: reconciliationSummary.needs_recount_count ?? 0,
        });
      } catch (requestError) {
        if (requestError.code !== 'ERR_CANCELED') {
          setReviewQueueError(requestError.response?.data?.message ?? 'Ringkasan antrean review gagal dimuat.');
        }
      } finally {
        if (!controller.signal.aborted) setReviewQueueLoading(false);
      }
    };
    loadReviewQueue();
    return () => controller.abort();
  }, [isSupervisor, reviewQueueRefresh]);

  const updateFilter = (key, value) => {
    setCurrentPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const handleMarkRead = async (notification) => {
    setBusyId(notification.id);
    setActionError('');
    try {
      await api.post(`/notifications/${notification.id}/read`);
      setCurrentPage(1);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setActionError(requestError.response?.data?.message ?? 'Notifikasi gagal ditandai dibaca. Coba lagi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setActionError('');
    try {
      await api.post('/notifications/read-all');
      setCurrentPage(1);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setActionError(requestError.response?.data?.message ?? 'Notifikasi gagal ditandai dibaca. Coba lagi.');
    } finally {
      setMarkingAll(false);
    }
  };

  const categoryTabs = [
    { value: 'all', label: 'Semua', count: summary.total },
    { value: 'approval', label: 'Approval', count: summary.approval_count },
    { value: 'reconciliation', label: 'Rekonsiliasi', count: summary.reconciliation_count },
    { value: 'budget', label: 'Anggaran', count: summary.budget_count },
    { value: 'subscription', label: 'Tagihan rutin', count: summary.subscription_count },
    { value: 'debt', label: 'Utang & piutang', count: summary.debt_count },
  ];

  return (
    <InsightsLayout
      active="notifications"
      title={isOwner ? 'Notifikasi & Peringatan' : isSupervisor ? 'Notifikasi & Alert Supervisor' : 'Notifikasi Saya'}
      eyebrow={isOwner ? 'PEMANTAUAN OWNER' : isSupervisor ? 'PENGAWASAN OPERASIONAL' : 'PEMBARUAN AKUN'}
      unreadCount={summary.unread_count}
    >
      <div className="notification-page">
        <section className="notification-page-heading">
          <div>
            <p>{isSupervisor
              ? 'Pantau pemberitahuan pengajuan dan rekonsiliasi, serta permintaan utang/piutang yang perlu ditindaklanjuti.'
              : isOwner
                ? 'Pantau peringatan anggaran, tagihan rutin, dan permintaan utang/piutang yang menunggu keputusan Anda.'
                : 'Pantau pemberitahuan yang ditujukan ke akun Anda.'}</p>
          </div>
          <button
            type="button"
            className="notification-mark-all"
            onClick={handleMarkAllRead}
            disabled={!summary.unread_count || markingAll}
            title="Menandai semua notifikasi akun, bukan hanya hasil filter saat ini"
          >
            {markingAll ? 'Memperbarui...' : 'Tandai semua dibaca'}
          </button>
        </section>

        <section className="notification-scope-note" aria-label="Batas fungsi notifikasi">
          <strong>{isOwner ? 'Pemantauan Owner' : isSupervisor ? 'Ruang lingkup Supervisor' : 'Notifikasi akun'}</strong>
          <p>
            {isSupervisor
              ? 'Feed berisi notifikasi aplikasi untuk approval, rekonsiliasi, anggaran, tagihan, serta status permintaan utang/piutang. Tindakan pencatatan dilakukan pada halaman alurnya; kanal WhatsApp dan Push belum tersedia.'
              : isOwner
              ? 'Daftar ini hanya memuat notifikasi akun Owner. Permintaan utang/piutang dapat disetujui atau ditolak pada halaman alurnya.'
              : 'Daftar ini hanya memuat notifikasi akun Anda.'} Belum ada deteksi fraud POS.
          </p>
        </section>

        {isSupervisor && (
          <section className="notification-review-queue" aria-label="Ringkasan antrean tindakan Supervisor">
            <div className="notification-review-queue-heading">
              <div><span className="notification-eyebrow">ALUR KERJA</span><h2>Antrean yang perlu ditinjau</h2></div>
              <span>{reviewQueueLoading ? 'Memuat...' : 'Data alur aktif'}</span>
            </div>
            {reviewQueueError && (
              <div className="notification-message error" role="alert">
                <span>{reviewQueueError}</span>
                <button type="button" onClick={() => setReviewQueueRefresh((current) => current + 1)}>Coba lagi</button>
              </div>
            )}
            <div className="notification-review-queue-grid">
              <article>
                <span>Pengajuan menunggu approval</span>
                <strong>{reviewQueueLoading || reviewQueueError ? '—' : reviewQueue.approval}</strong>
                <small>{reviewQueueError ? 'Ringkasan antrean tidak tersedia' : `${reviewQueue.revisions} pengajuan menunggu perbaikan Staff`}</small>
                <Link to="/requests">Buka pusat approval <span>→</span></Link>
              </article>
              <article>
                <span>Rekonsiliasi perlu tindakan</span>
                <strong>{reviewQueueLoading || reviewQueueError ? '—' : reviewQueue.reconciliation + reviewQueue.recount}</strong>
                <small>{reviewQueueError ? 'Ringkasan antrean tidak tersedia' : `${reviewQueue.reconciliation} menunggu review · ${reviewQueue.recount} menunggu hitung ulang`}</small>
                <Link to="/reconciliations">Buka rekonsiliasi <span>→</span></Link>
              </article>
            </div>
          </section>
        )}

        {error && (
          <div className="notification-message error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setRefreshKey((current) => current + 1)}>Coba lagi</button>
          </div>
        )}
        {actionError && <div className="notification-message error" role="alert">{actionError}</div>}

        <section className="notification-summary" aria-label="Ringkasan notifikasi">
          <article>
            <span className="notification-summary-label">Belum dibaca</span>
            <strong>{summary.unread_count}</strong>
            <small>Perlu ditinjau</small>
          </article>
          <article>
            <span className="notification-summary-label">Approval &amp; pengajuan</span>
            <strong>{summary.approval_count}</strong>
            <small>Notifikasi pengajuan masuk</small>
          </article>
          <article>
            <span className="notification-summary-label">Rekonsiliasi kas</span>
            <strong>{summary.reconciliation_count}</strong>
            <small>Pengajuan &amp; hitung ulang</small>
          </article>
          <article>
            <span className="notification-summary-label">Peringatan anggaran</span>
            <strong>{summary.budget_count}</strong>
            <small>Semua status</small>
          </article>
          <article>
            <span className="notification-summary-label">Pengingat tagihan</span>
            <strong>{summary.subscription_count}</strong>
            <small>Semua status</small>
          </article>
          <article>
            <span className="notification-summary-label">Utang &amp; piutang</span>
            <strong>{summary.debt_count}</strong>
            <small>Eskalasi &amp; follow-up</small>
          </article>
          <article>
            <span className="notification-summary-label">Total notifikasi</span>
            <strong>{summary.total}</strong>
            <small>Untuk akun ini</small>
          </article>
        </section>

        <div className="notification-content-grid">
          <section className="notification-list-panel">
            <header className="notification-list-heading">
              <div>
                <span className="notification-eyebrow">RIWAYAT AKTIVITAS</span>
                <h2>{isSupervisor ? 'Feed pengawasan' : 'Notifikasi akun'}</h2>
              </div>
              <span>{pagination.total} hasil</span>
            </header>

            <div className="notification-filters">
              <div className="notification-category-tabs" role="group" aria-label="Kategori notifikasi">
                {categoryTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    aria-pressed={filters.category === tab.value}
                    className={filters.category === tab.value ? 'active' : ''}
                    onClick={() => updateFilter('category', tab.value)}
                  >
                    {tab.label}<span>{tab.count}</span>
                  </button>
                ))}
              </div>
              <div className="notification-filter-controls">
                <label className="notification-search">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    value={filters.search}
                    onChange={(event) => updateFilter('search', event.target.value)}
                    placeholder="Cari isi notifikasi..."
                    aria-label="Cari notifikasi"
                  />
                </label>
                <label className="notification-status-filter">
                  <span className="visually-hidden">Filter status</span>
                  <select value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
                    <option value="all">Semua status</option>
                    <option value="unread">Belum dibaca</option>
                    <option value="read">Sudah dibaca</option>
                  </select>
                </label>
              </div>
            </div>

            {loading ? (
              <p className="notification-empty" role="status">Memuat notifikasi...</p>
            ) : notifications.length === 0 ? (
              <div className="notification-empty">
                <span aria-hidden="true">♧</span>
                <strong>{pagination.total === 0 ? 'Belum ada notifikasi' : 'Tidak ada hasil yang cocok'}</strong>
                <p>{pagination.total === 0
                  ? 'Pemberitahuan alur kerja, anggaran, tagihan, dan utang/piutang akan muncul di sini jika tersedia.'
                  : 'Coba ubah kategori, status, atau kata pencarian.'}
                </p>
              </div>
            ) : (
              <div className="notification-list" aria-busy={loading}>
                {notifications.map((notification) => {
                  const presentation = notificationPresentation[notification.type]
                    ?? { label: 'Pembaruan', category: null, icon: '•', tone: 'general' };
                  const destination = presentation.category === 'budget'
                    ? (canViewBudgets ? '/budgets' : null)
                    : presentation.category === 'subscription' ? '/subscriptions'
                      : presentation.category === 'debt' ? (isOwner || isSupervisor ? '/debts' : null)
                        : presentation.category === 'approval'
                          ? notification.type.startsWith('transaction_owner_') ? '/transactions' : '/requests'
                          : presentation.category === 'reconciliation' ? '/reconciliations' : null;

                  return (
                    <article
                      className={`notification-item ${notification.read_at ? 'read' : 'unread'}`}
                      key={notification.id}
                    >
                      <span className={`notification-icon ${presentation.tone}`} aria-hidden="true">{presentation.icon}</span>
                      <div className="notification-content">
                        <div className="notification-item-title">
                          <strong>{presentation.label}</strong>
                          <span className={`notification-status-badge ${notification.read_at ? 'read' : 'unread'}`}>
                            {notification.read_at ? 'Dibaca' : 'Baru'}
                          </span>
                        </div>
                        <p>{notification.message}</p>
                        <time dateTime={notification.created_at}>{dateTimeLabel(notification.created_at)}</time>
                      </div>
                      <div className="notification-item-actions">
                        {destination && <Link to={destination}>Lihat terkait</Link>}
                        {!notification.read_at && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(notification)}
                            disabled={busyId === notification.id || markingAll}
                          >
                            {busyId === notification.id ? 'Menyimpan...' : 'Tandai dibaca'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {!loading && pagination.last_page > 1 && (
              <footer className="notification-pagination">
                <span>Halaman {pagination.current_page} dari {pagination.last_page}</span>
                <div>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => page - 1)}
                    disabled={pagination.current_page <= 1}
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((page) => page + 1)}
                    disabled={pagination.current_page >= pagination.last_page}
                  >
                    Berikutnya
                  </button>
                </div>
              </footer>
            )}
          </section>

          <aside className="notification-sidebar">
            <section className="notification-side-card">
              <span className="notification-eyebrow">JENIS NOTIFIKASI</span>
              <h2>Yang dipantau sistem</h2>
              <div className="notification-type-row">
                <span className="notification-type-icon approval">✓</span>
                <span><strong>Approval pengeluaran</strong><small>Pengajuan Staff yang menunggu keputusan.</small></span>
                <b>{summary.approval_count}</b>
              </div>
              <div className="notification-type-row">
                <span className="notification-type-icon reconciliation">↔</span>
                <span><strong>Rekonsiliasi kas</strong><small>Hasil hitung baru atau hitung ulang.</small></span>
                <b>{summary.reconciliation_count}</b>
              </div>
              <div className="notification-type-row">
                <span className="notification-type-icon budget">↗</span>
                <span><strong>Anggaran</strong><small>Realisasi budget mendekati atau melewati batas.</small></span>
                <b>{summary.budget_count}</b>
              </div>
              <div className="notification-type-row">
                <span className="notification-type-icon subscription">↻</span>
                <span><strong>Tagihan rutin</strong><small>Pengingat jatuh tempo layanan yang dicatat.</small></span>
                <b>{summary.subscription_count}</b>
              </div>
            </section>

            <section className="notification-side-card">
              <span className="notification-eyebrow">TINDAKAN TERKAIT</span>
              <h2>Tinjau sumber informasi</h2>
              {isSupervisor && <Link className="notification-related-link" to="/requests">Pusat approval <span>→</span></Link>}
              {isSupervisor && <Link className="notification-related-link" to="/reconciliations">Rekonsiliasi kas <span>→</span></Link>}
              {canViewBudgets && <Link className="notification-related-link" to="/budgets">Anggaran &amp; realisasi <span>→</span></Link>}
              <Link className="notification-related-link" to="/subscriptions">Tagihan rutin <span>→</span></Link>
              {isSupervisor && <Link className="notification-related-link" to="/debts">Utang &amp; piutang <span>→</span></Link>}
            </section>

            <section className="notification-boundary-card">
              <span aria-hidden="true">i</span>
              <div>
                <strong>Bukan kanal darurat</strong>
                <p>Notifikasi disimpan di aplikasi. Kanal WhatsApp/Push dan deteksi fraud belum tersedia. Keputusan approval tetap dilakukan melalui halaman alur kerja terkait.</p>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </InsightsLayout>
  );
};

export default NotificationHistory;
