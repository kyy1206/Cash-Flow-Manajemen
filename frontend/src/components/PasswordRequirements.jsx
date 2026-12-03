import { passwordRequirements } from '../utils/passwordPolicy';
import './PasswordRequirements.css';

const PasswordRequirements = ({ password = '' }) => (
  <ul className="password-requirements" aria-label="Persyaratan password">
    {passwordRequirements.map(({ id, label, test }) => {
      const fulfilled = test(password);

      return (
        <li key={id} className={fulfilled ? 'is-fulfilled' : ''}>
          <span aria-hidden="true">{fulfilled ? '✓' : '○'}</span>
          {label}
        </li>
      );
    })}
  </ul>
);

export default PasswordRequirements;
