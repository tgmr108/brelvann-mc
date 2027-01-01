// Validación de interfaz. El servidor debe aplicar también su propia política.
export function passwordIssue(password, repeated, rules) {
  if (typeof password !== 'string' || typeof repeated !== 'string' || !password) return 'EMPTY_PASSWORD';
  if (password !== repeated) return 'PASSWORD_MISMATCH';
  if (!rules || !Number.isInteger(rules.minLength) || !Number.isInteger(rules.maxLength) || rules.minLength < 1 || rules.maxLength < rules.minLength) return 'POLICY_UNAVAILABLE';
  // Nunca recortar, normalizar ni modificar la contraseña introducida.
  if (password.length < rules.minLength || password.length > rules.maxLength) return 'PASSWORD_LENGTH';
  return null;
}
export function securityMessage(code) {
  const messages={EMPTY_PASSWORD:'Introduce una contraseña nueva.',PASSWORD_MISMATCH:'Las contraseñas no coinciden.',POLICY_UNAVAILABLE:'La política de contraseña no está disponible. Inténtalo más tarde.',PASSWORD_LENGTH:'La contraseña no cumple la longitud permitida por el servidor.'};
  return Object.hasOwn(messages,code) ? messages[code] : 'No se ha podido completar la solicitud.';
}
