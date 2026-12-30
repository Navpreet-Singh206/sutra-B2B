import { zodResolver } from "@hookform/resolvers/zod";
import { forwardRef, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/AuthContext.jsx";
import LanguageToggle from "../../components/layout/LanguageToggle.jsx";
import { apiRequest } from "../../api/auth.js";

const emailLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.")
});

const phoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, "Enter a phone number with country code.")
    .max(20)
    .regex(/^[+\d\s()-]+$/, "Use numbers and a country code, such as +91.")
});

const otpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4,8}$/, "Enter the code from your text message.")
});

const registrationSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your name.").max(100),
    email: z.string().trim().email("Enter a valid email address."),
    phone: phoneSchema.shape.phone,
    password: z.string().min(8, "Use at least 8 characters.").max(72),
    businessName: z.string().trim().min(2, "Enter your business name.").max(160).optional(),
    legalName: z.string().max(160).optional(),
    tradeName: z.string().max(160).optional(),
    role: z.enum(["supplier", "dealer", "retailer", "driver"]),
    gstin: z.string().max(15).optional(),
    line1: z.string().trim().min(2, "Enter a valid street or area.").max(200).optional(),
    city: z.string().trim().min(2, "Enter a valid city.").max(100).optional(),
    state: z.string().trim().min(2, "Enter a valid state.").max(100).optional(),
    pincode: z.string().trim().min(2, "Enter a valid PIN code.").max(12).optional(),
    latitude: z.string().optional(),
    longitude: z.string().optional()
  })
  .superRefine((value, context) => {
    if (value.role !== "driver" && !value.businessName?.trim()) {
      context.addIssue({ code: "custom", path: ["businessName"], message: "Enter your business name." });
    }
    for (const [field, label] of [
      ["line1", "street or area"],
      ["city", "city"],
      ["state", "state"],
      ["pincode", "PIN code"]
    ]) {
      if (value.role !== "driver" && !value[field]?.trim()) {
        context.addIssue({ code: "custom", path: [field], message: `Enter your ${label}.` });
      }
    }
    if (value.role !== "driver" && Boolean(value.latitude) !== Boolean(value.longitude)) {
      context.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "Add both map coordinates, or leave both blank."
      });

    }
    if (value.latitude && !Number.isFinite(Number(value.latitude))) {
      context.addIssue({ code: "custom", path: ["latitude"], message: "Enter a valid latitude." });
    }
    if (value.latitude && (Number(value.latitude) < -90 || Number(value.latitude) > 90)) {
      context.addIssue({ code: "custom", path: ["latitude"], message: "Latitude must be between -90 and 90." });
    }
    if (value.longitude && !Number.isFinite(Number(value.longitude))) {
      context.addIssue({ code: "custom", path: ["longitude"], message: "Enter a valid longitude." });
    }
    if (value.longitude && (Number(value.longitude) < -180 || Number(value.longitude) > 180)) {
      context.addIssue({ code: "custom", path: ["longitude"], message: "Longitude must be between -180 and 180." });
    }
  });

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.")
});

const resetPasswordSchema = z.object({
  password: z.string().min(8, "Use at least 8 characters.").max(72),
  confirmPassword: z.string()
}).refine((value) => value.password === value.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"]
});

const Field = forwardRef(function Field({ label, error, className = "", ...props }, ref) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{label}</span>
      <input
        className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3.5 text-base text-sutra-ink outline-none transition focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
        ref={ref}
        {...props}
      />
      {error ? <span className="mt-1 block text-sm text-red-700">{error}</span> : null}
    </label>
  );
});

function ErrorNotice({ children }) {
  if (!children) {
    return null;
  }
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {children}
    </p>
  );
}

