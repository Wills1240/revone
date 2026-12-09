import { db } from '@/api/client';
import { safeReturnTo } from '@/lib/authReturnTo';

import { useState } from "react";
import { Link } from "react-router-dom";

import AuthLayout from "@/components/AuthLayout";
import RegisterForm from "@/components/auth/RegisterForm";
import OtpVerification from "@/components/auth/OtpVerification";
import { authErrorMessage, authErrorTitle } from "@/components/auth/authErrors";
import { goldLink } from "@/components/auth/fields";
import { tr } from "@/i18n";

// Inscription en une étape (identité, e-mail, mot de passe, entreprise facultative, acceptation des conditions),
// puis vérification de l'adresse par un code à 6 chiffres. La session est posée par cookie HttpOnly à la vérification.
export default function Register() {
  const [phase, setPhase] = useState("form"); // "form" | "otp"
  const [data, setData] = useState({ first_name: "", last_name: "", email: "", password: "", company: "", accept: false });
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState(null);

  const email = data.email.trim().toLowerCase();
  const onChange = (k, v) => { setData((d) => ({ ...d, [k]: v })); if (serverError) setServerError(null); };

  async function handleRegister() {
    setLoading(true);
    setServerError(null);
    try {
      await db.auth.register({
        email,
        password: data.password,
        first_name: data.first_name.trim(),
        last_name: data.last_name.trim(),
        accept_terms: true,
        profile: { company: data.company.trim() },
      });
      setPhase("otp");
    } catch (err) {
      if (err?.code === "already_exists" || err?.status === 409) {
        setServerError({ code: "already_exists", message: tr("Un compte vérifié existe déjà avec cette adresse. Connectez-vous ou réinitialisez votre mot de passe.") });
      } else {
        setServerError({ title: authErrorTitle(err), message: authErrorMessage(err) });
      }
    } finally {
      setLoading(false);
    }
  }

  if (phase === "otp") {
    return (
      <AuthLayout
        contentKey="otp"
        title={tr("Vérifiez votre e-mail")}
        subtitle={tr("Votre compte est presque prêt. Confirmez votre adresse avec le code à 6 chiffres que nous venons de vous envoyer.")}
      >
        <OtpVerification
          email={email}
          onVerified={() => { window.location.href = safeReturnTo("/dashboard"); }}
          onChangeEmail={() => setPhase("form")}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      contentKey="form"
      title={tr("Créer votre compte")}
      subtitle={tr("Une seule étape pour protéger et tracer vos documents confidentiels.")}
      footer={<>{tr("Déjà un compte ?")}{" "}<Link to="/login" className={goldLink} style={{ color: "var(--gold-dark)" }}>{tr("Se connecter")}</Link></>}
    >
      <RegisterForm data={data} onChange={onChange} onSubmit={handleRegister} loading={loading} serverError={serverError} />
    </AuthLayout>
  );
}
