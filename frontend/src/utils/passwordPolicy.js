export const passwordRequirements = [
  { id: 'length', label: 'Minimal 8 karakter', test: (password) => Array.from(password).length >= 8 },
  { id: 'uppercase', label: 'Memiliki huruf besar', test: (password) => /\p{Lu}/u.test(password) },
  { id: 'lowercase', label: 'Memiliki huruf kecil', test: (password) => /\p{Ll}/u.test(password) },
  { id: 'number', label: 'Memiliki angka', test: (password) => /\p{N}/u.test(password) },
  { id: 'symbol', label: 'Memiliki simbol', test: (password) => /[\p{Z}\p{S}\p{P}]/u.test(password) },
];

export const isPasswordValid = (password) => passwordRequirements.every(({ test }) => test(password));
