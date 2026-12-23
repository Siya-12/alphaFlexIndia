"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

type Step = "email" | "otp" | "details";

const GMAIL_REGEX = /^[^\s@]+@(gmail|googlemail)\.com$/i;

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const callbackUrl = searchParams.get("callbackUrl") || "/checkout";

  const [step, setStep] = useState<Step>("email");
  const [needsProfile, setNeedsProfile] = useState(true);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [otp, setOtp] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [info, setInfo] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [resendSeconds]);

  async function sendOtp() {
    const cleanEmail = email.trim().toLowerCase();

    if (!GMAIL_REGEX.test(cleanEmail)) {
      throw new Error("Please enter a valid Gmail address (@gmail.com).");
    }

    setEmail(cleanEmail);

    const response = await fetch("/api/auth/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail }),
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 429 && result.retryAfterSeconds) {
      setResendSeconds(Number(result.retryAfterSeconds));
      throw new Error(result.message || "Please wait before requesting a new OTP.");
    }

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Failed to send OTP.");
    }

    if (result.status === "PASSWORD_REQUIRED") {
      throw new Error(
        "An account with this Gmail already exists. Please log in instead."
      );
    }

    setNeedsProfile(Boolean(result.needsProfile));
    setResendSeconds(Number(result.resendAfterSeconds) || 60);
    setInfo(result.message || "A 6-digit OTP has been sent to your Gmail.");
    setStep("otp");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    try {
      setLoading(true);
      setError("");

      if (step === "email") {
        await sendOtp();
        return;
      }

      if (step === "otp") {
        const cleanOtp = otp.trim();
        if (!/^\d{6}$/.test(cleanOtp)) {
          throw new Error("Please enter a valid 6-digit OTP.");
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
          throw new Error(result.message || "Invalid OTP.");
        }

        setVerificationToken(result.verificationToken);
        setNeedsProfile(Boolean(result.needsProfile));
        setInfo(
          result.needsProfile
            ? "Gmail verified. Complete your details and create a password."
            : "Gmail verified. Create a password for your existing account."
        );
        setStep("details");
        return;
      }

      if (
        password.length < 8 ||
        !/[A-Za-z]/.test(password) ||
        !/[0-9]/.test(password)
      ) {
        throw new Error(
          "Password must be at least 8 characters and include both letters and numbers."
        );
      }

      if (password !== confirmPassword) {
        throw new Error("Passwords do not match.");
      }

      // New users use /api/auth/register; existing Google users use /api/auth/set-password
      const endpoint = needsProfile
        ? "/api/auth/register"
        : "/api/auth/set-password";

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          verificationToken,
          password,
          ...(needsProfile ? { firstName, lastName, phone } : {}),
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Registration failed");
      }

      const loginResult = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (!loginResult || loginResult.error) {
        throw new Error("Account ready, but login failed. Please log in.");
      }

      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resendSeconds > 0 || loading) {
      return;
    }

    try {
      setLoading(true);
      setError("");
      await sendOtp();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend OTP.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Create Account</h1>

      {step === "email" && (
        <input
          type="email"
          placeholder="Gmail address (you@gmail.com)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border p-3 mb-3"
          required
        />
      )}

      {step === "otp" && (
        <>
          <p className="text-sm text-gray-600 mb-3">{email}</p>

          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="6-digit OTP"
            value={otp}
            onChange={(e) =>
              setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
            }
            className="w-full border p-3 mb-3"
            required
          />

          <button
            type="button"
            onClick={handleResend}
            disabled={resendSeconds > 0 || loading}
            className="text-sm underline mb-3 disabled:opacity-50"
          >
            {resendSeconds > 0
              ? `Resend OTP in ${resendSeconds}s`
              : "Resend OTP"}
          </button>
        </>
      )}

      {step === "details" && (
        <>
          <p className="text-sm text-gray-600 mb-3">{email}</p>

          {needsProfile && (
            <>
              <input
                placeholder="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full border p-3 mb-3"
                required
                minLength={2}
              />

              <input
                placeholder="Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full border p-3 mb-3"
              />

              <input
                type="tel"
                placeholder="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full border p-3 mb-3"
              />
            </>
          )}

          <input
            type="password"
            placeholder="Password (min 8 chars, letters & numbers)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border p-3 mb-3"
            required
            minLength={8}
          />

          <input
            type="password"
            placeholder="Confirm Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full border p-3 mb-3"
            required
          />
        </>
      )}

      {info && !error && <p className="text-gray-700 text-sm mb-3">{info}</p>}

      {error && <p className="text-red-600 mb-3">{error}</p>}

      <button
        disabled={loading}
        className="w-full bg-black text-white p-3 rounded disabled:opacity-50"
      >
        {loading
          ? "Please wait..."
          : step === "email"
            ? "Send OTP"
            : step === "otp"
              ? "Verify OTP"
              : needsProfile
                ? "Create Account"
                : "Save Password"}
      </button>

      <p className="text-sm text-gray-600 mt-4">
        Already have an account?{" "}
        <Link href="/login" className="underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
