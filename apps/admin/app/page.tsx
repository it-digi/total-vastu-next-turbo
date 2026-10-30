import { Button } from '@repo/ui/button';

export default function Page() {
  return (
    <main style={{ padding: '2rem' }}>
      <h1>Admin Portal</h1>
      <p>Welcome to the admin portal application.</p>
      <Button appName="admin">Click Me</Button>
    </main>
  );
}
