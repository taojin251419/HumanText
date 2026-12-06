import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans, Source_Serif_4 } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const sourceSerif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-source-serif',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'HumanText — 人话实验室 | AI文章自然化优化与文风诊断平台',
  description:
    'AI文章自然化优化与文风诊断平台，保护原文思想与事实，消除机械表达，打造具有个人风格的自然写作体验。',
  openGraph: {
    title: 'HumanText — 人话实验室',
    description:
      '保护原文思想，优化表达，而非机械替换词汇。提供13维AI文风诊断、六阶段自然化润色、个人风格学习与逐段修改对照。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HumanText — 人话实验室',
    description: 'AI文章自然化优化与文风诊断平台，保护原文思想，优化表达。',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${sourceSerif.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#F7F6F2] text-[#1E1F1E] dark:bg-[#161716] dark:text-[#EAE9E4] selection:bg-[#3E6B53]/20 dark:selection:bg-[#669E7E]/30 antialiased"
      >
        {children}
      </body>
    </html>
  );
}
