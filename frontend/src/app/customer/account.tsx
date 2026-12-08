import { AccountCard } from '@/components/AccountCard';
import { Header } from '@/components/Header';
import { Muted, Screen } from '@/components/ui';

/** The ways this customer signs in: mobile number, email, password and Google. */
export default function Account() {
  return (
    <Screen header={<Header title="Login & security" back="/customer/profile" />}>
      <Muted>Sign in with any of these. A new number or email is confirmed with a code first.</Muted>
      <AccountCard />
    </Screen>
  );
}
