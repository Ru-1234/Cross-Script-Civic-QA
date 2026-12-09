import type { Metadata } from "next";
import { EngineProvider } from "@/components/EngineProvider";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cross-Script Civic QA · Pakistani passport services",
  description:
    "Ask about Pakistani passport services in Urdu, Roman Urdu or English. Answers come from official DGI&P pages, with the source shown.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=Noto+Nastaliq+Urdu:wght@400;600&display=swap"
        />
      </head>
      <body>
        <EngineProvider>
          <Header />
          <main className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">{children}</main>
          <footer className="mx-auto max-w-6xl px-5 pb-10 text-sm text-muted sm:px-8">
            <p className="max-w-[70ch] border-t border-line pt-6">
              An independent research prototype, not an official government service. Answers summarize
              published DGI&amp;P pages. Always confirm requirements on{" "}
              <a className="underline decoration-line underline-offset-4 hover:text-green" href="https://dgip.gov.pk" target="_blank" rel="noreferrer">
                dgip.gov.pk
              </a>{" "}
              or at your passport office.
            </p>
          </footer>
        </EngineProvider>
      </body>
    </html>
  );
}
