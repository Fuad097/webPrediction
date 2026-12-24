import AuthForm from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  return <AuthForm mode="login" action={login} title="Log in" subtitle="Welcome back." />;
}
