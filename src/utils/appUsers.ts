export interface AppUserAccount {
  username: string;
  password: string;
}

const USERS_STORAGE_KEY = 'app_users_map';

export function loadAppUsersMap(): Record<string, AppUserAccount> {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
      return parsed as Record<string, AppUserAccount>;
    }
  } catch {
    // ignore invalid json
  }
  const initial: Record<string, AppUserAccount> = {
    admin: { username: 'Admin', password: 'admin' }
  };
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

export function saveAppUsersMap(map: Record<string, AppUserAccount>): void {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(map));
}

export function getAppUsersList(): AppUserAccount[] {
  const map = loadAppUsersMap();
  return Object.values(map);
}

export function authenticateAppUser(username: string, password: string): AppUserAccount | null {
  const map = loadAppUsersMap();
  const key = username.trim().toLowerCase();
  const found = map[key];
  if (found && found.password === password) {
    return found;
  }
  return null;
}

export function registerAppUser(username: string, password: string): AppUserAccount {
  const cleanName = username.trim();
  if (!cleanName) {
    throw new Error('Ingrese un nombre de usuario.');
  }
  if (password.length < 4) {
    throw new Error('La contraseña debe tener al menos 4 caracteres.');
  }
  const map = loadAppUsersMap();
  const key = cleanName.toLowerCase();
  if (map[key]) {
    throw new Error('Ese usuario ya existe.');
  }
  const account: AppUserAccount = { username: cleanName, password };
  map[key] = account;
  saveAppUsersMap(map);
  return account;
}

export function updateAppUser(
  originalUsername: string,
  newUsername: string,
  newPassword: string
): AppUserAccount {
  const cleanName = newUsername.trim();
  if (!cleanName) {
    throw new Error('Ingrese un nombre de usuario.');
  }
  if (newPassword.length < 4) {
    throw new Error('La contraseña debe tener al menos 4 caracteres.');
  }
  const map = loadAppUsersMap();
  const oldKey = originalUsername.trim().toLowerCase();
  const newKey = cleanName.toLowerCase();

  if (oldKey !== newKey && map[newKey]) {
    throw new Error('Ya existe otro usuario con ese nombre.');
  }

  delete map[oldKey];
  const updated: AppUserAccount = { username: cleanName, password: newPassword };
  map[newKey] = updated;
  saveAppUsersMap(map);
  return updated;
}

export function deleteAppUser(username: string): void {
  const map = loadAppUsersMap();
  const keys = Object.keys(map);
  if (keys.length <= 1) {
    throw new Error('Debe quedar al menos un usuario activo.');
  }
  const key = username.trim().toLowerCase();
  delete map[key];
  saveAppUsersMap(map);
}

export function restoreDefaultAdminAccess(): AppUserAccount {
  const map = loadAppUsersMap();
  const defaultAdmin: AppUserAccount = { username: 'Admin', password: 'admin' };
  map['admin'] = defaultAdmin;
  saveAppUsersMap(map);
  return defaultAdmin;
}

