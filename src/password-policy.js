const symbols = "!@#$%^&*()_+-=[]{};':\"\\|,.<>/?\x60~";

export function hasSequentialRun(password) {
  const text = String(password).toLowerCase();
  for (let i = 0; i <= text.length - 4; i++) {
    const part = text.slice(i, i + 4);
    if (!/^[a-z]{4}$|^[0-9]{4}$/.test(part)) continue;
    const codes = [...part].map(c => c.charCodeAt(0));
    const steps = codes.slice(1).map((code, index) => code - codes[index]);
    if (steps.every(step => step === 1) || steps.every(step => step === -1)) return true;
  }
  return false;
}

export function passwordRequirements(password) {
  const value = String(password);
  return [
    {label: 'Uma letra maiúscula (A–Z)', met: /[A-Z]/.test(value)},
    {label: 'Uma letra minúscula (a–z)', met: /[a-z]/.test(value)},
    {label: 'Um número', met: /[0-9]/.test(value)},
    {label: 'Um caractere especial', met: [...value].some(c => symbols.includes(c))},
    {label: 'Sem sequências de quatro letras ou números', met: !hasSequentialRun(value)}
  ];
}
