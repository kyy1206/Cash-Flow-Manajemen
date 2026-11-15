import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import './SupervisorWalletMonitoring.css';

const currency = (amount = 0) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(Number(amount));

const walletTypeLabels = {
  cash: 'Kas tunai',
  bank: 'Rekening bank',
  other: 'Sumber dana lainnya',
};

const dateLabel = (value, options = { dateStyle: 'medium' }) => {
  if (!value) return '-';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return new Intl.DateTimeFormat('id-ID', options).format(date);
};

const transactionTypeLabels = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  transfer: 'Transfer internal',
};

const transactionQueryParams = (filters, page) => ({
  page,
  financial_status: 'posted',
  ...(filters.wallet_id ? { wallet_id: filters.wallet_id } : {}),
  ...(filters.transaction_type ? { transaction_type: filters.transaction_type } : {}),
  ...(filters.date_from ? { date_from: filters.date_from } : {}),
  ...(filters.date_to ? { date_to: filters.date_to } : {}),
});

const errorMessage = (error) => Object.values(error?.response?.data?.errors ?? {})[0]?.[0]
  ?? error?.response?.data?.message
  ?? 'Data kas dan rekening gagal dimuat. Silakan coba lagi.';

const csvCell = (value) => {
  const text = String(value ?? '');
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
};

const transactionMovement = (transaction) => {
  if (transaction.transaction_type === 'transfer') {
    return `${transaction.wallet?.name ?? 'Sumber'} → ${transaction.destination_wallet?.name ?? 'Tujuan'}`;
  }
  return transaction.wallet?.name ?? 'Sumber dana';
};

const transactionAmountClass = (type) => (
  type === 'income' ? 'income' : type === 'expense' ? 'expense' : 'transfer'
);

