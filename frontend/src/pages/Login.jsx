import AuthForm from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login, reactivate } = useAuth();
  return <AuthForm mode="login" action={login} reactivate={reactivate} title="Log in" subtitle="Welcome back." />;
}
