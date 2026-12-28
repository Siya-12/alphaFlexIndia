"use client";

import {
  FormEvent,
  InputHTMLAttributes,
  MouseEvent,
  ReactNode,
  Suspense,
  useEffect,
  useState,
} from "react";
import { getSession, signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  User,
  type LucideIcon,
} from "lucide-react";

type Step = "email" | "password" | "otp" | "set-password";
type OtpPurpose = "SIGNUP" | "SET_PASSWORD" | null;

const inputClass =
  "w-full rounded-xl border border-[#0E1B4D]/10 bg-white py-4 pl-11 pr-4 text-[15px] text-[#0E1B4D] placeholder:text-[#97A0AC] outline-none transition duration-300 hover:border-[#0E1B4D]/25 focus:border-[#3D3FA1] focus:ring-4 focus:ring-[#3D3FA1]/10";

const GMAIL_REGEX = /^[^\s@]+@(gmail|googlemail)\.com$/i;

function isPasswordStrong(value: string) {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /[0-9]/.test(value);
}

/* =====================================================
   ANIMATION VARIANTS
===================================================== */

const stack: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } },
};

const rise: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

/* =====================================================
   SMALL REUSABLE FIELD
===================================================== */

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  icon: LucideIcon;
  optional?: boolean;
  trailing?: ReactNode;
};

function Field({
  id,
  label,
  icon: Icon,
  optional,
  trailing,
  ...props
}: FieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-[13px] font-medium text-[#0E1B4D]/75"
      >
        {label}
        {optional && <span className="ml-1 text-[#97A0AC]">(optional)</span>}
      </label>

      <div className="group relative">
        <Icon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#97A0AC] transition-colors duration-300 group-focus-within:text-[#3D3FA1]" />
        <input
          id={id}
          {...props}
          className={`${inputClass} ${trailing ? "pr-12" : ""}`}
        />
        {trailing && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {trailing}
          </div>
        )}
      </div>
    </div>
  );
}

