import './globals.css';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/ui/ThemeProvider';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata = {
  title: 'AI Vet Task',
  description: 'Pet owner portal for appointments, prescriptions, and AI-assisted veterinary guidance.',
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-theme="dark"
      className={`${inter.variable} ${mono.variable}`}
      style={{ backgroundColor: '#0B0D10', colorScheme: 'dark' }}
    >
      <body
        className="bg-[#0B0D10] text-[#F3F5F8]"
        style={{ margin: 0, minHeight: '100vh', backgroundColor: '#0B0D10', color: '#F3F5F8' }}
      >
        {/* Visible no-JS fallback (hidden when JS runs). Prevents a blank white page. */}
        <noscript>
          <div style={{ padding: 16, background: '#12161C', color: '#F3F5F8', borderBottom: '1px solid #222934', fontFamily: 'system-ui, sans-serif' }}>
            JavaScript is required to run AI Vet Task. Please enable JavaScript and reload.
          </div>
        </noscript>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
