import { useEffect, useState } from 'react';
import api from '../services/api';

const currency = (amount = 0) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(Number(amount));

const DebtApprovalQueue = ({ refreshKey, onRefresh }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/debt-approval-requests', { params: { status: 'pending' } })
      .then((response) => {
        if (active) {
          setRequests(response.data.data.data ?? []);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message ?? 'Permintaan persetujuan gagal dimuat.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey]);

  const decide = async (item, decision) => {
    const decisionNote = decision === 'reject'
      ? window.prompt('Tuliskan alasan penolakan (minimal 5 karakter):')
      : '';
    if (decision === 'reject' && decisionNote === null) return;
    if (decision === 'reject' && decisionNote.trim().length < 5) {
      setError('Alasan penolakan harus berisi minimal 5 karakter.');
      return;
    }

    setBusyId(item.id);
    setError('');
    setNotice('');
    try {
      await api.post(`/debt-approval-requests/${item.id}/${decision}`, {
        ...(decisionNote ? { decision_note: decisionNote.trim() } : {}),
      });
      setNotice(decision === 'approve' ? 'Permintaan disetujui.' : 'Permintaan ditolak.');
      onRefresh();
    } catch (requestError) {
      setError(requestError.response?.data?.message ?? 'Keputusan tidak berhasil disimpan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="business-panel debt-approval-queue" aria-labelledby="debt-approval-title">
      <div className="business-section-heading">
        <div>
          <h2 id="debt-approval-title">Persetujuan utang &amp; piutang</h2>
          <small>Owner meninjau catatan baru dan setiap permintaan pembayaran/penerimaan Supervisor.</small>
        </div>
        <span className="business-status">{requests.length} menunggu</span>
      </div>
      {error && <p className="business-error" role="alert">{error}</p>}
      {notice && <p className="business-success" role="status">{notice}</p>}
      {loading ? <p className="business-muted">Memuat permintaan…</p>
        : requests.length ? (
          <div className="business-list">
            {requests.map((item) => {
              const isCreate = item.request_type === 'create_debt';
              const typeLabel = item.type === 'payable' ? 'Utang supplier' : 'Piutang pelanggan';
              const counterparty = isCreate ? item.counterparty : item.debt?.counterparty;
              const amount = isCreate ? item.original_amount : item.amount;
              return (
                <article className="business-list-item" key={item.id}>
                  <div>
                    <strong>{isCreate ? `Catatan baru · ${typeLabel}` : `${item.debt?.type === 'payable' ? 'Pembayaran utang' : 'Penerimaan piutang'}`}</strong>
                    <span>{counterparty} · diajukan {item.requester?.name ?? 'Supervisor'}</span>
                    {isCreate && item.due_date && <small>Jatuh tempo {item.due_date}</small>}
                    {!isCreate && item.payment_date && <small>Tanggal transaksi {item.payment_date} · kas: {item.wallet?.name ?? 'sumber kas'}</small>}
                    {item.description && <small>{item.description}</small>}
                  </div>
                  <div className="business-request-value">
                    <strong>{currency(amount)}</strong>
                    <span>{isCreate
                      ? 'Catatan masuk ke buku setelah disetujui.'
                      : 'Saldo kas berubah saat Supervisor mencatat pembayaran yang disetujui.'}</span>
                  </div>
                  <div className="business-actions">
                    <button className="business-button" type="button" onClick={() => decide(item, 'approve')} disabled={busyId !== null}>
                      {busyId === item.id ? 'Menyimpan…' : 'Setujui'}
                    </button>
                    <button className="business-button secondary" type="button" onClick={() => decide(item, 'reject')} disabled={busyId !== null}>
                      Tolak
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <p className="business-muted">Tidak ada permintaan utang/piutang yang menunggu persetujuan.</p>}
    </section>
  );
};

export default DebtApprovalQueue;
