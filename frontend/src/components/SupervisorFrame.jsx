import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import StaffFrame from './StaffFrame';
import '../pages/SupervisorDashboard.css';
import '../pages/OwnerExperience.css';

const navigationByRole = {
  owner: [
    { section: 'UTAMA', links: [
      ['/dashboard', '⌂', 'Dashboard'],
      ['/transactions', '↕', 'Monitoring Transaksi'],
      ['/requests', '▣', 'Pengawasan Pengajuan'],
    ] },
    { section: 'KAS & BUKU BESAR', links: [
      ['/wallets', '▤', 'Kas & Rekening'],
      ['/debts', '⇄', 'Utang & Piutang'],
      ['/reconciliations', '✓', 'Rekonsiliasi Kas'],
      ['/reports', '▥', 'Laporan Keuangan'],
    ] },
    { section: 'MANAJEMEN & KONTROL', links: [
      ['/budgets', '◫', 'Anggaran Operasional'],
      ['/categories', '＋', 'Kategori Arus Kas'],
      ['/users', '♙', 'Pengguna & Staf'],
      ['/audit', '≡', 'Audit Trail'],
    ] },
    { section: 'SISTEM', links: [
      ['/settings', '⚙', 'Pengaturan & Approval'],
    ] },
    { section: 'AKUN', links: [
      ['/notifications', '♧', 'Notifikasi'],
      ['/profile', '⚿', 'Profil & Keamanan'],
    ] },
  ],
  supervisor: [
    { section: 'UTAMA', links: [
      ['/dashboard', '⌂', 'Dashboard'],
      ['/transactions', '↕', 'Monitoring Transaksi'],
      ['/requests', '▣', 'Pusat Approval Pengajuan'],
    ] },
    { section: 'OPERASIONAL & BUKU KAS', links: [
      ['/wallets', '▤', 'Monitoring Kas & Rekening'],
      ['/debts', '⇄', 'Utang & Piutang'],
      ['/reconciliations', '✓', 'Rekonsiliasi Kas'],
      ['/reports', '▥', 'Laporan Operasional'],
    ] },
    { section: 'PENGAWASAN', links: [
      ['/budgets', '◫', 'Pengawasan Anggaran'],
    ] },
    { section: 'AKUN', links: [
      ['/notifications', '♧', 'Notifikasi & Alert'],
      ['/profile', '⚿', 'Profil & Keamanan'],
    ] },
  ],
  staff: [
    { section: 'UTAMA', links: [
      ['/dashboard', '⌂', 'Dashboard'],
      ['/transactions', '↕', 'Transaksi'],
      ['/requests', '▣', 'Pengajuan'],
    ] },
    { section: 'OPERASIONAL', links: [
      ['/wallets', '▤', 'Kas & Rekening'],
      ['/reconciliations', '✓', 'Rekonsiliasi'],
      ['/reports', '▥', 'Laporan'],
    ] },
    { section: 'AKUN', links: [
      ['/notifications', '♧', 'Notifikasi'],
      ['/profile', '⚿', 'Profil & Keamanan'],
    ] },
  ],
};

