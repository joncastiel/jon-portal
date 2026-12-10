/**
 * localStorage — preferências e sessão admin (apenas neste navegador).
 */

const KEYS = {
  sortLibrary: "jon_portal_sort_library",
  adminSession: "jon_portal_admin_session",
};

/**
 * Senha exibida no login admin: "jon."
 * AVISO DE SEGURANÇA: isto roda inteiramente no navegador do visitante.
 * Qualquer pessoa pode ler o JavaScript e contornar o login. Trate como
 * conveniência para o dono do computador, não como autenticação real.
 */
export const ADMIN_PASSWORD_PLAIN = "jon.";

export function isAdminLoggedIn() {
  return sessionStorage.getItem(KEYS.adminSession) === "1";
}

export function setAdminLoggedIn(value) {
  if (value) sessionStorage.setItem(KEYS.adminSession, "1");
  else sessionStorage.removeItem(KEYS.adminSession);
}

export function checkAdminPassword(input) {
  return input === ADMIN_PASSWORD_PLAIN;
}

export function getLibrarySort() {
  return localStorage.getItem(KEYS.sortLibrary) || "recent";
}

export function setLibrarySort(sort) {
  localStorage.setItem(KEYS.sortLibrary, sort);
}

export function hasSeenLimitationsNotice() {
  return localStorage.getItem("jon_portal_limitations_ok") === "1";
}

export function setSeenLimitationsNotice() {
  localStorage.setItem("jon_portal_limitations_ok", "1");
}