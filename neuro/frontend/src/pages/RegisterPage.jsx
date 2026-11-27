import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { sendRegistrationOtp } from "../api/auth";
import { loginUser } from "../api/auth";
import { registerUser } from "../api/auth";
import { tokenStore } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";

const SPECIALIZATIONS = [
  "Neurologist",
  "Neurosurgeon",
  "Psychiatrist",
  "Pediatric Neurologist",
  "Radiologist",
  "Neuroradiologist",
  "Child Psychiatrist",
  "Clinical Psychologist",
  "Developmental Pediatrician",
  "Research Scientist",
  "Other",
];

function EyeIcon({ open }) {
  return open ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function FieldGroup({ label, children, hint }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-300 mb-1.5">{label}</label>
      {children}
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function Input({ className = "", ...props }) {
  return (
    <input
      className={`w-full rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition ${className}`}
      {...props}
    />
  );
}

function Select({ options, className = "", ...props }) {
  return (
    <select
      className={`w-full rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-3 text-sm text-white outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition ${className}`}
      {...props}
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  );
}

export default function RegisterPage() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();

  // Form state
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    phone: "",
    medical_registration_number: "",
    hospital_name: "",
    hospital_address: "",
    city: "",
    state: "",
    country: "",
    specialization: "Neurologist",
    years_of_experience: "",
  });

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [smtpUnavailable, setSmtpUnavailable] = useState(false);

  // Form state
  const [step, setStep] = useState(1); // 1 = details, 2 = otp
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);

  const setField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.email) return setError("Please enter your email address first.");
    setOtpLoading(true);
    try {
      await sendRegistrationOtp(form.email);
      setOtpSent(true);
      setStep(2);
    } catch (err) {
      const detail = err.response?.data?.detail || "";
      if (detail.toLowerCase().includes("smtp") || err.response?.status === 503) {
        // SMTP not configured — allow registration without OTP
        setSmtpUnavailable(true);
        setOtpSent(false);
        setStep(2);
      } else if (detail.toLowerCase().includes("already registered")) {
        setError("This email is already registered. Please sign in.");
      } else {
        setError(detail || "Failed to send OTP. Please try again.");
      }
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpLoading(true);
    try {
      await sendRegistrationOtp(form.email);
      setOtp("");
      setError("OTP resent. Check your inbox.");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to resend OTP.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      return setError("Passwords do not match.");
    }
    if (form.password.length < 8) {
      return setError("Password must be at least 8 characters.");
    }
    if (!agreedTerms) {
      return setError("Please accept the terms and conditions.");
    }
    if (otpSent && !otp) {
      return setError("Please enter the OTP sent to your email.");
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        years_of_experience: parseInt(form.years_of_experience, 10) || 0,
      };

      await registerUser({ ...payload, otp: otp || undefined });

      // Log in automatically
      const tokens = await loginUser({ email: form.email, password: form.password });
      tokenStore.set(tokens.access_token, tokens.refresh_token);
      await refreshUser();
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const stepOneFields = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldGroup label="Full Name *">
          <Input required value={form.name} onChange={setField("name")} placeholder="Dr. Jane Smith" />
        </FieldGroup>
        <FieldGroup label="Email Address *">
          <Input type="email" required value={form.email} onChange={setField("email")} placeholder="jane@hospital.com" />
        </FieldGroup>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldGroup label="Password *" hint="At least 8 characters">
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              required
              value={form.password}
              onChange={setField("password")}
              placeholder="••••••••"
              className="pr-11"
            />
            <button type="button" onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition">
              <EyeIcon open={showPassword} />
            </button>
          </div>
        </FieldGroup>
        <FieldGroup label="Confirm Password *">
          <div className="relative">
            <Input
              type={showConfirm ? "text" : "password"}
              required
              value={form.confirmPassword}
              onChange={setField("confirmPassword")}
              placeholder="••••••••"
              className="pr-11"
            />
            <button type="button" onClick={() => setShowConfirm((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition">
              <EyeIcon open={showConfirm} />
            </button>
          </div>
        </FieldGroup>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldGroup label="Phone Number">
          <Input type="tel" value={form.phone} onChange={setField("phone")} placeholder="+1 234 567 8900" />
        </FieldGroup>
        <FieldGroup label="Medical Registration Number *" hint="Your official medical license number">
          <Input required value={form.medical_registration_number} onChange={setField("medical_registration_number")} placeholder="MED-12345" />
        </FieldGroup>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldGroup label="Specialization *">
          <Select required options={SPECIALIZATIONS} value={form.specialization} onChange={setField("specialization")} />
        </FieldGroup>
        <FieldGroup label="Years of Experience">
          <Input type="number" min="0" max="60" value={form.years_of_experience} onChange={setField("years_of_experience")} placeholder="10" />
        </FieldGroup>
      </div>

      <FieldGroup label="Hospital / Clinic Name *">
        <Input required value={form.hospital_name} onChange={setField("hospital_name")} placeholder="City General Hospital" />
      </FieldGroup>

      <FieldGroup label="Hospital Address">
        <Input value={form.hospital_address} onChange={setField("hospital_address")} placeholder="123 Medical Center Dr." />
      </FieldGroup>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FieldGroup label="City">
          <Input value={form.city} onChange={setField("city")} placeholder="New York" />
        </FieldGroup>
        <FieldGroup label="State / Province">
          <Input value={form.state} onChange={setField("state")} placeholder="NY" />
        </FieldGroup>
        <FieldGroup label="Country">
          <Input value={form.country} onChange={setField("country")} placeholder="USA" />
        </FieldGroup>
      </div>

      <div className="flex items-start gap-3 pt-2">
        <input
          type="checkbox"
          id="terms"
          checked={agreedTerms}
          onChange={(e) => setAgreedTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-teal-500 focus:ring-teal-500"
        />
        <label htmlFor="terms" className="text-sm text-slate-400 leading-relaxed">
          I agree that NeuroVision AI is a research decision-support tool and not a validated clinical
          diagnostic device. I will use it responsibly and in accordance with applicable regulations.
        </label>
      </div>
    </div>
  );

  const stepTwoContent = (
    <div className="space-y-5">
      {smtpUnavailable ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
          <strong>Email verification is not configured.</strong>
          <br />
          Your account will be created without email verification. An administrator will still need
          to approve your registration before you can upload scans.
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-4 text-sm text-teal-300">
            <p className="font-semibold mb-1">Check your inbox</p>
            <p>An OTP has been sent to <strong>{form.email}</strong>. Enter it below to verify your email.</p>
          </div>
          <FieldGroup label="One-Time Password (OTP) *" hint={`OTP expires in 10 minutes`}>
            <Input
              required
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit OTP"
              className="text-center text-xl tracking-[0.5em] font-mono"
            />
          </FieldGroup>
          <button
            type="button"
            onClick={handleResendOtp}
            disabled={otpLoading}
            className="text-sm text-teal-400 hover:text-teal-300 transition disabled:opacity-60"
          >
            {otpLoading ? "Resending…" : "Resend OTP"}
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "linear-gradient(135deg, #0F172A 0%, #1E293B 60%, #0F2744 100%)" }}>
      <div className="w-full max-w-2xl">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 border border-teal-400/30">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 text-teal-300">
              <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z" />
              <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-white">NeuroVision AI</div>
            <div className="text-xs text-teal-300/70 tracking-widest uppercase">Doctor Registration</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-700/60 bg-slate-800/60 p-8 shadow-2xl backdrop-blur-sm">
          {/* Header */}
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-4">
              {[1, 2].map((s) => (
                <div key={s} className="flex items-center gap-2">
                  <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition
                    ${step >= s ? "bg-teal-600 border-teal-600 text-white" : "border-slate-600 text-slate-500"}`}>
                    {s}
                  </div>
                  <span className={`text-sm ${step >= s ? "text-teal-400" : "text-slate-500"}`}>
                    {s === 1 ? "Professional Details" : "Verify Email"}
                  </span>
                  {s < 2 && <div className="w-8 h-px bg-slate-600 mx-1" />}
                </div>
              ))}
            </div>
            <h2 className="text-xl font-bold text-white">
              {step === 1 ? "Create Your Doctor Account" : "Email Verification"}
            </h2>
            <p className="text-slate-400 text-sm mt-1">
              {step === 1
                ? "Register to access NeuroVision AI. All accounts require admin approval."
                : "Verify your email to complete registration."}
            </p>
          </div>

          <form onSubmit={step === 1 ? handleSendOtp : handleSubmit}>
            {step === 1 ? stepOneFields : stepTwoContent}

            {error && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            <div className="mt-6 flex gap-3">
              {step === 2 && (
                <button
                  type="button"
                  onClick={() => { setStep(1); setError(""); }}
                  className="flex-1 rounded-xl border border-slate-600 px-4 py-3 text-sm font-medium text-slate-300 hover:bg-slate-700 transition"
                >
                  ← Back
                </button>
              )}
              <button
                type="submit"
                disabled={loading || otpLoading}
                className="flex-1 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-500/20 hover:bg-teal-500 disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                {step === 1
                  ? (otpLoading ? "Sending OTP…" : "Continue →")
                  : (loading ? "Creating account…" : "Create Account")}
              </button>
            </div>
          </form>

          <div className="mt-6 pt-6 border-t border-slate-700/60">
            <p className="text-center text-sm text-slate-400">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-teal-400 hover:text-teal-300 transition">
                Sign in
              </Link>
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs text-amber-400/80 text-center leading-relaxed">
            <strong>Important:</strong> After registration, an administrator will manually review your
            credentials. You can log in and view your profile immediately, but scan uploads require admin approval.
          </p>
        </div>
      </div>
    </div>
  );
}