function AuthPage({ mode }) {
  const { t } = useTranslation();
  return (
    <main className="min-h-screen bg-sutra-paper px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sutra-leaf">
            <span className="grid size-11 place-items-center rounded-2xl bg-sutra-leaf text-xl font-bold text-white">S</span>
            <span className="text-lg font-semibold tracking-tight text-sutra-ink">Sutra</span>
          </Link>
          <LanguageToggle />
        </div>

        <div className="mt-8 grid overflow-hidden rounded-3xl border border-sutra-line bg-white shadow-sm md:mt-12 md:grid-cols-[0.85fr_1.15fr]">
          <aside className="hidden flex-col justify-between bg-sutra-leaf p-9 text-white md:flex">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-white/75">{t("auth.brandLine")}</p>
              <h1 className="mt-8 text-4xl font-semibold leading-tight tracking-tight">
                {t("auth.headline")}
              </h1>
              <p className="mt-4 max-w-sm text-base leading-7 text-white/80">
                {t("auth.intro")}
              </p>
            </div>
            <p className="text-sm text-white/70">{t("auth.footer")}</p>
          </aside>

          <section className="p-5 sm:p-8 md:p-10">
            {mode === "register" ? <RegisterForm /> : <LoginForm />}
          </section>
        </div>
      </div>
    </main>
  );
}

