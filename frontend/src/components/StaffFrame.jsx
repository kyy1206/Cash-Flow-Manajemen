import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import '../pages/StaffDashboard.css';

const navigation = [
  {
    section: 'UTAMA OPERASIONAL',
    links: [
      ['/dashboard', '⌂', 'Dashboard Staf'],
      ['/transactions', '↕', 'Buku Kas & Transaksi'],
      ['/requests', '▣', 'Pengajuan Pengeluaran'],
    ],
  },
  {
    section: 'KAS & PEMBUKUAN',
    links: [
      ['/wallets', '▤', 'Kas & Rekening Usaha'],
      ['/reconciliations', '✓', 'Hitung Fisik Kas'],
      ['/reports', '▥', 'Laporan Operasional'],
    ],
  },
  {
    section: 'AKUN & SISTEM',
    links: [
      ['/notifications', '♧', 'Notifikasi & Status'],
      ['/profile', '⚿', 'Profil & Keamanan'],
    ],
  },
];

const StaffFrame = ({ active, unreadCount = 0, onLogout, children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileNavOpen]);

  const handleLogout = async () => {
    if (loggingOut) return;

    setLogoutError('');
    setLoggingOut(true);
    try {
      if (onLogout) {
        await onLogout();
        return;
      }
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setLogoutError('Gagal keluar dari akun. Coba lagi.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="staff-app">
      {mobileNavOpen && (
        <button
          type="button"
          className="staff-mobile-nav-backdrop"
          aria-label="Tutup menu navigasi"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside id="staff-navigation-drawer" className={`staff-sidebar${mobileNavOpen ? ' is-mobile-open' : ''}`}>
        <Link to="/dashboard" className="staff-brand">
          <img className="staff-brand-mark" src="/bocor-halus-mark.png" alt="" />
        </Link>
        <button
          type="button"
          className="staff-mobile-nav-close"
          aria-label="Tutup menu navigasi"
          onClick={() => setMobileNavOpen(false)}
        >
          <span aria-hidden="true">×</span>
        </button>
        <div className="staff-business-chip">
          Operasional staf aktif
        </div>
        <nav className="staff-navigation" aria-label="Navigasi staf operasional">
          {navigation.map((group) => (
            <div className="staff-nav-group" key={group.section}>
              <span className="staff-nav-heading">{group.section}</span>
              {group.links.map(([path, , label]) => (
                <Link
                  key={path}
                  to={path}
                  className={`staff-nav-link ${active === path.slice(1) ? 'active' : ''}`}
                  aria-current={active === path.slice(1) ? 'page' : undefined}
                  onClick={() => setMobileNavOpen(false)}
                >
                  {label}
                  {path === '/notifications' && unreadCount > 0 && <b>{unreadCount}</b>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="staff-sidebar-spacer" />
        <div className="staff-authority-note">
          <strong>PERAN OPERATOR STAF</strong>
          <span>Catat transaksi harian, ajukan biaya, dan bukukan realisasi setelah disetujui.</span>
        </div>
        <div className="staff-account">
          <span>
            <strong>{user?.name}</strong>
            <small>Staf Operasional</small>
          </span>
          <button
            type="button"
            className="staff-sidebar-logout"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? 'Keluar...' : 'Keluar'}
          </button>
        </div>
      </aside>

      <main className="staff-main">
        <header className="staff-topbar">
          <div className="staff-topbar-brand">
            <button
              type="button"
              className="staff-mobile-nav-toggle"
              aria-label={mobileNavOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-controls="staff-navigation-drawer"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              <span aria-hidden="true">{mobileNavOpen ? '×' : '☰'}</span>
            </button>
            <strong>Bocor Halus</strong>
            <span>PORTAL OPERASIONAL · Pencatatan Harian</span>
          </div>
          <div className="staff-topbar-actions">
            <span className="staff-online">
              Operator aktif
            </span>
            <Link to="/transactions" className="staff-action-link primary">
              Catat Penjualan / Kas
            </Link>
            <Link to="/requests" className="staff-action-link secondary">
              Ajukan Biaya
            </Link>
            <Link
              to="/notifications"
              className="staff-notification-button"
              aria-label={`Notifikasi, ${unreadCount} belum dibaca`}
            >
              <span>Notifikasi</span>{unreadCount > 0 && <b>{unreadCount}</b>}
            </Link>
            <button
              type="button"
              className="staff-logout-button"
              onClick={handleLogout}
              disabled={loggingOut}
              aria-label={loggingOut ? 'Sedang keluar dari akun' : 'Keluar dari akun'}
            >
              {loggingOut ? 'Keluar...' : 'Keluar'}
            </button>
            <span className="staff-profile">
              <span>
                <strong>{user?.name}</strong>
                <small>Staf Operasional</small>
              </span>
            </span>
          </div>
        </header>
        {logoutError && <div className="staff-alert error" role="alert">{logoutError}</div>}
        <div className="staff-page-content">{children}</div>
      </main>
    </div>
  );
};

export default StaffFrame;
