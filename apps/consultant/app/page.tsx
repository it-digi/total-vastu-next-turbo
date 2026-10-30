import { Button } from '@repo/ui/button';

export default function Page() {
  return (
    <main style={{ padding: '2rem' }}>
      <h1>Consultant Portal</h1>
      <p>Welcome to the consultant portal application.</p>
      <Button appName="consultant">Click Me</Button>
    </main>
  );
}