function SupervisorWalletMonitoring() {
  const [wallets, setWallets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [filters, setFilters] = useState({ wallet_id: '', transaction_type: '', date_from: '', date_to: '' });
  const [filterDraft, setFilterDraft] = useState({ wallet_id: '', transaction_type: '', date_from: '', date_to: '' });
  const [walletTypeFilter, setWalletTypeFilter] = useState('all');
  const [walletStatusFilter, setWalletStatusFilter] = useState('active');
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({ currentPage: 1, lastPage: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [walletResponse, transactionResponse] = await Promise.all([
          api.get('/wallets'),
          api.get('/transactions', { params: transactionQueryParams(filters, page) }),
        ]);
        if (!active) return;

        const result = transactionResponse.data.data;
        setWallets(walletResponse.data.data ?? []);
        setTransactions(result?.data ?? []);
        setPageInfo({
          currentPage: result?.current_page ?? 1,
          lastPage: result?.last_page ?? 1,
          total: result?.total ?? 0,
        });
      } catch (requestError) {
        if (active) setError(errorMessage(requestError));
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => { active = false; };
  }, [filters, page, refresh]);

  const activeWallets = useMemo(() => wallets.filter((wallet) => wallet.is_active), [wallets]);
  const activeBalances = useMemo(() => ({
    total: activeWallets.reduce((sum, wallet) => sum + Number(wallet.balance || 0), 0),
    bank: activeWallets.filter((wallet) => wallet.type === 'bank')
      .reduce((sum, wallet) => sum + Number(wallet.balance || 0), 0),
    cash: activeWallets.filter((wallet) => wallet.type === 'cash')
      .reduce((sum, wallet) => sum + Number(wallet.balance || 0), 0),
    other: activeWallets.filter((wallet) => wallet.type === 'other')
      .reduce((sum, wallet) => sum + Number(wallet.balance || 0), 0),
  }), [activeWallets]);
  const visibleWallets = useMemo(() => wallets.filter((wallet) => {
    const matchesType = walletTypeFilter === 'all' || wallet.type === walletTypeFilter;
    const matchesStatus = walletStatusFilter === 'all'
      || (walletStatusFilter === 'active' ? wallet.is_active : !wallet.is_active);
    return matchesType && matchesStatus;
  }), [wallets, walletTypeFilter, walletStatusFilter]);
  const positiveTotal = activeWallets.reduce((sum, wallet) => sum + Math.max(Number(wallet.balance || 0), 0), 0);
  const distribution = [
    { type: 'bank', label: 'Rekening bank', amount: activeBalances.bank },
    { type: 'cash', label: 'Kas tunai', amount: activeBalances.cash },
    { type: 'other', label: 'Sumber lainnya', amount: activeBalances.other },
  ].map((item) => ({
    ...item,
    share: positiveTotal > 0 ? Math.max(item.amount, 0) / positiveTotal * 100 : 0,
  }));
  const distributionGradient = distribution.reduce((gradient, item, index) => {
    const previousEnd = distribution.slice(0, index).reduce((sum, part) => sum + part.share, 0);
    return `${gradient}${index ? ', ' : ''}${['#315fe8', '#10a981', '#f3a544'][index]} ${previousEnd}% ${previousEnd + item.share}%`;
  }, '');
  const hasActiveFilters = Object.values(filters).some(Boolean);

  const updateDraft = (event) => {
    const { name, value } = event.target;
    setFilterDraft((current) => ({ ...current, [name]: value }));
  };

  const applyFilters = (event) => {
    event.preventDefault();
    if (filterDraft.date_from && filterDraft.date_to && filterDraft.date_from > filterDraft.date_to) {
      setError('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }
    setError('');
    setPage(1);
    setFilters({ ...filterDraft });
  };

  const resetFilters = () => {
    const emptyFilters = { wallet_id: '', transaction_type: '', date_from: '', date_to: '' };
    setFilterDraft(emptyFilters);
    setFilters(emptyFilters);
    setPage(1);
    setError('');
  };

  const exportTransactions = async () => {
    setExporting(true);
    setError('');
    try {
      const firstResponse = await api.get('/transactions', {
        params: transactionQueryParams(filters, 1),
      });
      const firstPage = firstResponse.data.data;
      const allTransactions = [...(firstPage?.data ?? [])];
      for (let currentPage = 2; currentPage <= (firstPage?.last_page ?? 1); currentPage += 1) {
        const response = await api.get('/transactions', {
          params: transactionQueryParams(filters, currentPage),
        });
        allTransactions.push(...(response.data.data?.data ?? []));
      }

      const headers = ['Tanggal', 'Sumber Dana', 'Jenis', 'Keterangan', 'Nominal', 'PIC Pencatat', 'Status'];
      const rows = allTransactions.map((transaction) => [
        transaction.date,
        transactionMovement(transaction),
        transactionTypeLabels[transaction.transaction_type] ?? transaction.transaction_type,
        transaction.description || '-',
        Number(transaction.amount || 0),
        transaction.user?.name ?? 'Pengguna',
        'Terposting',
      ]);
      const content = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mutasi-kas-rekening.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="supervisor-wallet-page">
      <header className="supervisor-wallet-heading">
        <div>
          <div className="supervisor-wallet-breadcrumb">
            <span>Kas &amp; Buku Gerai</span><span aria-hidden="true">/</span><strong>Monitoring sumber dana</strong>
            <span className="supervisor-wallet-readonly"><span aria-hidden="true">◉</span> Monitoring · Read-only</span>
          </div>
          <h1>Kas &amp; Rekening Operasional</h1>
          <p>Pantau saldo buku dan mutasi sumber dana gerai tanpa mengubah kas, rekening, atau transaksi.</p>
        </div>
        <div className="supervisor-wallet-heading-actions">
          <Link className="supervisor-wallet-button secondary" to="/reconciliations">Tinjau rekonsiliasi</Link>
          <button className="supervisor-wallet-button primary" type="button" onClick={exportTransactions} disabled={exporting || pageInfo.total === 0}>
            {exporting ? 'Mengekspor...' : 'Ekspor mutasi'}
          </button>
        </div>
      </header>

      {error && <div className="supervisor-wallet-alert" role="alert">{error}</div>}
      {loading && <div className="supervisor-wallet-loading" role="status">Memuat saldo dan mutasi...</div>}

      <section className="supervisor-wallet-liquidity" aria-label="Ringkasan likuiditas">
        <div className="supervisor-wallet-liquidity-copy">
          <span className="supervisor-wallet-kicker"><i /> SALDO BUKU · SUMBER DANA AKTIF</span>
          <strong>{currency(activeBalances.total)}</strong>
          <p>Saldo awal ditambah pemasukan, dikurangi pengeluaran, serta dikoreksi transfer yang sudah terposting.</p>
          <small>Ini saldo buku, bukan saldo bank real-time atau hasil hitung kas fisik.</small>
        </div>
        <div className="supervisor-wallet-distribution" aria-label={`${activeWallets.length} sumber dana aktif`}>
          <div
            className="supervisor-wallet-ring"
            style={{ background: positiveTotal > 0 ? `conic-gradient(${distributionGradient})` : '#e8edf5' }}
            aria-hidden="true"
          >
            <span>{activeWallets.length}<small>aktif</small></span>
          </div>
          <div className="supervisor-wallet-legend">
            {distribution.map((item) => (
              <div key={item.type}>
                <span><i className={`type-${item.type}`} />{item.label}</span>
                <strong>{currency(item.amount)}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="supervisor-wallet-metrics" aria-label="Ringkasan sumber dana">
        <article><span>Saldo kas tunai aktif</span><strong>{currency(activeBalances.cash)}</strong><small>Saldo buku sumber kas</small></article>
        <article><span>Saldo rekening bank aktif</span><strong>{currency(activeBalances.bank)}</strong><small>Bukan data langsung dari bank</small></article>
        <article><span>Saldo sumber lainnya</span><strong>{currency(activeBalances.other)}</strong><small>Sumber dana jenis lainnya</small></article>
        <article><span>Mutasi sesuai filter</span><strong>{pageInfo.total}</strong><small>{activeWallets.length} sumber dana aktif</small></article>
      </section>

      <section className="supervisor-wallet-section">
        <div className="supervisor-wallet-section-heading">
          <div><h2>Sumber dana gerai</h2><p>Saldo dihitung dari transaksi yang sudah terposting.</p></div>
          <span className="supervisor-wallet-sync"><i /> Data buku tersinkron saat halaman dimuat</span>
        </div>
        <div className="supervisor-wallet-wallet-filters">
          <label>
            <span>Jenis sumber</span>
            <select value={walletTypeFilter} onChange={(event) => setWalletTypeFilter(event.target.value)}>
              <option value="all">Semua jenis</option>
              <option value="cash">Kas tunai</option>
              <option value="bank">Rekening bank</option>
              <option value="other">Lainnya</option>
            </select>
          </label>
          <label>
            <span>Status sumber</span>
            <select value={walletStatusFilter} onChange={(event) => setWalletStatusFilter(event.target.value)}>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
              <option value="all">Semua status</option>
            </select>
          </label>
          <span>{visibleWallets.length} dari {wallets.length} sumber dana</span>
        </div>
        <div className="supervisor-wallet-card-grid">
          {visibleWallets.map((wallet) => (
            <article className="supervisor-wallet-card" key={wallet.id}>
              <div className="supervisor-wallet-card-top">
                <span className={`supervisor-wallet-type-icon type-${wallet.type}`} aria-hidden="true">
                  {wallet.type === 'bank' ? '▤' : wallet.type === 'cash' ? '◫' : '◈'}
                </span>
                <span className={`supervisor-wallet-status${wallet.is_active ? ' active' : ''}`}>
                  {wallet.is_active ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <span className="supervisor-wallet-type-label">{walletTypeLabels[wallet.type] ?? walletTypeLabels.other}</span>
              <h3>{wallet.name}</h3>
              <strong className="supervisor-wallet-card-balance">{currency(wallet.balance)}</strong>
              <small>Saldo awal: {currency(wallet.opening_balance)}</small>
              <div className="supervisor-wallet-card-footer">
                <span>Mutasi terposting</span>
                <button type="button" onClick={() => {
                  const nextFilters = { ...filters, wallet_id: String(wallet.id) };
                  setFilterDraft(nextFilters);
                  setFilters(nextFilters);
                  setPage(1);
                  document.getElementById('supervisor-wallet-mutations')?.scrollIntoView({ behavior: 'smooth' });
                }}>Lihat mutasi <span aria-hidden="true">↗</span></button>
              </div>
            </article>
          ))}
          {!loading && !visibleWallets.length && (
            <p className="supervisor-wallet-empty">
              {wallets.length ? 'Tidak ada sumber dana yang cocok dengan filter.' : 'Belum ada sumber dana yang terdaftar.'}
            </p>
          )}
        </div>
      </section>

      <section className="supervisor-wallet-section supervisor-wallet-ledger" id="supervisor-wallet-mutations">
        <div className="supervisor-wallet-section-heading">
          <div>
            <h2>Log mutasi sumber dana</h2>
            <p>{pageInfo.total} transaksi terposting dalam cakupan yang dipilih. Saldo historis per baris tidak tersedia.</p>
          </div>
          <button className="supervisor-wallet-refresh" type="button" onClick={() => setRefresh((current) => current + 1)} disabled={loading}>
            {loading ? 'Memuat...' : 'Muat ulang'}
          </button>
        </div>
        <form className="supervisor-wallet-filters" onSubmit={applyFilters}>
          <label>
            <span>Sumber dana</span>
            <select name="wallet_id" value={filterDraft.wallet_id} onChange={updateDraft}>
              <option value="">Semua sumber</option>
              {wallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
            </select>
          </label>
          <label>
            <span>Jenis mutasi</span>
            <select name="transaction_type" value={filterDraft.transaction_type} onChange={updateDraft}>
              <option value="">Semua jenis</option>
              <option value="income">Pemasukan</option>
              <option value="expense">Pengeluaran</option>
              <option value="transfer">Transfer internal</option>
            </select>
          </label>
          <label>
            <span>Dari tanggal</span>
            <input name="date_from" type="date" value={filterDraft.date_from} onChange={updateDraft} />
          </label>
          <label>
            <span>Sampai tanggal</span>
            <input name="date_to" type="date" min={filterDraft.date_from || undefined} value={filterDraft.date_to} onChange={updateDraft} />
          </label>
          <div className="supervisor-wallet-filter-actions">
            <button className="supervisor-wallet-button primary" type="submit">Terapkan filter</button>
            <button className="supervisor-wallet-button secondary" type="button" onClick={resetFilters}>Reset</button>
          </div>
        </form>

        <div className="supervisor-wallet-table-scroll">
          <table>
            <thead>
              <tr><th>Tanggal</th><th>Sumber dana</th><th>Jenis</th><th>Keterangan</th><th>Nominal</th><th>PIC pencatat</th><th>Status</th></tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td><strong>{dateLabel(transaction.date)}</strong><small>TRX-{String(transaction.id).padStart(6, '0')}</small></td>
                  <td><strong>{transactionMovement(transaction)}</strong><small>{transaction.wallet?.type ? walletTypeLabels[transaction.wallet.type] : 'Pergerakan sumber dana'}</small></td>
                  <td><span className={`supervisor-wallet-transaction-type ${transaction.transaction_type}`}>{transactionTypeLabels[transaction.transaction_type] ?? transaction.transaction_type}</span></td>
                  <td><strong>{transaction.description || transactionTypeLabels[transaction.transaction_type]}</strong><small>{transaction.category?.name ?? (transaction.transaction_type === 'transfer' ? 'Perpindahan internal' : 'Tanpa kategori')}</small></td>
                  <td className={`supervisor-wallet-amount ${transactionAmountClass(transaction.transaction_type)}`}>
                    {transaction.transaction_type === 'income' ? '+' : transaction.transaction_type === 'expense' ? '−' : ''}
                    {currency(transaction.amount)}
                  </td>
                  <td><span className="supervisor-wallet-user">{transaction.user?.name ?? 'Pengguna'}</span></td>
                  <td><span className="supervisor-wallet-posted">Terposting</span></td>
                </tr>
              ))}
              {!loading && transactions.length === 0 && (
                <tr><td className="supervisor-wallet-no-data" colSpan="7">
                  {hasActiveFilters ? 'Tidak ada transaksi yang cocok dengan filter.' : 'Belum ada mutasi terposting pada periode ini.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="supervisor-wallet-pagination">
          <span>Menampilkan {transactions.length ? (pageInfo.currentPage - 1) * 20 + 1 : 0}–{Math.min(pageInfo.currentPage * 20, pageInfo.total)} dari {pageInfo.total} mutasi</span>
          <div>
            <button type="button" disabled={loading || pageInfo.currentPage <= 1} onClick={() => setPage((current) => current - 1)}>Sebelumnya</button>
            <strong>{pageInfo.currentPage} / {pageInfo.lastPage}</strong>
            <button type="button" disabled={loading || pageInfo.currentPage >= pageInfo.lastPage} onClick={() => setPage((current) => current + 1)}>Berikutnya</button>
          </div>
        </div>
      </section>

      <section className="supervisor-wallet-authority">
        <div className="supervisor-wallet-authority-icon" aria-hidden="true">◇</div>
        <div className="supervisor-wallet-authority-content">
          <div className="supervisor-wallet-section-heading">
            <div><h2>Batas kewenangan kas &amp; rekening</h2><p>Pemisahan monitoring dan pencatatan menjaga saldo serta jejak audit tetap akurat.</p></div>
          </div>
          <div className="supervisor-wallet-authority-grid">
            <article><strong>Peran Supervisor</strong><span>Memantau saldo buku, meninjau pengajuan pengeluaran, dan memeriksa hasil rekonsiliasi kas.</span></article>
            <article><strong>Otoritas Owner</strong><span>Mengelola sumber dana, mengubah status akun, dan melakukan transfer antar-kas/rekening.</span></article>
          </div>
          <div className="supervisor-wallet-authority-actions">
            <Link to="/requests">Buka pusat approval <span aria-hidden="true">→</span></Link>
            <Link to="/reconciliations">Buka rekonsiliasi kas <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default SupervisorWalletMonitoring;
