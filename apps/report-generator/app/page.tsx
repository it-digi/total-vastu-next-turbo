import { Button } from '@repo/ui/button';

export default function Page() {
  return (
    <main style={{ padding: '2rem' }}>
      <h1>Report Generator</h1>
      <p>Welcome to the report generator application.</p>
      <Button appName="report-generator">Click Me</Button>
    </main>
  );
}
