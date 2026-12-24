import AuthForm from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  return (
    <AuthForm
      mode="register"
      action={register}
      title="Create your free account"
      aside={
        <div className="space-y-3 pt-2 text-[15px] text-mid">
          <h2 className="text-lg font-bold text-ink">Free account</h2>
          <p>Match result, both teams to score and over/under 2.5 for every match we predict.</p>
          <p>New accounts also get 3 days of Pro to try the full prediction.</p>
          <p className="text-sm text-dim">No card needed.</p>
        </div>
      }
    />
  );
}
