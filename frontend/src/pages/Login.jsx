import { useState, useRef, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import './AuthPages.css';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const from = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      if (isMounted.current) navigate(from, { replace: true });
    } catch (requestError) {
      const message = requestError?.response?.data?.message
        || requestError?.message
        || 'Login gagal. Periksa email dan password.';
      if (isMounted.current) setError(message);
    } finally {
      if (isMounted.current) setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-orb auth-orb-one" aria-hidden="true" />
      <div className="auth-orb auth-orb-two" aria-hidden="true" />
      <header className="auth-header">
        <Link to="/" className="auth-brand" aria-label="Bocor Halus, beranda">
          <img src="/bocor-halus-mark.png" alt="" />
          <span>Bocor Halus<small>KEUANGAN USAHA LEBIH TERATUR</small></span>
        </Link>
        <Link className="auth-header-link" to="/register">Belum punya akun? <strong>Mulai</strong></Link>
      </header>

      <section className="auth-layout" aria-label="Masuk ke akun">
        <aside className="auth-showcase">
          <span className="auth-showcase-label"><i /> RUANG KERJA USAHA ANDA</span>
          <h1>Semua arus kas,<br /><span>lebih terkendali.</span></h1>
          <p>Kelola transaksi, saldo, dan persetujuan pengeluaran dari satu tempat yang aman.</p>
          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview-top"><span>Ringkasan usaha</span><i>● ● ●</i></div>
            <small>SALDO TERKINI</small>
            <strong>Rp 24.850.000</strong>
            <div className="auth-preview-chart"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            <div className="auth-preview-bottom"><span>Arus kas terpantau</span><b>● Aktif</b></div>
          </div>
          <div className="auth-trust"><span>✓</span> Akses berbasis peran <span>·</span> Riwayat aktivitas tercatat</div>
        </aside>

        <div className="auth-card" role="region" aria-labelledby="login-title">
          <div className="auth-card-heading">
            <span className="auth-eyebrow">SENANG MELIHAT ANDA KEMBALI</span>
            <h2 id="login-title">Masuk ke akun</h2>
            <p>Lanjutkan mengelola keuangan usaha Anda.</p>
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <label htmlFor="email">Email</label>
            <div className="auth-input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg>
              <input
                id="email"
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@email.com"
                required
                autoComplete="email"
                autoFocus
              />
            </div>

            <div className="auth-label-row">
              <label htmlFor="password">Password</label>
              <Link to="/forgot-password">Lupa password?</Link>
            </div>
            <div className="auth-input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan password"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="auth-reveal"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? 'Sembunyikan' : 'Tampilkan'}
              </button>
            </div>
            <p className="auth-login-password-note">
              Gunakan password yang sudah terdaftar. Persyaratan lengkap berlaku saat membuat atau mengganti password.
            </p>

            <label className="auth-remember"><input type="checkbox" /> <span>Ingat saya</span></label>
            <button className="auth-submit" type="submit" disabled={loading} aria-busy={loading}>
              {loading ? <><span className="auth-spinner" /> Memproses...</> : <>Masuk <span aria-hidden="true">→</span></>}
            </button>
          </form>

          <p className="auth-switch">Baru di Bocor Halus? <Link to="/register">Buat akun Owner</Link></p>
          <div className="auth-security"><span aria-hidden="true">▣</span> Informasi akun Anda terlindungi</div>
        </div>
      </section>

      <footer className="auth-footer">
        <span>© {new Date().getFullYear()} Bocor Halus</span>
        <span>Catat rapi. Kelola pasti.</span>
      </footer>
    </main>
  );
};

export default Login;
