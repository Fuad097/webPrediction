import AuthForm from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  return (
    <AuthForm
      mode="register"
      action={register}
      title="Start 3 days free"
      subtitle="No card needed. The full report opens the moment you sign up."
    />
  );
}
