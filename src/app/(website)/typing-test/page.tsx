import type { Metadata } from "next";
import Navbar from "@/components/website/Common/Navbar";
import TypingTest from "@/components/website/PageSections/TypingTest/TypingTest";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

const TYPING_TITLE = "Typing Speed Test (WPM & Accuracy)";
const TYPING_DESCRIPTION =
  "Practice and test your typing speed in WPM and accuracy across multiple languages, timed sessions, and word counts on Blank Notes.";

export const metadata: Metadata = {
  title: TYPING_TITLE,
  description: TYPING_DESCRIPTION,
  keywords: [
    "typing speed test",
    "wpm test",
    "online typing practice",
    "bangla typing test",
    "english typing test",
    "typing accuracy test",
    "blank notes typing test",
  ],
  alternates: {
    canonical: "/typing-test",
  },
  openGraph: {
    title: `${TYPING_TITLE} | ${SITE_NAME}`,
    description: TYPING_DESCRIPTION,
    url: `${SITE_URL}/typing-test`,
  },
  twitter: {
    title: `${TYPING_TITLE} | ${SITE_NAME}`,
    description: TYPING_DESCRIPTION,
  },
};

const typingStructuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: `${SITE_NAME} Typing Speed Test`,
  url: `${SITE_URL}/typing-test`,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  description: TYPING_DESCRIPTION,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default function TypingTestPage() {
  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(typingStructuredData) }}
      />
      <h1 className="sr-only">
        Blank Notes Online Typing Speed Test — Measure WPM and Accuracy
      </h1>
      <Navbar />
      <TypingTest />
    </div>
  );
}
