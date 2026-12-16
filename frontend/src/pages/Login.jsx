import AuthForm from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  return (
    <AuthForm
      mode="login"
      action={login}
      title="Welcome back"
      subtitle="Sign in to see the full report."
    />
  );
}
