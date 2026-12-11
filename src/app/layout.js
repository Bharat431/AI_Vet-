import './globals.css';

export const metadata = {
  title: 'AI Vet Task',
  description: 'Pet owner portal for appointments, prescriptions, and AI-assisted veterinary guidance.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
