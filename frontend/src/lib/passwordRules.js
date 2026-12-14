// Same rules as passwordProblem() in backend/api/config/helpers.php, which has the final say.

const COMMON = ['password', 'qwerty', 'letmein', 'welcome', 'iloveyou', 'admin', 'chess', '12345', 'abc123'];

/** Turns common swaps back into letters, so P@ssw0rd still reads as "password". */
const plain = (text) =>
  text.toLowerCase().replace(/[@401!3$57]/g, (c) => ({ '@': 'a', 4: 'a', 0: 'o', 1: 'i', '!': 'i', 3: 'e', $: 's', 5: 's', 7: 't' })[c]);

/** `personal`: names, email and usernames the password must not contain. */
export function checkPassword(password, personal = []) {
  const lower = password.toLowerCase();
  const own = personal
    .flatMap((p) => (p || '').toLowerCase().split(/[@\s]/).slice(0, 1))
    .filter((p) => p.length >= 4);
  const guessable =
    COMMON.some((w) => lower.includes(w) || plain(password).includes(w)) || own.some((p) => lower.includes(p)) || /(.)\1{3}/.test(lower);

  return [
    { label: 'At least 10 characters', met: password.length >= 10 && new TextEncoder().encode(password).length <= 72 },
    { label: 'An uppercase and a lowercase letter', met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: 'A number', met: /\d/.test(password) },
    { label: 'A symbol, such as ! or -', met: /[^A-Za-z0-9\s]/.test(password) },
    { label: 'Not a common word, your name or your email', met: password.length > 0 && !guessable },
  ];
}

export const isStrongPassword = (password, personal) => checkPassword(password, personal).every((r) => r.met);
