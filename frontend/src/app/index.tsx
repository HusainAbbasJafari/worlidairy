import { Redirect } from 'expo-router';
import { useAuth } from '@/auth';
import { SignIn } from '@/components/SignIn';

const homes = { CUSTOMER: '/customer', RIDER: '/rider', ADMIN: '/admin' } as const;

export default function Index() {
  const { session } = useAuth();
  return session ? <Redirect href={homes[session.user.role]} /> : <SignIn />;
}
