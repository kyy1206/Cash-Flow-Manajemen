import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import PasswordRequirements from '../components/PasswordRequirements';
import { isPasswordValid } from '../utils/passwordPolicy';
import './AuthPages.css';

function Register() {
  const { setupOwner } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', business_name: '', password: '', password_confirmation: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (!isPasswordValid(form.password)) {
      setError('Password belum memenuhi semua ketentuan.');
      return;
    }
    if (form.password !== form.password_confirmation) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    setSaving(true);
    try {
      await setupOwner(form);
      navigate('/dashboard', { replace: true });
    } catch (requestError) {
      setError(Object.values(requestError?.response?.data?.errors ?? {})[0]?.[0]
        ?? requestError?.response?.data?.message
        ?? 'Setup Owner gagal.');
    } finally {
      setSaving(false);
    }
  };

  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  return (
    <main className="auth-page auth-page-register">
      <div className="auth-orb auth-orb-one" aria-hidden="true" />
      <div className="auth-orb auth-orb-two" aria-hidden="true" />
      <header className="auth-header">
        <Link to="/" className="auth-brand" aria-label="Bocor Halus, beranda">
          <img src="/bocor-halus-mark.png" alt="" />
          <span>Bocor Halus<small>KEUANGAN USAHA LEBIH TERATUR</small></span>
        </Link>
        <Link className="auth-header-link" to="/login">Sudah punya akun? <strong>Masuk</strong></Link>
      </header>

      <section className="auth-layout auth-layout-register" aria-label="Daftar akun Owner">
        <aside className="auth-showcase">
          <span className="auth-showcase-label"><i /> MULAI DARI SATU LANGKAH</span>
          <h1>Bangun usaha yang<br /><span>lebih teratur.</span></h1>
          <p>Buat ruang kerja keuangan usaha Anda. Supervisor dan Staff bisa ditambahkan setelah setup selesai.</p>
          <div className="auth-steps">
            <div className="auth-step"><span>01</span><div><strong>Buat akun Owner</strong><small>Atur akses utama usaha</small></div><b>✓</b></div>
            <div className="auth-step"><span>02</span><div><strong>Siapkan ruang kerja</strong><small>Mulai catat arus kas</small></div><b>02</b></div>
            <div className="auth-step"><span>03</span><div><strong>Undang tim Anda</strong><small>Kelola akses berbasis peran</small></div><b>03</b></div>
          </div>
          <div className="auth-trust"><span>✓</span> Data usaha terpisah <span>·</span> Kontrol tetap di tangan Anda</div>
        </aside>

        <div className="auth-card auth-card-register" role="region" aria-labelledby="register-title">
          <div className="auth-card-heading">
            <span className="auth-eyebrow">MULAI GRATIS, SIAPKAN USAHA</span>
            <h2 id="register-title">Buat akun Owner</h2>
            <p>Isi detail akun dan usaha untuk memulai.</p>
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <form className="auth-form auth-register-form" onSubmit={submit}>
            <label htmlFor="owner-name">Nama Owner</label>
            <div className="auth-input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              <input id="owner-name" name="name" value={form.name} onChange={change} autoComplete="name" placeholder="Nama lengkap" required />
            </div>

            <label htmlFor="owner-email">Email</label>
            <div className="auth-input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg>
              <input id="owner-email" name="email" type="email" value={form.email} onChange={change} autoComplete="email" placeholder="nama@email.com" required />
            </div>

            <label htmlFor="business-name">Nama usaha</label>
            <div className="auth-input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h1m4 0h1m-6 4h1m4 0h1m-5 7v-4h4v4" /></svg>
              <input id="business-name" name="business_name" value={form.business_name} onChange={change} placeholder="Contoh: Kedai Pagi" required />
            </div>

            <div className="auth-register-passwords">
              <label htmlFor="owner-password">Password</label>
              <div className="auth-input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
                <input id="owner-password" name="password" type={showPasswords ? 'text' : 'password'} minLength="8" value={form.password} onChange={change} autoComplete="new-password" placeholder="Min. 8 karakter" required />
              </div>
              <PasswordRequirements password={form.password} />
              <label htmlFor="password-confirmation">Konfirmasi password</label>
              <div className="auth-input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
                <input id="password-confirmation" name="password_confirmation" type={showPasswords ? 'text' : 'password'} minLength="8" value={form.password_confirmation} onChange={change} autoComplete="new-password" placeholder="Ulangi password" required />
              </div>
            </div>

            <button type="button" className="auth-password-toggle" onClick={() => setShowPasswords((visible) => !visible)}>
              {showPasswords ? 'Sembunyikan password' : 'Tampilkan password'}
            </button>
            <button className="auth-submit" type="submit" disabled={saving} aria-busy={saving}>
              {saving ? <><span className="auth-spinner" /> Menyiapkan usaha...</> : <>Buat akun dan usaha <span aria-hidden="true">→</span></>}
            </button>
          </form>

          <p className="auth-switch">Sudah memiliki akun? <Link to="/login">Masuk di sini</Link></p>
          <div className="auth-security"><span aria-hidden="true">▣</span> Informasi akun Anda terlindungi</div>
        </div>
      </section>

      <footer className="auth-footer">
        <span>© {new Date().getFullYear()} Bocor Halus</span>
        <span>Catat rapi. Kelola pasti.</span>
      </footer>
    </main>
  );
}

export default Register;