/* =====================================================
   LOGIN FORM
===================================================== */

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallbackUrl = searchParams.get("callbackUrl");
  const callbackUrl = rawCallbackUrl || "/";
  const { data: session, status: sessionStatus } = useSession();
  const reduce = useReducedMotion();

  useEffect(() => {
    if (sessionStatus !== "authenticated") return;
    if (rawCallbackUrl && rawCallbackUrl !== "/") {
      router.replace(rawCallbackUrl);
      return;
    }
    router.replace(session?.user?.role === "ADMIN" ? "/admin" : "/");
  }, [sessionStatus, session?.user?.role, rawCallbackUrl, router]);

  const [step, setStep] = useState<Step>("email");
  const [otpPurpose, setOtpPurpose] = useState<OtpPurpose>(null);
  const [needsProfile, setNeedsProfile] = useState(false);

  // shared
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // OTP
  const [otp, setOtp] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [resending, setResending] = useState(false);
  const [infoMessage, setInfoMessage] = useState("");

  // first-time profile
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Countdown timer for OTP resend
  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [resendSeconds]);

  // Cursor-following light on the card border
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const borderGlow = useMotionTemplate`radial-gradient(260px circle at ${mouseX}px ${mouseY}px, rgba(61,63,161,0.9), transparent 70%)`;
  const innerGlow = useMotionTemplate`radial-gradient(440px circle at ${mouseX}px ${mouseY}px, rgba(61,63,161,0.06), transparent 65%)`;

  function handleCardMouseMove(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set(event.clientX - rect.left);
    mouseY.set(event.clientY - rect.top);
  }

  function resetToEmail() {
    setStep("email");
    setOtpPurpose(null);
    setNeedsProfile(false);
    setOtp("");
    setPassword("");
    setConfirmPassword("");
    setVerificationToken("");
    setInfoMessage("");
    setError("");
  }

  // ---------------------------------------------
  // Sync guest cart after login / signup
  // ---------------------------------------------
  async function syncGuestCart() {
    const storedCart = localStorage.getItem("guestCart");

    if (!storedCart) {
      return true;
    }

    try {
      const guestItems = JSON.parse(storedCart);

      if (!Array.isArray(guestItems) || guestItems.length === 0) {
        return true;
      }

      const response = await fetch("/api/cart/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: guestItems.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        console.error("Cart sync failed:", result);
        return false;
      }

      // Only clear guest cart AFTER successful sync
      localStorage.removeItem("guestCart");

      return true;
    } catch (err) {
      console.error("Cart sync error:", err);
      return false;
    }
  }

  // ---------------------------------------------
  // Runs after a successful sign in (login or signup)
  // ---------------------------------------------
  async function finishAuth() {
    const cartSynced = await syncGuestCart();

    if (!cartSynced) {
      setLoading(false);
      setError(
        "Signed in, but we could not sync your cart. Please try again."
      );
      return;
    }

    const currentSession = await getSession();
    const targetUrl =
      (!rawCallbackUrl || rawCallbackUrl === "/") &&
      currentSession?.user?.role === "ADMIN"
        ? "/admin"
        : callbackUrl;

    setLoading(false);
    window.location.assign(targetUrl);
  }

  // ---------------------------------------------
  // STEP 1: Check Gmail -> password login OR send OTP
  // ---------------------------------------------
  async function handleEmailContinue() {
    const cleanEmail = email.trim().toLowerCase();

    if (!GMAIL_REGEX.test(cleanEmail)) {
      setLoading(false);
      setError("Please enter a valid Gmail address (@gmail.com).");
      return;
    }

    setEmail(cleanEmail);

    const response = await fetch("/api/auth/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail }),
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 429 && result.code === "COOLDOWN") {
      // Allow entering an already-sent OTP while respecting cooldown
      setResendSeconds(Number(result.retryAfterSeconds) || 60);
      setInfoMessage(result.message || "Please wait before requesting a new OTP.");
      setStep("otp");
      setLoading(false);
      return;
    }

    if (!response.ok || !result.success) {
      setLoading(false);
      setError(result.message || "Could not proceed. Please try again.");
      return;
    }

    if (result.status === "PASSWORD_REQUIRED") {
      setStep("password");
      setInfoMessage("");
      setLoading(false);
      return;
    }

    setOtpPurpose(result.purpose || "SIGNUP");
    setNeedsProfile(Boolean(result.needsProfile));
    setResendSeconds(Number(result.resendAfterSeconds) || 60);
    setInfoMessage(
      result.message || "We sent a 6-digit OTP to your Gmail address."
    );
    setOtp("");
    setStep("otp");
    setLoading(false);
  }

  // ---------------------------------------------
  // Resend OTP
  // ---------------------------------------------
  async function handleResendOtp() {
    if (resendSeconds > 0 || resending) {
      return;
    }

    setError("");
    setResending(true);

    try {
      const response = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          resend: true,
          ...(otpPurpose === "SET_PASSWORD" ? { mode: "reset" } : {}),
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 429 && result.retryAfterSeconds) {
        setResendSeconds(Number(result.retryAfterSeconds));
        setError(result.message || "Please wait before requesting a new OTP.");
        return;
      }

      if (!response.ok || !result.success) {
        setError(result.message || "Failed to resend OTP.");
        return;
      }

      setResendSeconds(Number(result.resendAfterSeconds) || 60);
      setOtp("");
      setInfoMessage("A new 6-digit OTP has been sent to your Gmail.");
    } catch (err) {
      console.error("Resend OTP error:", err);
      setError("Failed to resend OTP. Please try again.");
    } finally {
      setResending(false);
    }
  }

  // ---------------------------------------------
  // STEP 2A: Password login (existing password users)
  // ---------------------------------------------
  async function handlePasswordLogin() {
    const result = await signIn("credentials", {
      email: email.trim().toLowerCase(),
      password,
      redirect: false,
      callbackUrl,
    });

    if (!result || result.error) {
      setLoading(false);
      setError("Invalid email or password.");
      return;
    }

    await finishAuth();
  }

  // ---------------------------------------------
  // STEP 2B: Verify OTP
  // ---------------------------------------------
  async function handleVerifyOtp() {
    const cleanOtp = otp.trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      setLoading(false);
      setError("Please enter the 6-digit OTP sent to your Gmail.");
      return;
    }

    const response = await fetch("/api/auth/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        otp: cleanOtp,
      }),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success) {
      setLoading(false);
      setError(result.message || "Invalid OTP.");
      return;
    }

    setVerificationToken(result.verificationToken);
    setOtpPurpose(result.purpose || otpPurpose);
    setNeedsProfile(Boolean(result.needsProfile));
    setPassword("");
    setConfirmPassword("");
    setInfoMessage(
      result.needsProfile
        ? "Gmail verified. Complete your details and create a password."
        : "Gmail verified. Create a password for your existing account."
    );
    setStep("set-password");
    setLoading(false);
  }

  // ---------------------------------------------
  // STEP 3: Create password -> auto login
  // ---------------------------------------------
  async function handleSetPassword() {
    if (!isPasswordStrong(password)) {
      setLoading(false);
      setError(
        "Password must be at least 8 characters and include both letters and numbers."
      );
      return;
    }

    if (password !== confirmPassword) {
      setLoading(false);
      setError("Passwords do not match.");
      return;
    }

    const response = await fetch("/api/auth/set-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        verificationToken,
        password,
        ...(needsProfile
          ? {
              firstName,
              lastName,
              phone,
            }
          : {}),
      }),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success) {
      setLoading(false);
      setError(result.message || "Could not save your password.");
      return;
    }

    const loginResult = await signIn("credentials", {
      email: email.trim().toLowerCase(),
      password,
      redirect: false,
      callbackUrl,
    });

    if (!loginResult || loginResult.error) {
      setLoading(false);
      setStep("password");
      setError("Password saved. Please log in to continue.");
      return;
    }

    await finishAuth();
  }

  // ---------------------------------------------
  // Forgot password -> send Gmail OTP to reset
  // ---------------------------------------------
  async function handleForgotPassword() {
    if (loading) return;

    const cleanEmail = email.trim().toLowerCase();
    setError("");
    setInfoMessage("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, mode: "reset" }),
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 429 && result.code === "COOLDOWN") {
        setOtpPurpose("SET_PASSWORD");
        setNeedsProfile(false);
        setResendSeconds(Number(result.retryAfterSeconds) || 60);
        setInfoMessage(
          result.message || "Please wait before requesting a new OTP."
        );
        setOtp("");
        setStep("otp");
        return;
      }

      if (!response.ok || !result.success) {
        setError(result.message || "Failed to send reset OTP.");
        return;
      }

      setOtpPurpose("SET_PASSWORD");
      setNeedsProfile(false);
      setResendSeconds(Number(result.resendAfterSeconds) || 60);
      setInfoMessage(
        "We sent a 6-digit OTP to your Gmail to reset your password."
      );
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      setStep("otp");
    } catch {
      setError("Failed to send reset OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      if (step === "email") {
        await handleEmailContinue();
      } else if (step === "password") {
        await handlePasswordLogin();
      } else if (step === "otp") {
        await handleVerifyOtp();
      } else {
        await handleSetPassword();
      }
    } catch (err) {
      console.error("Auth error:", err);
      setLoading(false);
      setError("Something went wrong. Please try again.");
    }
  }

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      aria-label={showPassword ? "Hide password" : "Show password"}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#97A0AC] transition hover:bg-[#0E1B4D]/5 hover:text-[#0E1B4D]"
    >
      {showPassword ? (
        <EyeOff className="h-[18px] w-[18px]" />
      ) : (
        <Eye className="h-[18px] w-[18px]" />
      )}
    </button>
  );

  const headingContent = () => {
    if (step === "password") {
      return {
        title: (
          <>
            Welcome{" "}
            <span className="font-serif italic text-[#3D3FA1]">back</span>
          </>
        ),
        subtitle: "Enter your password to continue to Alpha Flex India.",
      };
    }

    if (step === "otp") {
      return {
        title: (
          <>
            Verify your{" "}
            <span className="font-serif italic text-[#3D3FA1]">Gmail</span>
          </>
        ),
        subtitle:
          otpPurpose === "SET_PASSWORD"
            ? "Enter the 6-digit OTP to set a password for your existing account."
            : "Enter the 6-digit code we sent to your Gmail address.",
      };
    }

    if (step === "set-password") {
      return {
        title: (
          <>
            Create your{" "}
            <span className="font-serif italic text-[#3D3FA1]">password</span>
          </>
        ),
        subtitle: needsProfile
          ? "Finish setting up your Alpha Flex India account."
          : "Secure your existing Alpha Flex India account with a password.",
      };
    }

    return {
      title: (
        <>
          Welcome{" "}
          <span className="font-serif italic text-[#3D3FA1]">back</span>
        </>
      ),
      subtitle: "Enter your Gmail address to log in or get started.",
    };
  };

  const buttonLabel = () => {
    if (loading) {
      if (step === "email") return "Checking...";
      if (step === "otp") return "Verifying...";
      if (step === "set-password") return "Saving...";
      return "Logging in...";
    }

    if (step === "otp") return "Verify OTP";
    if (step === "set-password") {
      return needsProfile ? "Create account" : "Save password & continue";
    }
    if (step === "password") return "Log in";
    return "Continue";
  };

  const heading = headingContent();

  return (
    <main className="relative flex min-h-[calc(100vh-88px)] items-center justify-center overflow-hidden bg-[#F7F8FA] px-4 py-14">
      {/* ================= BACKGROUND ================= */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {/* Fine architectural grid, fading out towards the edges */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(14,27,77,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(14,27,77,0.05) 1px, transparent 1px)",
            backgroundSize: "72px 72px",
            maskImage:
              "radial-gradient(ellipse at center, black 0%, transparent 70%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at center, black 0%, transparent 70%)",
          }}
        />

        {/* One soft, slowly breathing glow behind the card */}
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            className="h-[620px] w-[620px] rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(61,63,161,0.14) 0%, transparent 65%)",
            }}
            animate={
              reduce ? undefined : { scale: [1, 1.14, 1], opacity: [0.8, 1, 0.8] }
            }
            transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>

        {/* Two hairline rings that slowly pulse outwards */}
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            className="absolute h-[760px] w-[760px] rounded-full border border-[#0E1B4D]/[0.06]"
            animate={
              reduce ? undefined : { scale: [1, 1.05, 1], opacity: [0.6, 1, 0.6] }
            }
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="absolute h-[1040px] w-[1040px] rounded-full border border-[#0E1B4D]/[0.04]"
            animate={
              reduce ? undefined : { scale: [1, 1.04, 1], opacity: [0.5, 1, 0.5] }
            }
            transition={{
              duration: 14,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 1.5,
            }}
          />
        </div>
      </div>

      {/* ================= CONTENT ================= */}
      <div className="relative z-10 flex w-full max-w-[540px] flex-col items-center">
        {/* Card wrapper: 1px hairline border with a cursor-following light */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 28, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          onMouseMove={handleCardMouseMove}
          className="group relative w-full rounded-[28px] bg-[#0E1B4D]/[0.09] p-px shadow-[0_40px_100px_-40px_rgba(14,27,77,0.28)] transition-shadow duration-500 hover:shadow-[0_50px_110px_-40px_rgba(61,63,161,0.38)]"
        >
          {/* Border light (only the 1px edge shows) */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[28px] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            style={{ background: borderGlow }}
          />

          {/* Card surface */}
          <div className="relative overflow-hidden rounded-[27px] bg-white px-7 py-10 sm:px-12 sm:py-12">
            {/* Faint inner light that follows the cursor */}
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              style={{ background: innerGlow }}
            />

            <motion.div
              variants={stack}
              initial={reduce ? false : "hidden"}
              animate="show"
              className="relative"
            >
              {/* Heading */}
              <motion.div variants={rise}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22 }}
                  >
                    <h1 className="text-4xl font-bold tracking-tight text-[#0E1B4D]">
                      {heading.title}
                    </h1>
                    <p className="mt-3 text-[15px] text-[#97A0AC]">
                      {heading.subtitle}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* Selected email chip for steps after email */}
              {step !== "email" && (
                <motion.div
                  variants={rise}
                  className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-[#0E1B4D]/10 bg-[#F7F8FA] px-4 py-3"
                >
                  <span className="truncate text-sm font-medium text-[#0E1B4D]">
                    {email}
                  </span>
                  <button
                    type="button"
                    onClick={resetToEmail}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#3D3FA1] hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Change
                  </button>
                </motion.div>
              )}

              {/* Form */}
              <motion.form
                variants={rise}
                onSubmit={handleSubmit}
                className="mt-8 flex flex-col"
              >
                {/* STEP 1: Email */}
                {step === "email" && (
                  <Field
                    id="email"
                    label="Gmail address"
                    icon={Mail}
                    type="email"
                    placeholder="you@gmail.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                )}

                {/* STEP 2A: Password login */}
                {step === "password" && (
                  <div className="space-y-2.5">
                    <Field
                      id="password"
                      label="Password"
                      icon={Lock}
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      trailing={passwordToggle}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={loading}
                        className="text-xs font-semibold text-[#3D3FA1] hover:underline disabled:opacity-60"
                      >
                        Forgot password?
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2B: OTP verification */}
                {step === "otp" && (
                  <div className="space-y-4">
                    <Field
                      id="otp"
                      label="6-digit OTP"
                      icon={KeyRound}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      placeholder="Enter 6-digit code"
                      autoComplete="one-time-code"
                      value={otp}
                      onChange={(e) =>
                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      required
                    />

                    <div className="flex items-center justify-between text-xs text-[#97A0AC]">
                      <span>Code expires in 10 minutes.</span>
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={resendSeconds > 0 || resending}
                        className="inline-flex items-center gap-1 font-semibold text-[#3D3FA1] hover:underline disabled:cursor-not-allowed disabled:text-[#97A0AC] disabled:no-underline"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`}
                        />
                        {resendSeconds > 0
                          ? `Resend in ${resendSeconds}s`
                          : resending
                            ? "Sending..."
                            : "Resend OTP"}
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: Create password (+ profile for brand-new users) */}
                {step === "set-password" && (
                  <div className="space-y-5">
                    {needsProfile && (
                      <>
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                          <Field
                            id="firstName"
                            label="First name"
                            icon={User}
                            type="text"
                            placeholder="First name"
                            autoComplete="given-name"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            required
                            minLength={2}
                          />
                          <Field
                            id="lastName"
                            label="Last name"
                            icon={User}
                            optional
                            type="text"
                            placeholder="Last name"
                            autoComplete="family-name"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                          />
                        </div>

                        <Field
                          id="phone"
                          label="Phone number"
                          icon={Phone}
                          optional
                          type="tel"
                          placeholder="Enter your phone number"
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                        />
                      </>
                    )}

                    <div>
                      <Field
                        id="newPassword"
                        label="Create password"
                        icon={Lock}
                        type={showPassword ? "text" : "password"}
                        placeholder="At least 8 characters (letters & numbers)"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={8}
                        trailing={passwordToggle}
                      />
                      <p className="mt-2 text-xs text-[#97A0AC]">
                        Must be at least 8 characters and include both letters
                        and numbers.
                      </p>
                    </div>

                    <Field
                      id="confirmPassword"
                      label="Confirm password"
                      icon={Lock}
                      type={showPassword ? "text" : "password"}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                )}

                {/* Info message */}
                <AnimatePresence>
                  {infoMessage && !error && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, y: -6, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-5 rounded-xl border border-[#3D3FA1]/15 bg-[#3D3FA1]/5 px-4 py-3 text-sm text-[#0E1B4D]">
                        {infoMessage}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Error */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, y: -6, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                        {error}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Submit */}
                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={reduce || loading ? undefined : { y: -2 }}
                  whileTap={reduce || loading ? undefined : { scale: 0.985 }}
                  className="group/btn relative mt-7 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#0E1B4D] px-5 py-4 text-base font-semibold text-white shadow-lg shadow-[#0E1B4D]/20 transition-colors duration-300 hover:bg-[#3D3FA1] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {/* Light sweep on hover */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/4 -skew-x-12 bg-white/20 opacity-0 transition-all duration-700 ease-out group-hover/btn:translate-x-[520%] group-hover/btn:opacity-100"
                  />
                  {loading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      {buttonLabel()}
                    </>
                  ) : (
                    <>
                      {buttonLabel()}
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover/btn:translate-x-1" />
                    </>
                  )}
                </motion.button>
              </motion.form>

              {/* Google login temporarily disabled (commented out, not deleted) */}
              {/*
              <motion.div
                variants={rise}
                className="my-7 flex items-center gap-4"
              >
                <div className="h-px flex-1 bg-[#0E1B4D]/10" />
                <span className="text-xs text-[#97A0AC]">or</span>
                <div className="h-px flex-1 bg-[#0E1B4D]/10" />
              </motion.div>

              <motion.div variants={rise}>
                <motion.button
                  type="button"
                  onClick={() => signIn("google", { callbackUrl })}
                  whileHover={reduce ? undefined : { y: -2 }}
                  whileTap={reduce ? undefined : { scale: 0.985 }}
                  className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#0E1B4D]/10 bg-white px-5 py-4 text-[15px] font-semibold text-[#0E1B4D] transition-colors duration-300 hover:border-[#3D3FA1]/40 hover:bg-[#F7F8FA]"
                >
                  <svg
                    viewBox="0 0 48 48"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path
                      fill="#FFC107"
                      d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
                    />
                    <path
                      fill="#FF3D00"
                      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
                    />
                    <path
                      fill="#4CAF50"
                      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
                    />
                    <path
                      fill="#1976D2"
                      d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
                    />
                  </svg>
                  Continue with Google
                </motion.button>
              </motion.div>
              */}

              {/* Terms */}
              <motion.p
                variants={rise}
                className="mt-7 text-xs leading-5 text-[#97A0AC]"
              >
                By continuing, you agree to our{" "}
                <a href="#" className="text-[#3D3FA1] hover:underline">
                  privacy policy
                </a>{" "}
                and{" "}
                <a href="#" className="text-[#3D3FA1] hover:underline">
                  terms of use
                </a>
                .
              </motion.p>
            </motion.div>
          </div>
        </motion.div>

        {/* Help link */}
        <motion.p
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9, duration: 0.6 }}
          className="mt-7 text-sm text-[#97A0AC]"
        >
          Need help?{" "}
          <a
            href="/contact"
            className="group inline-flex items-center gap-1 font-semibold text-[#3D3FA1] hover:underline"
          >
            Contact us
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
          </a>
        </motion.p>
      </div>
    </main>
  );
}

// useSearchParams() must be inside a Suspense boundary or
// `next build` will fail on this page.
export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
