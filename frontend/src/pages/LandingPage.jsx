import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import './LandingPage.css';

const sampleTransactions = [
  { time: '09:14', name: 'Pembelian bahan baku', category: 'Bahan Baku', amount: '− Rp 485.000', type: 'expense' },
  { time: '10:32', name: 'Pemasukan penjualan', category: 'Penjualan', amount: '+ Rp 1.250.000', type: 'income' },
  { time: '11:06', name: 'Biaya operasional', category: 'Operasional', amount: '− Rp 175.000', type: 'expense' },
];

const features = [
  {
    number: '01',
    icon: '↕',
    tone: 'blue',
    title: 'Satu buku transaksi',
    description: 'Catat pemasukan dan pengeluaran berdasarkan kategori dan sumber dana. Saldo mengikuti transaksi yang sudah diposting.',
    detail: 'Riwayat tidak dihapus diam-diam',
  },
  {
    number: '02',
    icon: '✓',
    tone: 'green',
    title: 'Persetujuan berjenjang',
    description: 'Staff mengirim pengajuan kepada Supervisor. Pengeluaran Supervisor yang wajib approval menunggu keputusan Owner.',
    detail: 'Catatan keputusan tersimpan',
  },
  {
    number: '03',
    icon: '▤',
    tone: 'orange',
    title: 'Anggaran yang terpantau',
    description: 'Owner menetapkan target dan alokasi; Supervisor memantau realisasi serta mengirim rekomendasi tanpa mengubah pagu.',
    detail: 'Peringatan saat melewati ambang',
  },
  {
    number: '04',
    icon: '◉',
    tone: 'purple',
    title: 'Rekonsiliasi kas',
    description: 'Bandingkan saldo sistem dengan hasil hitung. Supervisor meninjau atau meminta hitung ulang tanpa mengubah saldo.',
    detail: 'Hasil review terpisah dari saldo',
  },
];

const roles = [
  {
    number: '01',
    name: 'Owner',
    subtitle: 'Kontrol usaha',
    icon: '⌂',
    description: 'Mengatur pengguna dan kebijakan, mengelola sumber dana serta anggaran, lalu meninjau aktivitas usaha.',
    access: ['Melihat seluruh data usaha', 'Mengubah anggaran dan pengaturan', 'Menyetujui transaksi Supervisor berisiko'],
  },
  {
    number: '02',
    name: 'Supervisor',
    subtitle: 'Pengawasan operasional',
    icon: '◇',
    description: 'Memantau transaksi, memeriksa pengajuan Staff, dan menindaklanjuti rekonsiliasi serta anggaran.',
    access: ['Meninjau transaksi Staff', 'Mencatat transaksi rutin', 'Pengeluaran berisiko menunggu Owner'],
  },
  {
    number: '03',
    name: 'Staff',
    subtitle: 'Pencatatan harian',
    icon: '◌',
    description: 'Mencatat transaksi dengan bukti dan mengajukan pengeluaran yang memerlukan persetujuan.',
    access: ['Melihat transaksi sendiri', 'Mengirim transaksi untuk validasi', 'Mencatat pembayaran pengajuan sendiri'],
  },
];