function LoginForm() {
  const [method, setMethod] = useState("email");
  const [errorMessage, setErrorMessage] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpMessage, setOtpMessage] = useState("");
  const { login, requestOtp, sessionMessage, verifyOtp } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const emailForm = useForm({ resolver: zodResolver(emailLoginSchema) });
  const phoneForm = useForm({ resolver: zodResolver(phoneSchema) });
  const otpForm = useForm({ resolver: zodResolver(otpSchema) });

  async function submitEmail(credentials) {
    setErrorMessage("");
    try {
      await login(credentials);
      navigate("/app", { replace: true });
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  async function sendCode({ phone }) {
    setErrorMessage("");
    try {
      const result = await requestOtp(phone);
      setOtpMessage(result.message);
      setOtpSent(true);
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  async function submitCode({ otp }) {
    setErrorMessage("");
    try {
      await verifyOtp({ phone: phoneForm.getValues("phone"), otp });
      navigate("/app", { replace: true });
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold text-sutra-leaf">{t("auth.welcomeBack")}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">{t("auth.signInTitle")}</h2>
      <p className="mt-2 text-base leading-6 text-sutra-muted">{t("auth.signInIntro")}</p>
      {sessionMessage ? <p className="mt-4 text-sm text-amber-800">{sessionMessage}</p> : null}

      <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-sutra-paper p-1" role="tablist" aria-label={t("auth.signInMethod")}>
        <button
          type="button"
          role="tab"
          aria-selected={method === "email"}
          onClick={() => {
            setMethod("email");
            setErrorMessage("");
          }}
          className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${method === "email" ? "bg-white text-sutra-ink shadow-sm" : "text-sutra-muted"}`}
        >
          {t("auth.emailTab")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === "phone"}
          onClick={() => {
            setMethod("phone");
            setErrorMessage("");
          }}
          className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${method === "phone" ? "bg-white text-sutra-ink shadow-sm" : "text-sutra-muted"}`}
        >
          {t("auth.phoneTab")}
        </button>
      </div>

      <p className="mt-4 text-center text-sm">
        <Link className="font-semibold text-sutra-leaf underline-offset-4 hover:underline" to="/forgot-password">
          Forgot password?
        </Link>
      </p>

      <div className="mt-5 space-y-4">
        <ErrorNotice>{errorMessage}</ErrorNotice>

        {method === "email" ? (
          <form className="space-y-4" onSubmit={emailForm.handleSubmit(submitEmail)}>
            <Field
              label={t("auth.email")}
              type="email"
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              error={emailForm.formState.errors.email?.message}
              {...emailForm.register("email")}
            />
            <Field
              label={t("auth.password")}
              type="password"
              autoComplete="current-password"
              placeholder={t("auth.passwordPlaceholder")}
              error={emailForm.formState.errors.password?.message}
              {...emailForm.register("password")}
            />
            <button
              className="min-h-12 w-full rounded-xl bg-sutra-leaf px-5 text-base font-semibold text-white transition hover:bg-sutra-leaf-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sutra-leaf disabled:opacity-60"
              type="submit"
              disabled={emailForm.formState.isSubmitting}
            >
              {emailForm.formState.isSubmitting ? t("auth.signingIn") : t("auth.signIn")}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <form className="space-y-4" onSubmit={phoneForm.handleSubmit(sendCode)}>
              <Field
                label={t("auth.mobile")}
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                error={phoneForm.formState.errors.phone?.message}
                {...phoneForm.register("phone")}
              />
              <button
                className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-5 text-base font-semibold text-sutra-leaf transition hover:bg-sutra-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sutra-leaf disabled:opacity-60"
                type="submit"
                disabled={phoneForm.formState.isSubmitting}
              >
                {phoneForm.formState.isSubmitting ? t("auth.sendingCode") : t("auth.sendCode")}
              </button>
            </form>

            {otpSent ? (
              <form className="space-y-4 border-t border-sutra-line pt-4" onSubmit={otpForm.handleSubmit(submitCode)}>
                <p className="text-sm leading-6 text-sutra-muted">{otpMessage}</p>
                <Field
                  label={t("auth.otp")}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder={t("auth.enterCode")}
                  error={otpForm.formState.errors.otp?.message}
                  {...otpForm.register("otp")}
                />
                <button
                  className="min-h-12 w-full rounded-xl bg-sutra-leaf px-5 text-base font-semibold text-white transition hover:bg-sutra-leaf-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sutra-leaf disabled:opacity-60"
                  type="submit"
                  disabled={otpForm.formState.isSubmitting}
                >
                  {otpForm.formState.isSubmitting ? t("auth.checkingCode") : t("auth.verifySignIn")}
                </button>
              </form>
            ) : null}
            <p className="text-sm leading-6 text-sutra-muted">
              {t("auth.otpUnavailable")}
            </p>
          </div>
        )}
      </div>

      <p className="mt-7 text-center text-sm text-sutra-muted">
        {t("auth.newToSutra")}{" "}
        <Link className="font-semibold text-sutra-leaf underline-offset-4 hover:underline" to="/register">
          {t("auth.createBusinessAccount")}
        </Link>
      </p>
    </div>
  );
}

function RegisterForm() {
  const [errorMessage, setErrorMessage] = useState("");
  const [registrationComplete, setRegistrationComplete] = useState(null);
  const [resendMessage, setResendMessage] = useState("");
  const { register: registerAccount } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const form = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: { role: "retailer", state: "Jammu and Kashmir" }
  });

  async function submit(values) {
    setErrorMessage("");
    const {
      businessName,
      role,
      legalName,
      tradeName,
      gstin,
      line1,
      city,
      state,
      pincode,
      latitude,
      longitude,
      ...user
    } = values;
    const location =
      latitude && longitude
        ? { type: "Point", coordinates: [Number(longitude), Number(latitude)] }
        : undefined;

    try {
      const account =
        role === "driver"
          ? { ...user, role }
          : {
              ...user,
              business: {
                name: businessName,
                role,
                legalName: legalName || undefined,
                tradeName: tradeName || undefined,
                gstin: gstin || undefined,
                address: { line1, city, state, pincode },
                location
              }
            };
      const result = await registerAccount(account);
      if (result.emailVerificationRequired) {
        setRegistrationComplete(result);
      } else {
        navigate("/app", { replace: true });
      }
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  const errors = form.formState.errors;
  const isDriver = form.watch("role") === "driver";

  async function resendEmail() {
    setResendMessage("");
    try {
      const result = await apiRequest("/auth/email/resend", {
        method: "POST",
        body: { email: registrationComplete.email }
      });
      setResendMessage(result.message);
    } catch (error) {
      setResendMessage(error.message);
    }
  }

  if (registrationComplete) {
    return (
      <div>
        <p className="text-sm font-semibold text-sutra-leaf">Account created</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">Confirm your email</h2>
        <p className="mt-3 text-base leading-6 text-sutra-muted">
          We sent a confirmation link to <strong>{registrationComplete.email}</strong>. Open that link before signing in.
        </p>
        {resendMessage ? <p role="status" className="mt-4 text-sm text-sutra-leaf">{resendMessage}</p> : null}
        <button type="button" onClick={resendEmail} className="mt-5 text-sm font-semibold text-sutra-leaf underline">
          Send a new confirmation link
        </button>
        <p className="mt-6 text-sm text-sutra-muted">
          <Link className="font-semibold text-sutra-leaf" to="/login">Go to sign in</Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm font-semibold text-sutra-leaf">{t("auth.getStarted")}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-sutra-ink">{t("auth.createAccount")}</h2>
      <p className="mt-2 text-base leading-6 text-sutra-muted">{t("auth.registrationIntro")}</p>

      <form className="mt-6 space-y-5" onSubmit={form.handleSubmit(submit)}>
        <ErrorNotice>{errorMessage}</ErrorNotice>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("auth.fullName")} autoComplete="name" error={errors.fullName?.message} {...form.register("fullName")} />
          {!isDriver ? (
            <Field label={t("auth.businessName")} autoComplete="organization" error={errors.businessName?.message} {...form.register("businessName")} />
          ) : null}
          <Field label={t("auth.email")} type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
          <Field label={t("auth.mobile")} type="tel" autoComplete="tel" placeholder="+91 98765 43210" error={errors.phone?.message} {...form.register("phone")} />
          <Field label={t("auth.password")} type="password" autoComplete="new-password" error={errors.password?.message} {...form.register("password")} />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-sutra-ink">{t("auth.role")}</span>
            <select
              className="min-h-12 w-full rounded-xl border border-sutra-line bg-white px-3.5 text-base text-sutra-ink outline-none focus:border-sutra-leaf focus:ring-4 focus:ring-sutra-leaf/10"
              {...form.register("role")}
            >
              <option value="retailer">{t("auth.roles.retailer")}</option>
              <option value="dealer">{t("auth.roles.dealer")}</option>
              <option value="supplier">{t("auth.roles.supplier")}</option>
              <option value="driver">{t("auth.roles.driver")}</option>
            </select>
            {errors.role ? <span className="mt-1 block text-sm text-red-700">{errors.role.message}</span> : null}
          </label>
          {!isDriver ? (
            <>
              <Field label={t("auth.legalName")} error={errors.legalName?.message} {...form.register("legalName")} />
              <Field label={t("auth.tradeName")} error={errors.tradeName?.message} {...form.register("tradeName")} />
              <Field label={t("auth.gstin")} autoCapitalize="characters" error={errors.gstin?.message} {...form.register("gstin")} />
              <Field label={t("auth.street")} autoComplete="street-address" error={errors.line1?.message} {...form.register("line1")} />
              <Field label={t("auth.city")} autoComplete="address-level2" error={errors.city?.message} {...form.register("city")} />
              <Field label={t("auth.state")} autoComplete="address-level1" error={errors.state?.message} {...form.register("state")} />
              <Field label={t("auth.pincode")} autoComplete="postal-code" error={errors.pincode?.message} {...form.register("pincode")} />
            </>
          ) : null}
        </div>

        {!isDriver ? <details className="rounded-xl border border-sutra-line px-4 py-3">
          <summary className="cursor-pointer py-1 text-sm font-semibold text-sutra-leaf">
            {t("auth.mapCoordinates")}
          </summary>
          <p className="mt-2 text-sm leading-6 text-sutra-muted">
            {t("auth.mapIntro")}
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label={t("auth.latitude")} type="number" step="any" error={errors.latitude?.message} {...form.register("latitude")} />
            <Field label={t("auth.longitude")} type="number" step="any" error={errors.longitude?.message} {...form.register("longitude")} />
          </div>
        </details> : null}

        <button
          className="min-h-12 w-full rounded-xl bg-sutra-leaf px-5 text-base font-semibold text-white transition hover:bg-sutra-leaf-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sutra-leaf disabled:opacity-60"
          type="submit"
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? t("auth.settingUp") : t("auth.createAccount")}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-sutra-muted">
        {t("auth.haveAccount")}{" "}
        <Link className="font-semibold text-sutra-leaf underline-offset-4 hover:underline" to="/login">
          {t("auth.signIn")}
        </Link>
      </p>
    </div>
  );
}

export default AuthPage;

export function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const form = useForm({ resolver: zodResolver(forgotPasswordSchema) });
  async function submit({ email }) {
    setMessage("");
    setError("");
    try {
      const result = await apiRequest("/auth/password/forgot", { method: "POST", body: { email } });
      setMessage(result.message);
    } catch (requestError) {
      setError(requestError.message);
    }
  }
  return (
    <main className="min-h-screen bg-sutra-paper px-4 py-16">
      <div className="mx-auto max-w-lg rounded-3xl border border-sutra-line bg-white p-8">
        <h1 className="text-3xl font-semibold text-sutra-ink">Forgot password</h1>
        <p className="mt-3 text-sutra-muted">Enter your email and we will send a one-time password reset link.</p>
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(submit)}>
          <ErrorNotice>{error}</ErrorNotice>
          {message ? <p role="status" className="text-sm text-sutra-leaf">{message}</p> : null}
          <Field label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register("email")} />
          <button type="submit" disabled={form.formState.isSubmitting} className="min-h-12 w-full rounded-xl bg-sutra-leaf px-5 font-semibold text-white disabled:opacity-60">
            {form.formState.isSubmitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
        <Link className="mt-6 block text-center font-semibold text-sutra-leaf" to="/login">Back to sign in</Link>
      </div>
    </main>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const token = params.get("token");
  const form = useForm({ resolver: zodResolver(resetPasswordSchema) });
  async function submit({ password }) {
    setMessage("");
    setError("");
    try {
      const result = await apiRequest("/auth/password/reset", { method: "POST", body: { token, password } });
      setMessage(result.message);
    } catch (requestError) {
      setError(requestError.message);
    }
  }
  return (
    <main className="min-h-screen bg-sutra-paper px-4 py-16">
      <div className="mx-auto max-w-lg rounded-3xl border border-sutra-line bg-white p-8">
        <h1 className="text-3xl font-semibold text-sutra-ink">Reset password</h1>
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(submit)}>
          <ErrorNotice>{error}</ErrorNotice>
          {message ? <p role="status" className="text-sm text-sutra-leaf">{message}</p> : null}
          <Field label="New password" type="password" autoComplete="new-password" error={form.formState.errors.password?.message} {...form.register("password")} />
          <Field label="Confirm password" type="password" autoComplete="new-password" error={form.formState.errors.confirmPassword?.message} {...form.register("confirmPassword")} />
          <button type="submit" disabled={!token || form.formState.isSubmitting} className="min-h-12 w-full rounded-xl bg-sutra-leaf px-5 font-semibold text-white disabled:opacity-60">
            {form.formState.isSubmitting ? "Changing..." : "Change password"}
          </button>
        </form>
        <Link className="mt-6 block text-center font-semibold text-sutra-leaf" to="/login">Go to sign in</Link>
      </div>
    </main>
  );
}

export function EmailConfirmationPage() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState("Confirming your email...");
  const [failed, setFailed] = useState(false);
  const token = params.get("token");

  useEffect(() => {
    if (!token) {
      setFailed(true);
      setMessage("This confirmation link is invalid.");
      return;
    }
    apiRequest("/auth/email/confirm", { method: "POST", body: { token } })
      .then((result) => setMessage(result.message))
      .catch((error) => {
        setFailed(true);
        setMessage(error.message);
      });
  }, [token]);

  return (
    <main className="min-h-screen bg-sutra-paper px-4 py-16">
      <div className="mx-auto max-w-lg rounded-3xl border border-sutra-line bg-white p-8 text-center">
        <h1 className="text-3xl font-semibold text-sutra-ink">Email confirmation</h1>
        <p role="status" className={`mt-4 text-base ${failed ? "text-red-700" : "text-sutra-muted"}`}>{message}</p>
        <Link className="mt-6 inline-block font-semibold text-sutra-leaf" to="/login">Go to sign in</Link>
      </div>
    </main>
  );
}