const SupervisorFrame = ({ active, unreadCount = 0, onLogout, children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const role = user?.role ?? 'staff';
  const roleLabel = { owner: 'Owner', supervisor: 'Supervisor', staff: 'Staff' }[role];
  const navigation = navigationByRole[role] ?? navigationByRole.staff;
  const actionLabel = role === 'supervisor' ? 'Tinjau Pengajuan' : 'Catat transaksi';
  const actionPath = role === 'supervisor' ? '/requests' : '/transactions';
  const chromeScopeClass = role === 'owner' ? undefined : 'owner-workspace owner-chrome-scope';
  const businessName = user?.business?.business_name ?? 'Nama usaha belum tersedia';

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
    setLogoutError('');
    try {
      if (onLogout) {
        await onLogout();
        return;
      }
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setLogoutError('Gagal keluar dari akun. Coba lagi.');
    }
  };

  if (role === 'staff') {
    return (
      <StaffFrame active={active} unreadCount={unreadCount} onLogout={onLogout}>
        {children}
      </StaffFrame>
    );
  }

  return (
    <div className={role === 'owner' ? 'supervisor-app owner-workspace' : 'supervisor-app'}>
      {mobileNavOpen && (
        <button
          type="button"
          className="supervisor-mobile-nav-backdrop"
          aria-label="Tutup menu navigasi"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <div className={chromeScopeClass}>
        <aside id="supervisor-navigation-drawer" className={`supervisor-sidebar${mobileNavOpen ? ' is-mobile-open' : ''}`}>
          <Link to="/dashboard" className="supervisor-brand">
            <img className="supervisor-brand-mark" src="/bocor-halus-mark.png" alt="" />
          </Link>
          <button
            type="button"
            className="supervisor-mobile-nav-close"
            aria-label="Tutup menu navigasi"
            onClick={() => setMobileNavOpen(false)}
          >
            <span aria-hidden="true">×</span>
          </button>
          <div className="supervisor-business-chip"><span>{businessName}</span></div>
          <nav className="supervisor-navigation" aria-label={`Navigasi ${roleLabel.toLowerCase()}`}>
            {navigation.map((group) => (
              <div className="supervisor-nav-group" key={group.section}>
                <span className="supervisor-nav-heading">{group.section}</span>
                {group.links.map(([path, , label]) => (
                  <Link
                    key={path}
                    to={path}
                    className={`supervisor-nav-link ${active === path.slice(1) ? 'active' : ''}`}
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
          <div className="supervisor-authority-note">
            <strong>{role === 'owner' ? 'KONTROL USAHA' : role === 'supervisor' ? 'OTORISASI SUPERVISOR' : 'AKSES STAF'}</strong>
            <span>{role === 'owner'
              ? 'Pantau dan kelola keuangan seluruh usaha.'
              : role === 'supervisor'
                ? 'Keputusan approval dan review tercatat pada audit usaha.'
                : 'Catat aktivitas dan pantau pengajuan keuangan.'}</span>
          </div>
          <div className="supervisor-account">
            <span><strong>{user?.name}</strong><small>{roleLabel}</small></span>
            <button type="button" title="Keluar" aria-label="Keluar" onClick={handleLogout}>Keluar</button>
          </div>
        </aside>
      </div>

      <main className="supervisor-main">
        <div className={chromeScopeClass}>
          <header className="supervisor-topbar">
            <div className="owner-topbar-business" title={businessName}>
              <button
                type="button"
                className="supervisor-mobile-nav-toggle"
                aria-label={mobileNavOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                aria-controls="supervisor-navigation-drawer"
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen((open) => !open)}
              >
                <span aria-hidden="true">{mobileNavOpen ? '×' : '☰'}</span>
              </button>
              <strong>{businessName}</strong>
              <span className="owner-topbar-session">{role === 'supervisor' ? 'Pengawasan aktif' : 'Sesi aktif'}</span>
            </div>
            <div className="supervisor-topbar-actions owner-topbar-actions">
              <Link
                to={role === 'owner' ? '/reconciliations' : actionPath}
                state={role === 'owner' ? { openReconciliationForm: true } : undefined}
                className="supervisor-action-link owner-cash-action"
              >
                {role === 'owner' ? 'Rekonsiliasi Kas' : actionLabel}
              </Link>
              <Link to="/notifications" className="supervisor-notification-button" aria-label={`Notifikasi, ${unreadCount} belum dibaca`}>
                <span>Notifikasi</span>{unreadCount > 0 && <b>{unreadCount}</b>}
              </Link>
              <Link to="/profile" className="owner-profile-link" aria-label="Buka profil dan keamanan">
                <span><strong>{user?.name}</strong><small>{roleLabel}{role === 'supervisor' ? ' / Approver' : ''}</small></span>
              </Link>
            </div>
          </header>
        </div>
        <div className="supervisor-page-content" key={active}>
          {logoutError && <div className="supervisor-alert error" role="alert">{logoutError}</div>}
          {children}
        </div>
      </main>
    </div>
  );
};

export default SupervisorFrame;