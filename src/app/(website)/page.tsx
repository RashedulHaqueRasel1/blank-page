import type { Metadata } from "next";
import Navbar from "@/components/website/Common/Navbar";
import Banner from "@/components/website/PageSections/HomePage/Banner";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, SITE_NAME, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    absolute: DEFAULT_TITLE,
  },
  description: DEFAULT_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
  },
};

const structuredData = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
  },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: SITE_URL,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: [
      "Local-first browser autosave",
      "Instant custom URL note publishing",
      "Password protection and one-time view",
      "Real-time collaborative editing",
      "AI text translation",
      "Typing speed test",
      "Export to PDF, Markdown, and TXT",
    ],
  },
];

export default function HomePage() {
  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <h1 className="sr-only">
        Blank Notes — Free Online Notepad, Distraction-Free Writing &amp; Instant Note Sharing
      </h1>
      <Navbar />
      <Banner />
    </div>
  );
}
