import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, ShieldCheck, LogIn, UserPlus, Smartphone, ScanFace, RotateCcw } from 'lucide-react';
import { authenticateAppUser, registerAppUser, loadAppUsersMap, restoreDefaultAdminAccess } from '../utils/appUsers';

interface LoginScreenProps {
  onLoginSuccess: (username: string) => void;
  onGoToEmployeePortal?: () => void;
  onGoToFaceKiosk?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onGoToEmployeePortal,
  onGoToFaceKiosk
}) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState('');

  // Password validation: minimum 4 characters (letters, numbers, symbols)
  const validatePassword = (pass: string): boolean => {
    return pass.length >= 4;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim()) {
      setError('Por favor, ingrese un nombre de usuario.');
      return;
    }

    if (!validatePassword(password)) {
      setError('La contraseña debe tener al menos 4 caracteres (puede incluir mayúsculas, minúsculas, números o símbolos).');
      return;
    }

    if (isRegistering) {
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }

      try {
        const created = registerAppUser(username, password);
        onLoginSuccess(created.username);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo registrar el usuario.');
      }
    } else {
      const authenticated = authenticateAppUser(username, password);
      if (authenticated) {
        onLoginSuccess(authenticated.username);
      } else {
        setError('Usuario o contraseña incorrectos. Verifique sus datos o cree una cuenta nueva.');
      }
    }
  };

  const hasDefaultAdmin = (() => {
    const map = loadAppUsersMap();
    return Boolean(map['admin'] && map['admin'].password === 'admin');
  })();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-300">
        <div className="bg-blue-600 p-6 sm:p-8 text-white text-center relative">
          <div className="w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-inner">
            <ShieldCheck className="w-9 h-9 text-white" />
          </div>
          <h1 className="text-2xl font-black tracking-tight">
            Gestion de Empleados
          </h1>
          <p className="text-blue-100 text-xs sm:text-sm mt-1">
            Gestión de Horas y Liquidaciones - Paraguay (₲)
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
          <div className="text-center mb-2">
            <h2 className="text-lg font-bold text-slate-800">
              {isRegistering ? 'Crear Cuenta de Usuario' : 'Iniciar Sesión'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {isRegistering
                ? 'Elige un usuario y una contraseña segura (mínimo 4 caracteres).'
                : 'Ingresa con tu usuario y contraseña para continuar.'}
            </p>
          </div>

          {error && (
            <div className="p-3 bg-slate-100 border border-slate-300 rounded-xl text-xs text-slate-800 font-semibold text-center">
              {error}
            </div>
          )}

          {recoveryNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold text-center">
              {recoveryNotice}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Usuario
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ej: admin"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Contraseña (mínimo 4 caracteres)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Puede contener letras mayúsculas, minúsculas, números y símbolos.
              </p>
            </div>

            {isRegistering && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Confirmar Contraseña
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                    required
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isRegistering ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Registrar y Entrar</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>Ingresar al Sistema</span>
              </>
            )}
          </button>

          <div className="pt-4 border-t border-slate-300 space-y-3">
            <button
              type="button"
              onClick={onGoToEmployeePortal}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-blue-400 hover:text-blue-300 font-bold text-xs rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Smartphone className="w-4 h-4 text-blue-400" />
              <span>📱 ¿Eres Empleado? Marcar Horario con Clave de Licencia</span>
            </button>

            {onGoToFaceKiosk && (
              <button
                type="button"
                onClick={onGoToFaceKiosk}
                className="w-full py-3 bg-emerald-950 hover:bg-emerald-900 text-emerald-300 hover:text-emerald-200 font-bold text-xs rounded-xl border border-emerald-800 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <ScanFace className="w-4 h-4 text-emerald-400" />
                <span>Abrir Kiosco Facial Fijo (Celular de Empresa)</span>
              </button>
            )}

            <div className="flex flex-col items-center gap-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsRegistering(!isRegistering);
                  setError('');
                  setRecoveryNotice('');
                  setShowRecovery(false);
                }}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
              >
                {isRegistering
                  ? '¿Ya tienes una cuenta? Iniciar Sesión'
                  : '¿No tienes cuenta? Registrar usuario nuevo'}
              </button>

              {!isRegistering && (
                <button
                  type="button"
                  onClick={() => {
                    setShowRecovery(!showRecovery);
                    setError('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                >
                  ¿Olvidaste tu usuario o contraseña?
                </button>
              )}
            </div>
          </div>

          {!isRegistering && showRecovery && (
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-300 space-y-2.5 text-center">
              <p className="text-xs text-slate-700 font-semibold">
                Restablecer el acceso al usuario <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-300">admin</code> / clave <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-300">admin</code> (no borra empleados, horas ni recibos).
              </p>
              <button
                type="button"
                onClick={() => {
                  restoreDefaultAdminAccess();
                  setUsername('admin');
                  setPassword('admin');
                  setError('');
                  setShowRecovery(false);
                  setRecoveryNotice('Acceso restablecido: Usuario "admin" y Contraseña "admin". Presiona Ingresar al Sistema.');
                }}
                className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer acceso (admin / admin)</span>
              </button>
            </div>
          )}

          {!isRegistering && hasDefaultAdmin && !showRecovery && (
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-300 text-[11px] text-slate-500 text-center">
              <span className="font-semibold text-slate-700">Acceso Administrador:</span> Usuario: <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-300">admin</code> | Clave: <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-300">admin</code>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
