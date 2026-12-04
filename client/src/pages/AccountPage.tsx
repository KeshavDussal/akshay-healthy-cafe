import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Container, ErrorState, Input, Skeleton } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { changePassword, fetchCustomerProfile, updateCustomerProfile } from "../lib/authApi";
import type { CustomerProfile } from "../types/auth";

export default function AccountPage() {
  const { user, refreshAuth, logout, logoutAll } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  const loadProfile = () => {
    setLoadingProfile(true);
    setProfileError(null);
    fetchCustomerProfile()
      .then((res) => {
        setProfile(res.profile);
        setFullName(res.profile.fullName);
        setPhone(res.profile.phone ?? "");
      })
      .catch((err: unknown) => {
        setProfileError(err instanceof Error ? err.message : "Failed to load account profile.");
      })
      .finally(() => setLoadingProfile(false));
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast.error("Name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateCustomerProfile({
        fullName: fullName.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      setProfile(res.profile);
      await refreshAuth();
      toast.success(res.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError("New password must be 8+ characters and include letters and numbers.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError("New password confirmation does not match.");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success(res.message);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not change password.";
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("You have been signed out.");
    navigate("/", { replace: true });
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    toast.success("Signed out from all active devices.");
    navigate("/login", { replace: true });
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-forest">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {user?.role ?? "CUSTOMER"} Account
            </span>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink">
              Welcome, {profile?.fullName ?? user?.fullName}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Manage your contact details, password, and active sign-in sessions.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={handleLogout}
            >
              Sign Out
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleLogoutAll}>
              Sign Out All Devices
            </Button>
          </div>
        </div>

        {loadingProfile ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-80 rounded-3xl" />
            <Skeleton className="h-80 rounded-3xl" />
          </div>
        ) : profileError ? (
          <div className="mt-8">
            <ErrorState message={profileError} onRetry={loadProfile} />
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            {/* Profile Details Card */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="font-display text-2xl font-semibold text-ink">Personal Information</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Used for order confirmations and kitchen delivery updates.
              </p>

              <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
                <Input
                  label="Full Name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  leftAddon={<UserIcon className="h-4 w-4" aria-hidden="true" />}
                />

                <Input
                  label="Email Address"
                  type="email"
                  value={profile?.email ?? ""}
                  disabled
                  hint="Primary account identifier (cannot be changed directly)"
                  leftAddon={<Mail className="h-4 w-4" aria-hidden="true" />}
                />

                <Input
                  label="Mobile Number"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  leftAddon={<Phone className="h-4 w-4" aria-hidden="true" />}
                />

                <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
                  <span>
                    Member since{" "}
                    {profile?.createdAt
                      ? new Date(profile.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      : "Today"}
                  </span>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={savingProfile}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    Save Changes
                  </Button>
                </div>
              </form>
            </section>

            {/* Change Password Card */}
            <section className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-terracotta" aria-hidden="true" />
                <h2 className="font-display text-2xl font-semibold text-ink">Change Password</h2>
              </div>
              <p className="mt-1 text-sm text-ink-muted">
                Updating your password keeps this session active and invalidates other signed-in
                devices.
              </p>

              {passwordError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
                >
                  {passwordError}
                </div>
              )}

              <form onSubmit={handleChangePassword} noValidate className="mt-6 space-y-4">
                <Input
                  label="Current Password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  rightAddon={
                    <button
                      type="button"
                      onClick={() => setShowPasswords((prev) => !prev)}
                      aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                      className="text-ink-muted hover:text-forest"
                    >
                      {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />

                <Input
                  label="New Password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  placeholder="At least 8 chars with letters & numbers"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />

                <Input
                  label="Confirm New Password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                />

                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="secondary" loading={changingPassword}>
                    Update Password
                  </Button>
                </div>
              </form>
            </section>
          </div>
        )}
      </Container>
    </div>
  );
}
