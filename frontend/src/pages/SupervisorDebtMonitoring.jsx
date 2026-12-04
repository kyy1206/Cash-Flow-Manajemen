import { useState } from 'react';
import api from '../services/api';
import './SupervisorDebtMonitoring.css';

const currency = (amount = 0) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(Number(amount));

const dateLabel = (value) => {
  if (!value) return 'Tanggal belum ditentukan';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? 'Tanggal tidak tersedia'
    : date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const daysUntil = (value) => {
  if (!value) return null;
  const due = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(due.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / 86400000);
};

const actionLabels = {
  verification: 'Catatan pemeriksaan',
  follow_up: 'Arahan follow-up',
  escalation: 'Eskalasi ke Owner',
};

const latestAction = (debt, action) => debt.supervisor_actions?.find((item) => item.action === action);

const dueStatus = (debt) => {
  if (debt.status === 'settled') return { label: 'Lunas', tone: 'settled' };
  const days = daysUntil(debt.due_date);
  if (days === null) return { label: 'Belum ada tanggal', tone: 'neutral' };
  if (days < 0) return { label: `Terlambat ${Math.abs(days)} hari`, tone: 'overdue' };
  if (days === 0) return { label: 'Jatuh tempo hari ini', tone: 'urgent' };
  if (days <= 7) return { label: `${days} hari lagi`, tone: 'urgent' };
  return { label: `${days} hari lagi`, tone: 'neutral' };
};

const SupervisorDebtMonitoring = ({
  debts,
  approvalRequests = [],
  wallets = [],
  summary,
  alerts,
  businessName,
  filters,
  filterDraft,
  onFilterDraftChange,
  onSelectTab,
  onApplyFilters,
  onResetFilters,
  onExport,
  exporting,
  pageInfo,
  onPageChange,
  onRefresh,
}) => {
  const [dialog, setDialog] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [debtForm, setDebtForm] = useState(null);
  const [settlementForm, setSettlementForm] = useState(null);

  const payableDueSoon = Number(summary?.payable_overdue_amount ?? 0)
    + Number(summary?.payable_due_0_7_amount ?? 0);
  const receivableAging = [
    { label: '0–7 hari', value: Number(summary?.receivable_age_0_7_amount ?? 0), tone: 'recent' },
    { label: '8–14 hari', value: Number(summary?.receivable_age_8_14_amount ?? 0), tone: 'follow-up' },
    { label: 'Lebih dari 14 hari', value: Number(summary?.receivable_age_15_plus_amount ?? 0), tone: 'overdue' },
  ];
  const currentTab = filters.type === 'payable' ? 'payable' : filters.type === 'receivable' ? 'receivable' : 'all';
  const activeWallets = wallets.filter((wallet) => wallet.is_active);

  const submitDebtRequest = async (event) => {
    event.preventDefault();
    if (!debtForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    const formData = new FormData(event.currentTarget);
    try {
      await api.post('/debts', {
        type: debtForm.type,
        counterparty: formData.get('counterparty'),
        amount: Number(formData.get('amount')),
        due_date: formData.get('due_date') || null,
        description: formData.get('description') || null,
      });
      setDebtForm(null);
      setNotice('Permintaan pencatatan dikirim kepada Owner untuk disetujui.');
      onRefresh();
    } catch (requestError) {
      setError(requestError.response?.data?.errors
        ? Object.values(requestError.response.data.errors).flat()[0]
        : requestError.response?.data?.message ?? 'Permintaan pencatatan gagal dikirim.');
    } finally {
      setSaving(false);
    }
  };

  const submitSettlementRequest = async (event) => {
    event.preventDefault();
    if (!settlementForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    const formData = new FormData(event.currentTarget);
    try {
      await api.post(`/debts/${settlementForm.debt.id}/settlement-requests`, {
        wallet_id: Number(formData.get('wallet_id')),
        amount: Number(formData.get('amount')),
        date: formData.get('date'),
        description: formData.get('description') || null,
      });
      setSettlementForm(null);
      setNotice('Permintaan pembayaran/penerimaan dikirim kepada Owner untuk disetujui.');
      onRefresh();
    } catch (requestError) {
      setError(requestError.response?.data?.errors
        ? Object.values(requestError.response.data.errors).flat()[0]
        : requestError.response?.data?.message ?? 'Permintaan pembayaran/penerimaan gagal dikirim.');
    } finally {
      setSaving(false);
    }
  };

  const recordApprovedSettlement = async (approval) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.post(`/debt-approval-requests/${approval.id}/record`);
      setNotice('Pembayaran/penerimaan dicatat dan saldo diperbarui.');
      onRefresh();
    } catch (requestError) {
      setError(requestError.response?.data?.message ?? 'Pembayaran/penerimaan gagal dicatat.');
    } finally {
      setSaving(false);
    }
  };

  const openActionDialog = (debt, action) => {
    setError('');
    setNote('');
    setDialog({ debt, action });
  };

  const closeDialog = () => {
    if (!saving) {
      setDialog(null);
      setError('');
    }
  };

  const submitAction = async (event) => {
    event.preventDefault();
    if (!dialog) return;
    const trimmedNote = note.trim();
    if (trimmedNote.length < 5) {
      setError('Catatan harus berisi minimal 5 karakter selain spasi.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (dialog.action === 'escalation') {
        await api.post(`/debts/${dialog.debt.id}/escalate`, { note: trimmedNote });
      } else {
        await api.post(`/debts/${dialog.debt.id}/supervisor-actions`, {
          action: dialog.action,
          note: trimmedNote,
        });
      }
      setNotice(dialog.action === 'escalation'
        ? 'Tagihan tersimpan dan diteruskan kepada Owner untuk ditinjau.'
        : 'Catatan pengawasan berhasil disimpan.');
      setDialog(null);
      onRefresh();
    } catch (requestError) {
      setError(requestError.response?.data?.errors
        ? Object.values(requestError.response.data.errors).flat()[0]
        : requestError.response?.data?.message ?? 'Tindakan gagal disimpan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const openDetails = (debt) => {
    setError('');
    setDialog({ debt, action: 'details' });
  };

  return (
    <div className="supervisor-debt-page">
      <header className="supervisor-debt-hero">
        <div>
          <div className="supervisor-debt-eyebrow">
            <span>VERIFIKASI &amp; PENGAWASAN KEUANGAN</span>
            <i aria-hidden="true" />
            <span>{businessName || 'Usaha'}</span>
          </div>
          <h1>Utang &amp; Piutang Operasional</h1>
          <p>Ajukan catatan dan pembayaran kepada Owner untuk disetujui, lalu catat pembayaran yang sudah disetujui.</p>
        </div>
        <div className="supervisor-debt-hero-actions">
          <button type="button" className="supervisor-debt-export" onClick={() => setDebtForm({ type: 'payable' })}>＋ Ajukan utang</button>
          <button type="button" className="supervisor-debt-export" onClick={() => setDebtForm({ type: 'receivable' })}>＋ Ajukan piutang</button>
          <button type="button" className="supervisor-debt-export" onClick={onExport} disabled={exporting}>
            <span aria-hidden="true">↓</span>{exporting ? 'Menyiapkan ekspor…' : 'Unduh laporan CSV'}
          </button>
        </div>
      </header>

      {notice && <div className="supervisor-debt-notice" role="status">{notice}</div>}
      {error && <div className="supervisor-debt-modal-error" role="alert">{error}</div>}

      {debtForm && (
        <form className="supervisor-debt-request-form" onSubmit={submitDebtRequest}>
          <h2>Ajukan {debtForm.type === 'payable' ? 'utang supplier' : 'piutang pelanggan'}</h2>
          <p>Catatan baru hanya masuk ke buku setelah disetujui Owner.</p>
          <label>Supplier / pelanggan<input name="counterparty" required maxLength={255} /></label>
          <label>Nominal<input name="amount" type="number" min="0.01" max="9999999999999.99" step="0.01" required /></label>
          <label>Jatuh tempo<input name="due_date" type="date" /></label>
          <label>Keterangan<input name="description" maxLength={500} /></label>
          <div className="supervisor-debt-form-actions">
            <button type="submit" disabled={saving}>{saving ? 'Mengirim…' : 'Kirim ke Owner'}</button>
            <button type="button" className="secondary" onClick={() => setDebtForm(null)} disabled={saving}>Batal</button>
          </div>
        </form>
      )}

      <section className="supervisor-debt-kpis" aria-label="Ringkasan utang dan piutang">
        <article className="supervisor-debt-kpi">
          <div><span>Total utang supplier terbuka</span><i aria-hidden="true">▤</i></div>
          <strong>{currency(summary?.payable_open_amount ?? 0)}</strong>
          <small>{summary?.payable_open_count ?? 0} catatan · pembayaran tetap kewenangan Owner</small>
        </article>
        <article className="supervisor-debt-kpi urgent">
          <div><span>Utang supplier perlu ditinjau</span><i aria-hidden="true">!</i></div>
          <strong>{currency(payableDueSoon)}</strong>
          <small>Terlambat atau jatuh tempo dalam 7 hari</small>
        </article>
        <article className="supervisor-debt-kpi">
          <div><span>Total piutang terbuka</span><i aria-hidden="true">↗</i></div>
          <strong>{currency(summary?.receivable_open_amount ?? 0)}</strong>
          <small>{summary?.receivable_open_count ?? 0} catatan · follow-up dilakukan PIC Staff</small>
        </article>
        <article className="supervisor-debt-kpi urgent">
          <div><span>Utang/piutang melewati jatuh tempo</span><i aria-hidden="true">⌛</i></div>
          <strong>{currency(summary?.overdue_amount ?? 0)}</strong>
          <small>{summary?.overdue_count ?? 0} utang/piutang terlambat</small>
        </article>
      </section>

      <section className="supervisor-debt-policy">
        <span className="supervisor-debt-policy-icon" aria-hidden="true">⌑</span>
        <div>
          <strong>Prosedur · persetujuan Owner wajib</strong>
          <p>Supervisor mengajukan catatan utang/piutang dan setiap pembayaran/penerimaan. Owner menyetujui atau menolak. Setelah pembayaran disetujui, Supervisor mencatatnya agar transaksi masuk ke kas dan sisa utang/piutang diperbarui.</p>
        </div>
        <span className="supervisor-debt-role-badge">OWNER APPROVAL</span>
      </section>

      <section className="supervisor-debt-requests">
        <header className="supervisor-debt-section-heading">
          <div><span className="supervisor-debt-section-kicker">ALUR PERSETUJUAN</span><h2>Status permintaan</h2></div>
          <span className="supervisor-debt-record-count">{approvalRequests.length} permintaan</span>
        </header>
        {approvalRequests.length ? approvalRequests.map((item) => {
          const isSettlement = item.request_type === 'settlement';
          const canRecord = isSettlement && item.status === 'approved' && !item.recorded_at;
          return (
            <article className="supervisor-debt-request-row" key={item.id}>
              <div>
                <strong>{isSettlement ? 'Pembayaran/penerimaan' : `Catatan baru · ${item.type === 'payable' ? 'utang' : 'piutang'}`}</strong>
                <span>{isSettlement ? item.debt?.counterparty : item.counterparty} · {currency(item.amount)}</span>
                {item.decision_note && <small>{item.decision_note}</small>}
                {item.status === 'pending' && <small>Menunggu keputusan Owner</small>}
              </div>
              <span className={`supervisor-debt-status ${item.status}`}>{item.status === 'approved' ? 'Disetujui' : item.status === 'rejected' ? 'Ditolak' : 'Menunggu Owner'}</span>
              {canRecord && <button type="button" onClick={() => recordApprovedSettlement(item)} disabled={saving}>Catat pembayaran</button>}
              {isSettlement && item.recorded_at && <small>Sudah dicatat</small>}
            </article>
          );
        }) : <p className="supervisor-debt-insight-empty">Belum ada permintaan utang/piutang.</p>}
      </section>

      <div className="supervisor-debt-tabs" role="tablist" aria-label="Pilih buku utang atau piutang">
        {[
          { key: 'all', label: 'Semua catatan aktif', count: summary?.open_count ?? 0 },
          { key: 'payable', label: 'Utang supplier', count: summary?.payable_open_count ?? 0 },
          { key: 'receivable', label: 'Piutang pelanggan', count: summary?.receivable_open_count ?? 0 },
        ].map((tab) => (
          <button
            type="button"
            role="tab"
            key={tab.key}
            aria-selected={currentTab === tab.key}
            className={currentTab === tab.key ? 'active' : ''}
            onClick={() => onSelectTab({
              type: tab.key,
              status: 'open',
              due_period: 'all',
              search: '',
            })}
          >
            {tab.label}<span>{tab.count}</span>
          </button>
        ))}
      </div>

      <section className="supervisor-debt-records">
        <header className="supervisor-debt-section-heading">
          <div>
            <span className="supervisor-debt-section-kicker">BUKU PEMBANTU · DATA USAHA</span>
            <h2>{filters.type === 'receivable' ? 'Pengawasan penagihan piutang' : filters.type === 'payable' ? 'Tagihan supplier masuk' : 'Catatan utang dan piutang'}</h2>
            <p>Catatan dan status diambil dari buku utang/piutang; tidak ada contoh faktur atau nilai simulasi.</p>
          </div>
          <span className="supervisor-debt-record-count">{pageInfo?.total ?? debts.length} catatan</span>
        </header>

        <form className="supervisor-debt-filters" onSubmit={onApplyFilters}>
          <label>
            Cari supplier/pelanggan
            <input
              value={filterDraft.search}
              onChange={(event) => onFilterDraftChange((current) => ({ ...current, search: event.target.value }))}
              placeholder="Nama atau deskripsi"
            />
          </label>
          <label>
            Status catatan
            <select value={filterDraft.status} onChange={(event) => onFilterDraftChange((current) => ({ ...current, status: event.target.value }))}>
              <option value="all">Semua</option>
              <option value="open">Belum lunas</option>
              <option value="settled">Lunas</option>
            </select>
          </label>
          <label>
            Jatuh tempo
            <select value={filterDraft.due_period} onChange={(event) => onFilterDraftChange((current) => ({ ...current, due_period: event.target.value }))}>
              <option value="all">Semua tanggal</option>
              <option value="overdue">Terlambat</option>
              <option value="today">Hari ini</option>
              <option value="next_7">7 hari ke depan</option>
              <option value="later">Lebih dari 7 hari</option>
              <option value="no_due">Tanpa tanggal</option>
            </select>
          </label>
          <div>
            <button type="submit" className="supervisor-debt-filter-apply">Terapkan</button>
            <button type="button" className="supervisor-debt-filter-reset" onClick={onResetFilters}>Reset</button>
          </div>
        </form>

        {debts.length ? (
          <div className="supervisor-debt-table-wrap">
            <table className="supervisor-debt-table">
              <thead>
                <tr>
                  <th scope="col">Pihak &amp; catatan</th>
                  <th scope="col">Nominal awal / sisa</th>
                  <th scope="col">Jatuh tempo</th>
                  <th scope="col">{filters.type === 'receivable' ? 'PIC &amp; tindak lanjut' : 'Catatan pemeriksaan'}</th>
                  <th scope="col">Status &amp; kontrol</th>
                </tr>
              </thead>
              <tbody>
                {debts.map((debt) => {
                  const verification = latestAction(debt, 'verification');
                  const followUp = latestAction(debt, 'follow_up');
                  const escalation = latestAction(debt, 'escalation');
                  const currentAction = debt.type === 'payable' ? verification : followUp;
                  const due = dueStatus(debt);
                  const canEscalate = debt.type === 'payable' && debt.status === 'open' && verification;
                  return (
                    <tr key={debt.id}>
                      <td>
                        <div className="supervisor-debt-counterparty">
                          <span>{debt.type === 'payable' ? 'UTG' : 'PTG'}</span>
                          <div>
                            <strong>{debt.counterparty}</strong>
                            <small>{debt.description || `Dicatat oleh ${debt.creator?.name ?? 'pengguna'}`}</small>
                            <small>#{String(debt.id).padStart(4, '0')} · dicatat {dateLabel(debt.created_at)}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong>{currency(debt.original_amount)}</strong>
                        <small className="supervisor-debt-muted">Sisa {currency(debt.remaining_amount)}</small>
                      </td>
                      <td>
                        <span className={`supervisor-debt-due ${due.tone}`}>{due.label}</span>
                        <small className="supervisor-debt-muted">{dateLabel(debt.due_date)}</small>
                      </td>
                      <td className="supervisor-debt-note-cell">
                        {currentAction ? (
                          <>
                            <p>{currentAction.note}</p>
                            <small>{actionLabels[currentAction.action]} · {currentAction.user?.name ?? 'Supervisor'} · {dateLabel(currentAction.created_at)}</small>
                          </>
                        ) : (
                          <small className="supervisor-debt-muted">
                            {debt.type === 'payable' ? 'Belum ada catatan pemeriksaan' : `PIC pencatat: ${debt.creator?.name ?? 'belum ditentukan'}`}
                          </small>
                        )}
                        {escalation && <span className="supervisor-debt-escalated">Diteruskan ke Owner · {dateLabel(escalation.created_at)}</span>}
                      </td>
                      <td>
                        <span className={`supervisor-debt-status ${debt.status === 'settled' ? 'settled' : 'open'}`}>
                          {debt.status === 'settled' ? 'Lunas' : 'Terbuka'}
                        </span>
                        <div className="supervisor-debt-row-actions">
                          <button type="button" onClick={() => openDetails(debt)}>Lihat catatan</button>
                          {debt.status === 'open' && debt.type === 'payable' && (
                            <>
                              <button type="button" className="primary" onClick={() => setSettlementForm({ debt, amount: String(debt.remaining_amount) })} disabled={!activeWallets.length}>Ajukan pembayaran</button>
                              <button type="button" onClick={() => openActionDialog(debt, 'verification')}>Beri catatan</button>
                              {canEscalate && !escalation && <button type="button" className="primary" onClick={() => openActionDialog(debt, 'escalation')}>Eskalasi ke Owner</button>}
                            </>
                          )}
                          {debt.status === 'open' && debt.type === 'receivable' && (
                            <>
                              <button type="button" className="primary" onClick={() => setSettlementForm({ debt, amount: String(debt.remaining_amount) })} disabled={!activeWallets.length}>Ajukan penerimaan</button>
                              <button type="button" onClick={() => openActionDialog(debt, 'follow_up')}>Catat follow-up</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="supervisor-debt-empty">
            <span aria-hidden="true">✓</span>
            <strong>Tidak ada catatan yang cocok</strong>
            <p>Ubah filter atau pilih tab buku lainnya. Ajukan catatan baru melalui tombol di atas.</p>
          </div>
        )}

        {pageInfo && pageInfo.lastPage > 1 && (
          <nav className="supervisor-debt-pagination" aria-label="Halaman daftar utang dan piutang">
            <button type="button" onClick={() => onPageChange(pageInfo.currentPage - 1)} disabled={pageInfo.currentPage <= 1}>Sebelumnya</button>
            <span>Halaman {pageInfo.currentPage} dari {pageInfo.lastPage}</span>
            <button type="button" onClick={() => onPageChange(pageInfo.currentPage + 1)} disabled={pageInfo.currentPage >= pageInfo.lastPage}>Berikutnya</button>
          </nav>
        )}
      </section>

      <div className="supervisor-debt-insights">
        <section className="supervisor-debt-insight-card">
          <div className="supervisor-debt-section-heading compact">
            <div><span className="supervisor-debt-section-kicker">UMUR CATATAN</span><h2>Distribusi piutang terbuka</h2></div>
            <span aria-hidden="true">◷</span>
          </div>
          <p>Perhitungan berdasarkan tanggal pencatatan di sistem, bukan tanggal penerbitan invoice.</p>
          {receivableAging.map((bucket) => {
            const total = Number(summary?.receivable_open_amount ?? 0);
            const percent = total ? Math.min(100, bucket.value / total * 100) : 0;
            return (
              <div className="supervisor-debt-aging-row" key={bucket.label}>
                <div><span>{bucket.label}</span><strong>{currency(bucket.value)}</strong></div>
                <div className="supervisor-debt-aging-track"><i className={bucket.tone} style={{ width: `${percent}%` }} /></div>
              </div>
            );
          })}
        </section>

        <section className="supervisor-debt-insight-card">
          <div className="supervisor-debt-section-heading compact">
            <div><span className="supervisor-debt-section-kicker">JADWAL TERDEKAT</span><h2>Tagihan untuk ditinjau</h2></div>
            <span aria-hidden="true">◷</span>
          </div>
          {alerts.length ? (
            <div className="supervisor-debt-alert-list">
              {alerts.map((debt) => {
                const due = dueStatus(debt);
                return (
                  <article key={debt.id}>
                    <div>
                      <span className={`supervisor-debt-due ${due.tone}`}>{debt.type === 'payable' ? 'Utang supplier' : 'Piutang pelanggan'} · {due.label}</span>
                      <strong>{debt.counterparty}</strong>
                      <small>{dateLabel(debt.due_date)}</small>
                    </div>
                    <strong>{currency(debt.remaining_amount)}</strong>
                  </article>
                );
              })}
            </div>
          ) : <p className="supervisor-debt-insight-empty">Tidak ada catatan jatuh tempo sampai 7 hari ke depan.</p>}
        </section>

        <section className="supervisor-debt-insight-card">
          <div className="supervisor-debt-section-heading compact">
            <div><span className="supervisor-debt-section-kicker">BATAS AKSES</span><h2>Peran Supervisor</h2></div>
            <span aria-hidden="true">⌑</span>
          </div>
          <ul className="supervisor-debt-boundaries">
            <li>Catat hasil pemeriksaan dan arahan follow-up; seluruh catatan tersimpan dengan nama dan waktu.</li>
            <li>Eskalasi tagihan supplier memberi notifikasi Owner, tetapi tidak menyetujui atau menjalankan pembayaran.</li>
            <li>Pembayaran atau penerimaan kas tetap dicatat oleh pihak operasional yang berwenang.</li>
          </ul>
        </section>
      </div>

      {settlementForm && (
        <div className="supervisor-debt-modal-backdrop">
          <form className="supervisor-debt-modal" onSubmit={submitSettlementRequest} role="dialog" aria-modal="true" aria-labelledby="debt-settlement-title">
            <header><div><span className="supervisor-debt-section-kicker">PERLU PERSETUJUAN OWNER</span><h2 id="debt-settlement-title">Ajukan {settlementForm.debt.type === 'payable' ? 'pembayaran utang' : 'penerimaan piutang'}</h2></div></header>
            <p className="supervisor-debt-modal-context">{settlementForm.debt.counterparty} · sisa {currency(settlementForm.debt.remaining_amount)}</p>
            <label className="supervisor-debt-note-field">Sumber kas/rekening
              <select name="wallet_id" required defaultValue={activeWallets[0]?.id}>
                {activeWallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
              </select>
            </label>
            <label className="supervisor-debt-note-field">Nominal
              <input name="amount" type="number" min="0.01" max={settlementForm.debt.remaining_amount} step="0.01" value={settlementForm.amount} onChange={(event) => setSettlementForm((current) => ({ ...current, amount: event.target.value }))} required />
            </label>
            <label className="supervisor-debt-note-field">Tanggal transaksi<input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
            <label className="supervisor-debt-note-field">Keterangan<input name="description" maxLength={500} /></label>
            <p className="supervisor-debt-modal-hint">Saldo kas belum berubah. Owner akan menerima permintaan untuk disetujui.</p>
            <footer>
              <button type="button" className="secondary" onClick={() => setSettlementForm(null)} disabled={saving}>Batal</button>
              <button type="submit" disabled={saving || !activeWallets.length}>{saving ? 'Mengirim…' : 'Kirim ke Owner'}</button>
            </footer>
          </form>
        </div>
      )}

      {dialog && (
        <div className="supervisor-debt-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}>
          {dialog.action === 'details' ? (
            <section className="supervisor-debt-modal" role="dialog" aria-modal="true" aria-labelledby="debt-details-title">
              <header>
                <div><span className="supervisor-debt-section-kicker">RINCIAN CATATAN SISTEM</span><h2 id="debt-details-title">{dialog.debt.counterparty}</h2></div>
                <button type="button" onClick={closeDialog} aria-label="Tutup">×</button>
              </header>
              <dl className="supervisor-debt-details">
                <div><dt>Jenis</dt><dd>{dialog.debt.type === 'payable' ? 'Utang supplier' : 'Piutang pelanggan'}</dd></div>
                <div><dt>Nominal awal</dt><dd>{currency(dialog.debt.original_amount)}</dd></div>
                <div><dt>Sisa</dt><dd>{currency(dialog.debt.remaining_amount)}</dd></div>
                <div><dt>Jatuh tempo</dt><dd>{dateLabel(dialog.debt.due_date)}</dd></div>
                <div><dt>Pencatat</dt><dd>{dialog.debt.creator?.name ?? 'Pengguna usaha'}</dd></div>
                <div><dt>Keterangan</dt><dd>{dialog.debt.description || 'Tidak ada keterangan tambahan.'}</dd></div>
              </dl>
              <div className="supervisor-debt-action-history">
                <strong>Riwayat catatan pengawasan</strong>
                {dialog.debt.supervisor_actions?.length ? dialog.debt.supervisor_actions.map((item) => (
                  <article key={item.id}>
                    <span>{actionLabels[item.action] ?? 'Catatan'} · {item.user?.name ?? 'Supervisor'} · {dateLabel(item.created_at)}</span>
                    <p>{item.note}</p>
                  </article>
                )) : <p>Belum ada catatan pengawasan.</p>}
              </div>
              <p className="supervisor-debt-no-document">Lampiran faktur/surat jalan tidak tersedia pada data ini.</p>
              <footer><button type="button" onClick={closeDialog}>Tutup</button></footer>
            </section>
          ) : (
            <form className="supervisor-debt-modal" onSubmit={submitAction} role="dialog" aria-modal="true" aria-labelledby="debt-action-title">
              <header>
                <div>
                  <span className="supervisor-debt-section-kicker">{dialog.action === 'escalation' ? 'PENERUSAN KEPADA OWNER' : 'CATATAN PENGAWASAN'}</span>
                  <h2 id="debt-action-title">{dialog.action === 'verification' ? 'Catatan pemeriksaan faktur' : dialog.action === 'follow_up' ? 'Arahan tindak lanjut piutang' : 'Eskalasi tagihan supplier'}</h2>
                </div>
                <button type="button" onClick={closeDialog} disabled={saving} aria-label="Tutup">×</button>
              </header>
              <p className="supervisor-debt-modal-context">
                {dialog.debt.counterparty} · sisa {currency(dialog.debt.remaining_amount)}
              </p>
              <label className="supervisor-debt-note-field">
                {dialog.action === 'verification' ? 'Hasil pemeriksaan' : dialog.action === 'follow_up' ? 'Arahan untuk PIC Staff' : 'Catatan untuk Owner'}
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  minLength={5}
                  maxLength={2000}
                  rows={5}
                  required
                  placeholder={dialog.action === 'verification'
                    ? 'Catat hasil pemeriksaan fisik/dokumen yang sudah dilakukan.'
                    : dialog.action === 'follow_up'
                      ? 'Tulis arahan follow-up yang perlu dilakukan PIC Staff.'
                      : 'Jelaskan alasan tagihan diteruskan untuk ditinjau Owner.'}
                />
              </label>
              {dialog.action === 'escalation' && <p className="supervisor-debt-modal-hint">Owner akan menerima notifikasi. Tindakan ini tidak membayar atau mengubah sisa utang.</p>}
              {error && <div className="supervisor-debt-modal-error" role="alert">{error}</div>}
              <footer>
                <button type="button" className="secondary" onClick={closeDialog} disabled={saving}>Batal</button>
                <button type="submit" disabled={saving}>{saving ? 'Menyimpan…' : dialog.action === 'escalation' ? 'Teruskan ke Owner' : 'Simpan catatan'}</button>
              </footer>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default SupervisorDebtMonitoring;