const LandingPage = () => {
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });

    document.querySelectorAll('.landing-page [data-reveal]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-page">
      <header className="landing-header">
        <Link to="/" className="landing-brand" aria-label="Bocor Halus, beranda">
          <span className="landing-brand-mark" aria-hidden="true">BH</span>
          <span><strong>Bocor Halus</strong><small>KEUANGAN USAHA</small></span>
        </Link>
        <nav className="landing-navigation" aria-label="Navigasi landing page">
          <a href="#ikhtisar">Ikhtisar</a>
          <a href="#fitur">Fitur</a>
          <a href="#peran">Peran</a>
          <a href="#prinsip">Prinsip</a>
        </nav>
        <div className="landing-header-actions">
          <Link to="/login" className="landing-login-link">Masuk</Link>
          <Link to="/register" className="landing-header-cta">Mulai <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <main>
        <section className="landing-hero" id="ikhtisar" aria-labelledby="landing-title">
          <div className="landing-ambient landing-ambient-one" aria-hidden="true" />
          <div className="landing-ambient landing-ambient-two" aria-hidden="true" />
          <div className="landing-hero-copy" data-reveal>
            <span className="landing-eyebrow"><i aria-hidden="true" /> KEUANGAN USAHA, LEBIH TERATUR</span>
            <h1 id="landing-title">Rapi dalam pencatatan.<br /><span>Jelas dalam pengawasan.</span></h1>
            <p>Catat arus kas, tinjau pengeluaran, dan pantau anggaran dalam satu ruang kerja dengan batas akses yang mengikuti peran.</p>
            <div className="landing-hero-actions">
              <Link to="/register" className="landing-button primary">Mulai setup Owner <span aria-hidden="true">↗</span></Link>
              <a href="#fitur" className="landing-button quiet">Jelajahi fitur <span aria-hidden="true">↓</span></a>
            </div>
            <div className="landing-trust-line" aria-label="Fokus produk">
              <span>01</span> Pencatatan <b>·</b> <span>02</span> Persetujuan <b>·</b> <span>03</span> Pengawasan
            </div>
          </div>

          <div className="landing-preview-wrap" data-reveal aria-label="Pratinjau dashboard dengan data ilustrasi">
            <div className="landing-preview-glow" aria-hidden="true" />
            <div className="landing-preview-window">
              <div className="landing-preview-bar">
                <div className="landing-window-controls" aria-hidden="true"><i /><i /><i /></div>
                <div className="landing-preview-title">RINGKASAN KEUANGAN USAHA</div>
                <span className="landing-preview-period">Pratinjau · Ilustrasi</span>
              </div>
              <div className="landing-preview-body">
                <aside className="landing-preview-nav" aria-hidden="true">
                  <b className="active"><i>⌂</i><span>Dashboard</span></b>
                  <b><i>↕</i><span>Transaksi</span></b>
                  <b><i>✓</i><span>Pengajuan</span></b>
                  <b><i>▤</i><span>Anggaran</span></b>
                  <b><i>◉</i><span>Rekonsiliasi</span></b>
                </aside>
                <div className="landing-preview-content">
                  <div className="landing-preview-heading">
                    <div><small>DATA ILUSTRASI</small><strong>Aktivitas keuangan</strong></div>
                    <span className="landing-preview-business"><i aria-hidden="true" /> Satu usaha</span>
                  </div>
                  <div className="landing-preview-metrics">
                    <article><small>Saldo kas &amp; rekening</small><strong>Rp 18.420.000</strong><span>2 sumber dana</span></article>
                    <article><small>Pengeluaran periode</small><strong>Rp 6.285.000</strong><span className="good">Tercatat</span></article>
                    <article><small>Menunggu keputusan</small><strong>02 catatan</strong><span className="attention">Perlu ditinjau</span></article>
                  </div>
                  <div className="landing-preview-lower">
                    <section className="landing-preview-transactions">
                      <header><strong>Aktivitas terbaru</strong><span>Semua transaksi</span></header>
                      <div className="landing-preview-transaction-list">
                        {sampleTransactions.map((transaction) => (
                          <div className="landing-preview-transaction" key={transaction.time}>
                            <i className={transaction.type} aria-hidden="true">{transaction.type === 'income' ? '↗' : '↙'}</i>
                            <span><b>{transaction.name}</b><small>{transaction.time} · {transaction.category}</small></span>
                            <strong className={transaction.type}>{transaction.amount}</strong>
                          </div>
                        ))}
                      </div>
                    </section>
                    <section className="landing-preview-budget">
                      <header><strong>Realisasi anggaran</strong><span>Ilustrasi</span></header>
                      <div className="landing-budget-total"><span>Pengeluaran terpakai</span><b>67%</b></div>
                      <div className="landing-budget-track" role="img" aria-label="Ilustrasi realisasi anggaran 67 persen"><i /></div>
                      <div className="landing-budget-legend"><span><i /> Terpakai</span><span><i /> Tersedia</span></div>
                      <div className="landing-preview-note"><i aria-hidden="true">✓</i><span>Catatan dan saldo mengikuti status posting.</span></div>
                    </section>
                  </div>
                </div>
              </div>
              <div className="landing-preview-caption"><span>PRATINJAU DASHBOARD</span><span>SELURUH ANGKA BERSIFAT ILUSTRATIF</span></div>
            </div>
          </div>
          <div className="landing-hero-foot"><span>KEUANGAN OPERASIONAL</span><span>Satu usaha · Data terstruktur · Akses sesuai peran</span><a href="#fitur" aria-label="Gulir ke fitur">↓</a></div>
        </section>

        <section className="landing-intro" id="fitur">
          <div className="landing-section-label" data-reveal><span>01</span><span>RAPIKAN OPERASIONAL</span></div>
          <div className="landing-intro-copy" data-reveal>
            <h2>Setiap angka punya<br />jejak yang jelas.</h2>
            <p>Satukan pencatatan kas, alur persetujuan, anggaran, dan rekonsiliasi—tanpa mencampur kewenangan setiap peran.</p>
          </div>
        </section>

        <section className="landing-feature-grid" aria-label="Fitur utama Bocor Halus">
          {features.map((feature) => (
            <article className={`landing-feature landing-feature-${feature.tone}`} key={feature.number} data-reveal>
              <div className="landing-feature-top"><span className="landing-feature-number">{feature.number}</span><span className="landing-feature-icon" aria-hidden="true">{feature.icon}</span></div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
              <div className="landing-feature-detail"><i aria-hidden="true" />{feature.detail}</div>
            </article>
          ))}
        </section>

        <section className="landing-roles" id="peran">
          <div className="landing-roles-heading" data-reveal>
            <div className="landing-section-label"><span>02</span><span>WEWENANG YANG TERPISAH</span></div>
            <h2>Tiga peran.<br /><span>Satu alur yang jelas.</span></h2>
            <p>Informasi usaha terhubung, sementara tindakan tetap dibatasi sesuai tanggung jawab.</p>
          </div>
          <div className="landing-role-grid">
            {roles.map((role) => (
              <article className="landing-role-card" key={role.number} data-reveal>
                <div className="landing-role-card-top"><span>{role.number}</span><i aria-hidden="true">{role.icon}</i></div>
                <p className="landing-role-subtitle">{role.subtitle}</p>
                <h3>{role.name}</h3>
                <p className="landing-role-description">{role.description}</p>
                <ul>
                  {role.access.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-workflow" id="alur">
          <div className="landing-section-label" data-reveal><span>03</span><span>DARI CATATAN KE KEPUTUSAN</span></div>
          <div className="landing-workflow-content">
            <div data-reveal><h2>Alurnya sederhana.<br />Batasnya tetap jelas.</h2><p>Setiap perubahan saldo berasal dari transaksi yang sudah diposting.</p></div>
            <div className="landing-workflow-list">
              <article data-reveal><span>01</span><div><strong>Catat dengan konteks</strong><p>Pilih kategori dan sumber dana; Staff melampirkan bukti untuk pemeriksaan.</p></div><i aria-hidden="true">↗</i></article>
              <article data-reveal><span>02</span><div><strong>Tinjau sesuai peran</strong><p>Supervisor memeriksa catatan Staff. Pengeluaran Supervisor berisiko menunggu Owner.</p></div><i aria-hidden="true">↗</i></article>
              <article data-reveal><span>03</span><div><strong>Pantau hasilnya</strong><p>Saldo, laporan, dan realisasi anggaran mengikuti transaksi yang telah diposting.</p></div><i aria-hidden="true">↗</i></article>
            </div>
          </div>
        </section>

        <section className="landing-principles" id="prinsip">
          <div className="landing-principles-copy" data-reveal>
            <span className="landing-eyebrow"><i aria-hidden="true" /> DATA DAN AKSES</span>
            <h2>Terhubung untuk usaha.<br /><span>Terbatas untuk setiap peran.</span></h2>
            <p>Bocor Halus berfokus pada satu usaha per instalasi. Owner dan Supervisor memantau data usaha, sedangkan Staff dibatasi pada catatan transaksinya sendiri.</p>
            <Link to="/register" className="landing-text-link">Siapkan Owner pertama <span aria-hidden="true">↗</span></Link>
          </div>
          <div className="landing-principle-cards" data-reveal>
            <article><span className="landing-principle-icon">⌑</span><div><strong>Perubahan dapat ditelusuri</strong><p>Transaksi posted tidak diedit atau dihapus; koreksi Owner dibuat sebagai reversal.</p></div><span className="landing-principle-mark">01</span></article>
            <article><span className="landing-principle-icon">◈</span><div><strong>Saldo punya sumber</strong><p>Saldo dihitung dari saldo awal dan mutasi yang sudah diposting.</p></div><span className="landing-principle-mark">02</span></article>
            <article><span className="landing-principle-icon">◎</span><div><strong>Fokus pada operasional</strong><p>Bukan POS: tidak mengelola pesanan, katalog barang, atau stok.</p></div><span className="landing-principle-mark">03</span></article>
          </div>
        </section>

        <section className="landing-final-cta" data-reveal>
          <div className="landing-cta-orb" aria-hidden="true" />
          <div className="landing-cta-content">
            <span className="landing-eyebrow"><i aria-hidden="true" /> MULAI DARI SATU USAHA</span>
            <h2>Bangun kebiasaan kas<br />yang lebih tertib.</h2>
            <p>Siapkan Owner pertama, lalu kelola pencatatan keuangan dengan akses yang jelas untuk tim Anda.</p>
            <div className="landing-hero-actions">
              <Link to="/register" className="landing-button primary">Daftarkan Owner <span aria-hidden="true">↗</span></Link>
              <Link to="/login" className="landing-button glass">Sudah punya akun? Masuk</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <Link to="/" className="landing-brand" aria-label="Bocor Halus, beranda">
          <span className="landing-brand-mark" aria-hidden="true">BH</span>
          <span><strong>Bocor Halus</strong><small>KEUANGAN USAHA</small></span>
        </Link>
        <span>Portal keuangan operasional usaha.</span>
        <div><a href="#prinsip">Prinsip akses</a><Link to="/login">Masuk akun <span aria-hidden="true">↗</span></Link></div>
      </footer>
    </div>
  );
};

export default LandingPage;
